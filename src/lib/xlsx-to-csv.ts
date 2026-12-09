const MAX_COMPRESSED_BYTES = 10 * 1024 * 1024;
const MAX_ENTRY_BYTES = 40 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 80 * 1024 * 1024;
const MAX_SHEET_ROWS = 100_000;

type ZipEntry = {
  name: string;
  method: number;
  crc32: number;
  compressed_size: number;
  uncompressed_size: number;
  local_header_offset: number;
};

const CRC32_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  let remainder = value;
  for (let bit = 0; bit < 8; bit += 1) {
    remainder = remainder & 1 ? 0xedb88320 ^ (remainder >>> 1) : remainder >>> 1;
  }
  return remainder >>> 0;
});

function calculateCrc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function assertRange(bytes: Uint8Array, offset: number, length: number) {
  if (
    !Number.isSafeInteger(offset) ||
    !Number.isSafeInteger(length) ||
    offset < 0 ||
    length < 0 ||
    offset + length > bytes.length
  ) {
    throw new Error("El archivo Excel está dañado o incompleto.");
  }
}

function findEndOfCentralDirectory(view: DataView) {
  const minimumOffset = Math.max(0, view.byteLength - 65_557);
  for (let offset = view.byteLength - 22; offset >= minimumOffset; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) return offset;
  }
  throw new Error("El archivo no contiene un directorio ZIP válido.");
}

function readZipEntries(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endOffset = findEndOfCentralDirectory(view);
  const diskNumber = view.getUint16(endOffset + 4, true);
  const centralDisk = view.getUint16(endOffset + 6, true);
  const entriesOnDisk = view.getUint16(endOffset + 8, true);
  const totalEntries = view.getUint16(endOffset + 10, true);
  const centralSize = view.getUint32(endOffset + 12, true);
  const centralOffset = view.getUint32(endOffset + 16, true);

  if (
    diskNumber !== 0 ||
    centralDisk !== 0 ||
    entriesOnDisk !== totalEntries ||
    totalEntries === 0xffff ||
    centralOffset === 0xffffffff ||
    centralSize === 0xffffffff
  ) {
    throw new Error("No se admiten libros Excel divididos ni archivos ZIP64.");
  }
  assertRange(bytes, centralOffset, centralSize);

  const decoder = new TextDecoder();
  const entries = new Map<string, ZipEntry>();
  let offset = centralOffset;
  for (let index = 0; index < totalEntries; index += 1) {
    assertRange(bytes, offset, 46);
    if (view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error("El directorio del archivo Excel está dañado.");
    }
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const crc32 = view.getUint32(offset + 16, true);
    const compressed_size = view.getUint32(offset + 20, true);
    const uncompressed_size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const local_header_offset = view.getUint32(offset + 42, true);
    const recordLength = 46 + nameLength + extraLength + commentLength;
    assertRange(bytes, offset, recordLength);
    if (flags & 1) throw new Error("No se admiten libros Excel protegidos con contraseña.");
    if (
      compressed_size === 0xffffffff ||
      uncompressed_size === 0xffffffff ||
      local_header_offset === 0xffffffff
    ) {
      throw new Error("No se admiten entradas ZIP64 en el libro Excel.");
    }
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    if (uncompressed_size > MAX_ENTRY_BYTES) {
      throw new Error("El libro contiene una sección descomprimida demasiado grande.");
    }
    if (entries.has(name)) throw new Error("El libro Excel contiene rutas ZIP duplicadas.");
    entries.set(name, { name, method, crc32, compressed_size, uncompressed_size, local_header_offset });
    offset += recordLength;
  }
  return entries;
}

async function readZipEntry(bytes: Uint8Array, entry: ZipEntry) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offset = entry.local_header_offset;
  assertRange(bytes, offset, 30);
  if (view.getUint32(offset, true) !== 0x04034b50) {
    throw new Error("Una sección del libro Excel está dañada.");
  }
  const nameLength = view.getUint16(offset + 26, true);
  const extraLength = view.getUint16(offset + 28, true);
  const dataOffset = offset + 30 + nameLength + extraLength;
  assertRange(bytes, dataOffset, entry.compressed_size);
  const compressed = bytes.subarray(dataOffset, dataOffset + entry.compressed_size);
  if (entry.method === 0) {
    if (compressed.length !== entry.uncompressed_size) {
      throw new Error("El tamaño de una sección Excel no coincide con su directorio.");
    }
    if (calculateCrc32(compressed) !== entry.crc32) {
      throw new Error("Una sección del libro Excel no superó la verificación de integridad.");
    }
    return compressed;
  }
  if (entry.method !== 8) throw new Error("El libro Excel usa un método ZIP no compatible.");
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Este navegador no permite descomprimir libros Excel localmente.");
  }
  let stream: DecompressionStream;
  try {
    stream = new DecompressionStream("deflate-raw");
  } catch {
    throw new Error("Este navegador no permite leer el formato de compresión de este Excel.");
  }
  const compressedCopy = new Uint8Array(compressed.length);
  compressedCopy.set(compressed);
  const reader = new Blob([compressedCopy.buffer]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_ENTRY_BYTES || total > entry.uncompressed_size) {
        await reader.cancel();
        throw new Error("Una sección descomprimida supera el límite permitido.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total !== entry.uncompressed_size) {
    throw new Error("El tamaño descomprimido de una sección Excel no coincide.");
  }
  const output = new Uint8Array(total);
  let outputOffset = 0;
  for (const chunk of chunks) {
    output.set(chunk, outputOffset);
    outputOffset += chunk.length;
  }
  if (calculateCrc32(output) !== entry.crc32) {
    throw new Error("Una sección del libro Excel no superó la verificación de integridad.");
  }
  return output;
}

function decodeXmlText(value: string) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, code: string) => {
    if (code === "amp") return "&";
    if (code === "lt") return "<";
    if (code === "gt") return ">";
    if (code === "quot") return '"';
    if (code === "apos") return "'";
    const numeric = code.startsWith("#x")
      ? Number.parseInt(code.slice(2), 16)
      : Number.parseInt(code.slice(1), 10);
    if (!Number.isInteger(numeric) || numeric < 0 || numeric > 0x10ffff) return entity;
    try {
      return String.fromCodePoint(numeric);
    } catch {
      return entity;
    }
  });
}

function getAttribute(tag: string, name: string) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\s)${escapedName}=(?:"([^"]*)"|'([^']*)')`).exec(tag);
  return match ? decodeXmlText(match[1] ?? match[2] ?? "") : "";
}

function xmlText(tagContents: string) {
  return [...tagContents.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((match) => decodeXmlText(match[1].replace(/<[^>]*>/g, "")))
    .join("");
}

function columnIndex(reference: string) {
  const letters = /^([A-Z]+)/i.exec(reference)?.[1]?.toUpperCase();
  if (!letters) throw new Error("El Excel contiene una celda sin referencia válida.");
  let value = 0;
  for (const letter of letters) value = value * 26 + letter.charCodeAt(0) - 64;
  return value - 1;
}

function quoteCsv(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

function normalizeWorkbookTarget(target: string) {
  const normalized = target.replaceAll("\\", "/");
  const parts = (normalized.startsWith("/") ? normalized.slice(1) : `xl/${normalized}`)
    .split("/");
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!resolved.length) throw new Error("La ruta interna del libro Excel no es válida.");
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join("/");
}

function getWorksheetPath(workbook: string, relationships: string, sheetIndex: number) {
  const sheetTags = [...workbook.matchAll(/<sheet\b[^>]*\/?>/gi)].map((match) => match[0]);
  if (!sheetTags.length) throw new Error("El libro Excel no contiene hojas de cálculo.");
  if (!Number.isInteger(sheetIndex) || sheetIndex < 0 || sheetIndex >= sheetTags.length) {
    throw new Error("El libro Excel no contiene la hoja solicitada.");
  }
  const sheetTag = sheetTags[sheetIndex];
  const relationshipId = getAttribute(sheetTag, "r:id");
  if (!relationshipId) throw new Error("No se pudo identificar la hoja solicitada del Excel.");
  const relationshipTag = [...relationships.matchAll(/<Relationship\b[^>]*\/?>/gi)]
    .map((match) => match[0])
    .find((tag) => getAttribute(tag, "Id") === relationshipId);
  if (!relationshipTag) throw new Error("No se encontró la relación de la hoja solicitada.");
  const target = getAttribute(relationshipTag, "Target");
  if (!target || getAttribute(relationshipTag, "TargetMode") === "External") {
    throw new Error("La hoja solicitada del libro Excel no es local.");
  }
  return normalizeWorkbookTarget(target);
}

function getWorksheetPaths(workbook: string, relationships: string) {
  const sheetTags = [...workbook.matchAll(/<sheet\b[^>]*\/?>/gi)].map((match) => match[0]);
  if (!sheetTags.length) throw new Error("El libro Excel no contiene hojas de cálculo.");
  if (sheetTags.length > 255) throw new Error("El libro excede el límite de 255 hojas.");
  const names = new Set<string>();
  return sheetTags.map((sheetTag, index) => {
    const name = getAttribute(sheetTag, "name");
    if (!name || names.has(name)) throw new Error("El libro Excel contiene un nombre de hoja vacío o duplicado.");
    names.add(name);
    return {
      name,
      index,
      path: getWorksheetPath(workbook, relationships, index),
    };
  });
}

function parseSharedStrings(xml: string) {
  return [...xml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)]
    .map((match) => xmlText(match[1]));
}

function cellValue(cell: string, sharedStrings: string[]) {
  const tag = /^<c\b[^>]*\/?>/i.exec(cell)?.[0];
  if (!tag) return "";
  const type = getAttribute(tag, "t");
  if (type === "inlineStr") return xmlText(cell);
  const value = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/i.exec(cell)?.[1];
  if (value === undefined) return "";
  const decoded = decodeXmlText(value);
  if (type === "s") {
    const index = Number(decoded);
    if (!Number.isSafeInteger(index) || index < 0 || index >= sharedStrings.length) {
      throw new Error("El libro Excel contiene una referencia de texto inválida.");
    }
    return sharedStrings[index];
  }
  if (type === "b") return decoded === "1" ? "TRUE" : "FALSE";
  return decoded;
}

function worksheetToCsv(xml: string, sharedStrings: string[]) {
  const rows: string[] = [];
  for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)) {
    const rowTag = /^<row\b[^>]*>/i.exec(rowMatch[0])?.[0] ?? "";
    const rowNumber = Number(getAttribute(rowTag, "r")) || rows.length + 1;
    if (!Number.isSafeInteger(rowNumber) || rowNumber < 1 || rowNumber > MAX_SHEET_ROWS) {
      throw new Error("La hoja excede el límite de filas permitido.");
    }
    if (rowNumber <= rows.length) throw new Error("La hoja Excel repite o desordena números de fila.");
    while (rows.length < rowNumber - 1) rows.push("");
    const cells = new Map<number, string>();
    let maximumColumn = -1;
    for (const cellMatch of rowMatch[1].matchAll(/<c\b[^>]*\/>|<c\b[^>]*>[\s\S]*?<\/c>/gi)) {
      const tag = /^<c\b[^>]*\/?>/i.exec(cellMatch[0])?.[0] ?? "";
      const index = columnIndex(getAttribute(tag, "r"));
      if (index > 16_383) throw new Error("La hoja excede el límite de columnas de Excel.");
      cells.set(index, cellValue(cellMatch[0], sharedStrings));
      maximumColumn = Math.max(maximumColumn, index);
    }
    rows.push(
      Array.from({ length: maximumColumn + 1 }, (_, index) => quoteCsv(cells.get(index) ?? ""))
        .join(","),
    );
  }
  return rows.join("\r\n");
}

async function loadWorkbook(buffer: ArrayBuffer) {
  if (buffer.byteLength > MAX_COMPRESSED_BYTES) {
    throw new Error("El archivo excede el límite de 10 MB.");
  }
  const bytes = new Uint8Array(buffer);
  const entries = readZipEntries(bytes);
  let totalUncompressed = 0;
  for (const entry of entries.values()) {
    totalUncompressed += entry.uncompressed_size;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error("El libro Excel supera el límite total de descompresión.");
    }
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const readText = async (path: string) => {
    const entry = entries.get(path);
    if (!entry) throw new Error(`El libro Excel no contiene ${path}.`);
    return decoder.decode(await readZipEntry(bytes, entry));
  };
  const workbook = await readText("xl/workbook.xml");
  const relationships = await readText("xl/_rels/workbook.xml.rels");
  const sharedEntry = entries.get("xl/sharedStrings.xml");
  const sharedStrings = sharedEntry
    ? parseSharedStrings(await readText("xl/sharedStrings.xml"))
    : [];
  return {
    sheets: getWorksheetPaths(workbook, relationships),
    readText,
    sharedStrings,
  };
}

export async function xlsxWorksheetToCsv(buffer: ArrayBuffer, sheetIndex = 0) {
  const { sheets, readText, sharedStrings } = await loadWorkbook(buffer);
  const sheet = sheets[sheetIndex];
  if (!sheet) throw new Error("El libro Excel no contiene la hoja solicitada.");
  const worksheet = await readText(sheet.path);
  return worksheetToCsv(worksheet, sharedStrings);
}

export async function xlsxWorkbookToCsvSheets(buffer: ArrayBuffer) {
  const { sheets, readText, sharedStrings } = await loadWorkbook(buffer);
  return Promise.all(sheets.map(async ({ name, index, path }) => ({
    name,
    index,
    csv: worksheetToCsv(await readText(path), sharedStrings),
  })));
}
