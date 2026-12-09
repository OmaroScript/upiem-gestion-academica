import { randomUUID } from "node:crypto";
import { getSupabaseServerConfig } from "./supabase-config.ts";
import { parseC20CatalogWorkbook, type C20Catalog } from "./c20-catalog.ts";

export type C20CatalogVersion = {
  id: string;
  cycle_id: string;
  label: string;
  status: "draft" | "active" | "archived";
  source_filename: string;
  created_at: string;
  published_at: string | null;
  structure_cycles: { name: string };
  records?: C20Catalog;
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const CATALOG_BUCKET = "structure-originals";

export class C20CatalogValidationError extends Error {}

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
    throw new Error(`Supabase rechazó la operación de catálogo C20 (HTTP ${response.status}).`);
  }
  return response;
}

function restUrl(table: string, query: Record<string, string>) {
  return `/rest/v1/${table}?${new URLSearchParams(query).toString()}`;
}

function safeFilename(value: string) {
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
      headers: { "Content-Type": "application/json", Prefer: "return=representation" },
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
  throw new Error("Supabase no devolvió el ciclo para el catálogo C20.");
}

export async function listC20CatalogVersions() {
  const response = await request(restUrl("c20_catalog_versions", {
    select: "id,cycle_id,label,status,source_filename,created_at,published_at,structure_cycles(name)",
    order: "created_at.desc",
    limit: "500",
  }));
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) throw new Error("Supabase devolvió una lista de catálogos C20 inválida.");
  return rows as C20CatalogVersion[];
}

export async function getC20CatalogVersionById(versionId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(versionId)) {
    throw new Error("El identificador del catálogo C20 no es válido.");
  }
  const response = await request(restUrl("c20_catalog_versions", {
    select: "id,cycle_id,label,status,records,structure_cycles(name)",
    id: `eq.${versionId}`,
    limit: "1",
  }));
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !rows[0]) return null;
  return rows[0] as C20CatalogVersion;
}

export async function getActiveC20Catalog(cycleName: string) {
  const cycles = await request(restUrl("structure_cycles", {
    select: "id",
    name: `eq.${cycleName}`,
    limit: "1",
  }));
  const cycleRows: unknown = await cycles.json();
  if (!Array.isArray(cycleRows) || typeof cycleRows[0]?.id !== "string") return null;
  const response = await request(restUrl("c20_catalog_versions", {
    select: "id,cycle_id,label,status,source_filename,created_at,published_at,structure_cycles(name),records",
    cycle_id: `eq.${cycleRows[0].id}`,
    status: "eq.active",
    limit: "1",
  }));
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !rows[0]) return null;
  return rows[0] as C20CatalogVersion;
}

export async function createC20CatalogDraft(input: {
  cycleName: string;
  label: string;
  file: File;
}) {
  const cycleName = input.cycleName.trim();
  const label = input.label.trim();
  const sourceFilename = safeFilename(input.file.name);
  if (!cycleName || cycleName.length > 80) {
    throw new C20CatalogValidationError("El nombre del ciclo debe tener entre 1 y 80 caracteres.");
  }
  if (!label || label.length > 120) {
    throw new C20CatalogValidationError("La etiqueta del catálogo debe tener entre 1 y 120 caracteres.");
  }
  if (
    !sourceFilename ||
    sourceFilename.length > 255 ||
    !sourceFilename.toLowerCase().endsWith(".xlsx") ||
    input.file.size === 0 ||
    input.file.size > MAX_FILE_BYTES
  ) {
    throw new C20CatalogValidationError("Selecciona un archivo XLSX válido de hasta 10 MB.");
  }

  const bytes = await input.file.arrayBuffer();
  let catalog: C20Catalog;
  try {
    catalog = await parseC20CatalogWorkbook(bytes);
  } catch (error) {
    throw new C20CatalogValidationError(
      error instanceof Error ? error.message : "El archivo no contiene un catálogo C20 válido.",
    );
  }
  const cycle = await getOrCreateCycle(cycleName);
  const versionId = randomUUID();
  const storagePath = `c20-catalogs/${versionId}/${encodeURIComponent(sourceFilename)}`;
  const contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  await request(`/storage/v1/object/${CATALOG_BUCKET}/${storagePath}`, {
    method: "POST",
    headers: { "Content-Type": contentType, "x-upsert": "false" },
    body: bytes,
  });

  try {
    const response = await request("/rest/v1/c20_catalog_versions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({
        id: versionId,
        cycle_id: cycle.id,
        label,
        status: "draft",
        source_filename: sourceFilename,
        source_headers: catalog.source_headers,
        records: {
          teachers: catalog.teachers,
          academy_presidents: catalog.academy_presidents,
          department_heads: catalog.department_heads,
          subjects_by_department: catalog.subjects_by_department,
        },
      }),
    });
    const rows: unknown = await response.json();
    if (!Array.isArray(rows) || !rows[0]) {
      throw new Error("Supabase no devolvió el catálogo C20 creado.");
    }
    return rows[0] as C20CatalogVersion;
  } catch (error) {
    try {
      await request(`/storage/v1/object/${CATALOG_BUCKET}/${storagePath}`, { method: "DELETE" });
    } catch {
      throw new Error("No se guardó el catálogo y no se pudo retirar el archivo temporal de Storage.");
    }
    throw error;
  }
}

export async function publishC20CatalogVersion(versionId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(versionId)) {
    throw new Error("El identificador del catálogo C20 no es válido.");
  }
  await request("/rest/v1/rpc/publish_c20_catalog_version", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target_version_id: versionId }),
  });
}
