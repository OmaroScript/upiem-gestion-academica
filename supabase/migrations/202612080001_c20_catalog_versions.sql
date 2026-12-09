-- Versioned catalog shared by academic workflows and the C20 generator.
-- Catalog values contain personal data and stay behind server-side access.
begin;

create table public.c20_catalog_versions (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.structure_cycles(id) on delete restrict,
  label text not null check (length(btrim(label)) between 1 and 120),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  source_filename text not null check (length(btrim(source_filename)) between 1 and 255),
  source_headers jsonb not null check (
    jsonb_typeof(source_headers) = 'object' and
    source_headers ?& array[
      'Datos Docentes',
      'Presidentes de Academia',
      'Jefes de Departamento',
      'Materias por Departamento'
    ]
  ),
  records jsonb not null check (
    jsonb_typeof(records) = 'object' and
    jsonb_typeof(records->'teachers') = 'array' and
    jsonb_typeof(records->'academy_presidents') = 'array' and
    jsonb_typeof(records->'department_heads') = 'array' and
    jsonb_typeof(records->'subjects_by_department') = 'array'
  ),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (cycle_id, label)
);

create unique index c20_one_active_catalog_per_cycle
  on public.c20_catalog_versions (cycle_id)
  where status = 'active';

alter table public.c20_catalog_versions enable row level security;
revoke all on public.c20_catalog_versions from anon, authenticated, service_role;
grant select, insert, update on public.c20_catalog_versions to service_role;

create function public.publish_c20_catalog_version(target_version_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_cycle_id uuid;
begin
  select cycle_id into target_cycle_id
    from public.c20_catalog_versions where id = target_version_id;
  if target_cycle_id is null then
    raise exception 'C20 catalog version not found';
  end if;

  perform id from public.structure_cycles where id = target_cycle_id for update;
  perform id from public.c20_catalog_versions
    where id = target_version_id and cycle_id = target_cycle_id for update;
  if not found then
    raise exception 'C20 catalog version changed during publication';
  end if;

  update public.c20_catalog_versions set status = 'archived'
    where cycle_id = target_cycle_id and status = 'active' and id <> target_version_id;
  update public.c20_catalog_versions
    set status = 'active', published_at = now()
    where id = target_version_id;

  return target_version_id;
end;
$$;

revoke all on function public.publish_c20_catalog_version(uuid) from public, anon, authenticated, service_role;
grant execute on function public.publish_c20_catalog_version(uuid) to service_role;

commit;
