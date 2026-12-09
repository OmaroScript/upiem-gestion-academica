import { randomUUID } from "node:crypto";
import { getSupabaseServerConfig } from "./supabase-config.ts";
import { parseStructureCsvPreview } from "./structure-csv-preview.ts";

export type StoredStructureVersion = {
  id: string;
  cycle_id: string;
  label: string;
  status: "draft" | "active" | "archived";
  source_filename: string;
  created_at: string;
  published_at: string | null;
  structure_cycles: { name: string };
};

function config() {
  return getSupabaseServerConfig({
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  });
}

async function request(path: string, init: RequestInit = {}) {
  const settings = config();
  const response = await fetch(`${settings.url}${path}`, {
    ...init,
    headers: {
      apikey: settings.secretKey,
      Authorization: `Bearer ${settings.secretKey}`,
      ...init.headers,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Supabase rechazó la operación (HTTP ${response.status}).`);
  }
  return response;
}

function restUrl(table: string, query: Record<string, string>) {
  const params = new URLSearchParams(query);
  return `/rest/v1/${table}?${params.toString()}`;
}

function sanitizeFilename(value: string) {
  return value.replaceAll("\\", "/").split("/").pop()?.trim() ?? "";
}

async function findCycle(name: string) {
  const response = await request(restUrl("structure_cycles", {
    select: "id,name",
    name: `eq.${name}`,
    limit: "1",
  }));
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || typeof rows[0]?.id !== "string") return null;
  return rows[0] as { id: string; name: string };
}

async function getOrCreateCycle(name: string) {
  const existing = await findCycle(name);
  if (existing) return existing;
  try {
    const response = await request("/rest/v1/structure_cycles", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({ name }),
    });
    const inserted: unknown = await response.json();
    if (Array.isArray(inserted) && typeof inserted[0]?.id === "string") {
      return inserted[0] as { id: string; name: string };
    }
  } catch (error) {
    const concurrent = await findCycle(name);
    if (concurrent) return concurrent;
    throw error;
  }
  const concurrent = await findCycle(name);
  if (concurrent) return concurrent;
  throw new Error("Supabase no devolvió el ciclo creado.");
}

function assertValidDraft(preview: ReturnType<typeof parseStructureCsvPreview>) {
  if (!preview.total_records) throw new Error("La estructura no contiene registros.");
  if (preview.header_issues.length) throw new Error("Corrige los encabezados antes de guardar el borrador.");
  if (preview.errors.length) throw new Error("Corrige las observaciones de formato antes de guardar el borrador.");
}

export async function listStructureVersions() {
  const response = await request(restUrl("structure_versions", {
    select: "id,cycle_id,label,status,source_filename,created_at,published_at,structure_cycles(name)",
    order: "created_at.desc",
    limit: "500",
  }));
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) throw new Error("Supabase devolvió una lista de versiones inválida.");
  return rows as StoredStructureVersion[];
}

export async function getStructureVersionForC20(versionId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(versionId)) {
    throw new Error("El identificador de versión no es válido.");
  }
  const response = await request(restUrl("structure_versions", {
    select: "id,cycle_id,label,status,source_headers,records,structure_cycles(name)",
    id: `eq.${versionId}`,
    limit: "1",
  }));
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !rows[0]) return null;
  return rows[0] as StoredStructureVersion & {
    source_headers: string[];
    records: Array<{ line: number; values: string[] }>;
  };
}

export async function createStructureDraft(input: {
  cycleName: string;
  label: string;
  sourceFilename: string;
  csv: string;
  file: File;
}) {
  const cycleName = input.cycleName.trim();
  const label = input.label.trim();
  const sourceFilename = sanitizeFilename(input.sourceFilename);
  const extension = sourceFilename.split(".").pop()?.toLowerCase();
  if (!cycleName || cycleName.length > 80) throw new Error("El nombre del ciclo debe tener entre 1 y 80 caracteres.");
  if (!label || label.length > 120) throw new Error("La etiqueta de versión debe tener entre 1 y 120 caracteres.");
  if (!sourceFilename || sourceFilename.length > 255 || !["csv", "xlsx"].includes(extension ?? "")) {
    throw new Error("El archivo debe ser CSV o XLSX y tener un nombre válido.");
  }
  if (input.file.size === 0 || input.file.size > 10 * 1024 * 1024) {
    throw new Error("El archivo original debe tener un tamaño máximo de 10 MB y no estar vacío.");
  }
  if (new TextEncoder().encode(input.csv).byteLength > 10 * 1024 * 1024) {
    throw new Error("El contenido procesado excede el límite de 10 MB.");
  }
  const preview = parseStructureCsvPreview(input.csv);
  assertValidDraft(preview);

  const cycle = await getOrCreateCycle(cycleName);
  const versionId = randomUUID();
  const storagePath = `${versionId}/${encodeURIComponent(sourceFilename)}`;
  const contentType = extension === "xlsx"
    ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    : "text/csv";
  const bytes = await input.file.arrayBuffer();
  await request(`/storage/v1/object/structure-originals/${storagePath}`, {
    method: "POST",
    headers: { "Content-Type": contentType, "x-upsert": "false" },
    body: bytes,
  });

  try {
    const response = await request("/rest/v1/structure_versions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        id: versionId,
        cycle_id: cycle.id,
        label,
        status: "draft",
        source_filename: sourceFilename,
        source_headers: preview.source_headers,
        records: preview.rows.map(({ line, values }) => ({ line, values })),
        review_summary: {
          total_records: preview.total_records,
          no_offer: preview.no_offer,
          vacant: preview.vacant,
          records_with_schedule: preview.records_with_schedule,
          records_without_schedule: preview.records_without_schedule,
          schedule_blocks: preview.schedule_blocks,
          total_conflicts: preview.total_conflicts,
          conflicts: preview.conflicts,
          teacher_load_count: preview.teacher_load_count,
        },
      }),
    });
    const inserted: unknown = await response.json();
    if (!Array.isArray(inserted) || !inserted[0]) {
      throw new Error("Supabase no devolvió la versión creada.");
    }
    return inserted[0] as StoredStructureVersion;
  } catch (error) {
    try {
      await request(`/storage/v1/object/structure-originals/${storagePath}`, {
        method: "DELETE",
      });
    } catch {
      throw new Error("No se guardó la versión y no se pudo retirar el archivo temporal de Storage; revisa el bucket privado.");
    }
    throw error;
  }
}

export async function publishStructureVersion(versionId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(versionId)) {
    throw new Error("El identificador de versión no es válido.");
  }
  await request("/rest/v1/rpc/publish_structure_version", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target_version_id: versionId }),
  });
}

export async function downloadStructureOriginal(versionId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(versionId)) {
    throw new Error("El identificador de versión no es válido.");
  }
  const rowsResponse = await request(restUrl("structure_versions", {
    select: "source_filename",
    id: `eq.${versionId}`,
    limit: "1",
  }));
  const rows: unknown = await rowsResponse.json();
  if (!Array.isArray(rows) || typeof rows[0]?.source_filename !== "string") {
    throw new Error("No se encontró el archivo original de la versión.");
  }
  const filename = sanitizeFilename(rows[0].source_filename as string);
  const fileResponse = await request(
    `/storage/v1/object/structure-originals/${versionId}/${encodeURIComponent(filename)}`,
  );
  return { body: fileResponse.body, filename };
}
