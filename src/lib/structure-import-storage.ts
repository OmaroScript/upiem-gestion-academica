import {
  parseStructureCsvPreview,
  type StructureCsvPreview,
} from "./structure-csv-preview.ts";

export type LocalStructureImport = {
  version: 1;
  source_filename: string;
  imported_at: string;
  csv: string;
};

const MAX_SNAPSHOT_BYTES = 10 * 1024 * 1024;
export const LOCAL_STRUCTURE_IMPORT_KEY = "upiem.structure-import.v1";

function serializePreview(preview: StructureCsvPreview) {
  const rows = [
    preview.source_headers,
    ...preview.rows.map(({ values }) => values),
  ];
  return rows
    .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
}

function assertImportable(preview: StructureCsvPreview) {
  if (!preview.total_records) {
    throw new Error("No hay registros para importar.");
  }
  if (preview.header_issues.length) {
    throw new Error("Corrige los encabezados señalados antes de importar la estructura localmente.");
  }
  if (preview.errors.length) {
    throw new Error("Corrige las observaciones de formato antes de importar la estructura localmente.");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createLocalStructureImport(
  preview: StructureCsvPreview,
  sourceFilename: string,
  importedAt = new Date().toISOString(),
): LocalStructureImport {
  assertImportable(preview);
  if (!sourceFilename.trim() || sourceFilename.length > 255) {
    throw new Error("El nombre del archivo de origen no es válido.");
  }
  const csv = serializePreview(preview);
  const snapshot: LocalStructureImport = {
    version: 1,
    source_filename: sourceFilename,
    imported_at: importedAt,
    csv,
  };
  if (new TextEncoder().encode(JSON.stringify(snapshot)).byteLength > MAX_SNAPSHOT_BYTES) {
    throw new Error("La estructura revisada excede el límite de almacenamiento local de 10 MB.");
  }
  return snapshot;
}

export function parseLocalStructureImport(serialized: string) {
  if (new TextEncoder().encode(serialized).byteLength > MAX_SNAPSHOT_BYTES) {
    throw new Error("La importación guardada excede el límite de almacenamiento local de 10 MB.");
  }
  let value: unknown;
  try {
    value = JSON.parse(serialized);
  } catch {
    throw new Error("La importación local guardada tiene un formato JSON inválido.");
  }
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.source_filename !== "string" ||
    !value.source_filename.trim() ||
    value.source_filename.length > 255 ||
    typeof value.imported_at !== "string" ||
    !Number.isFinite(Date.parse(value.imported_at)) ||
    typeof value.csv !== "string"
  ) {
    throw new Error("La importación local guardada está incompleta o tiene una versión desconocida.");
  }
  const preview = parseStructureCsvPreview(value.csv);
  assertImportable(preview);
  return {
    import: value as LocalStructureImport,
    preview,
  };
}
