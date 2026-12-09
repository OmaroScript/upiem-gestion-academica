-- Run manually in a new Supabase project. Does not alter the MySQL catalogs.
begin;

create table public.structure_cycles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.structure_versions (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.structure_cycles(id) on delete restrict,
  label text not null check (length(btrim(label)) between 1 and 120),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  source_filename text not null check (length(btrim(source_filename)) between 1 and 255),
  source_headers jsonb not null check (jsonb_typeof(source_headers) = 'array'),
  records jsonb not null check (jsonb_typeof(records) = 'array' and jsonb_array_length(records) > 0),
  review_summary jsonb not null check (jsonb_typeof(review_summary) = 'object'),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (cycle_id, label)
);

create unique index structure_one_active_version_per_cycle
  on public.structure_versions (cycle_id) where status = 'active';

alter table public.structure_cycles enable row level security;
alter table public.structure_versions enable row level security;

-- No browser policies yet: access stays blocked until application roles are defined.
revoke all on public.structure_cycles, public.structure_versions from anon, authenticated, service_role;
grant select, insert, update on public.structure_cycles, public.structure_versions to service_role;

-- Published snapshots are immutable. Editing means creating another draft.
create function public.protect_structure_version_snapshot()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft' and (
    new.cycle_id is distinct from old.cycle_id or
    new.label is distinct from old.label or
    new.source_filename is distinct from old.source_filename or
    new.source_headers is distinct from old.source_headers or
    new.records is distinct from old.records or
    new.review_summary is distinct from old.review_summary or
    new.created_at is distinct from old.created_at
  ) then
    raise exception 'Published structure snapshots cannot be edited';
  end if;
  return new;
end;
$$;

create trigger protect_structure_version_snapshot
before update on public.structure_versions
for each row execute function public.protect_structure_version_snapshot();

-- Serializes publication per cycle and switches active versions atomically.
-- Archived versions may be reactivated to roll back to a previous snapshot.
create function public.publish_structure_version(target_version_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_cycle_id uuid;
begin
  select cycle_id into target_cycle_id
    from public.structure_versions where id = target_version_id;
  if target_cycle_id is null then
    raise exception 'Structure version not found';
  end if;

  perform id from public.structure_cycles where id = target_cycle_id for update;
  perform id from public.structure_versions
    where id = target_version_id and cycle_id = target_cycle_id for update;
  if not found then
    raise exception 'Structure version changed during publication';
  end if;

  update public.structure_versions set status = 'archived'
    where cycle_id = target_cycle_id and status = 'active' and id <> target_version_id;
  update public.structure_versions
    set status = 'active', published_at = coalesce(published_at, now())
    where id = target_version_id;
  return target_version_id;
end;
$$;

revoke all on function public.protect_structure_version_snapshot() from public, anon, authenticated;
revoke all on function public.publish_structure_version(uuid) from public, anon, authenticated;
grant execute on function public.publish_structure_version(uuid) to service_role;

-- Original Excel files contain personal data and must never be public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'structure-originals',
  'structure-originals',
  false,
  10485760,
  array[
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
);

commit;
