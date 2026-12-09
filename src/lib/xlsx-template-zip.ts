import { deflateRawSync, inflateRawSync } from "node:zlib";

type ZipEntry = {
  name: string;
  bytes: Uint8Array;
  compressed: Uint8Array;
  method: number;
  crc32: number;
  time: number;
  date: number;
  versionMadeBy: number;
  externalAttributes: number;
};

const CRC32_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  let remainder = value;
  for (let bit = 0; bit < 8; bit += 1) {
    remainder = remainder & 1 ? 0xedb88320 ^ (remainder >>> 1) : remainder >>> 1;
  }
  return remainder >>> 0;
});

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function assertRange(bytes: Uint8Array, offset: number, length: number) {
  if (offset < 0 || length < 0 || offset + length > bytes.length) {
    throw new Error("La plantilla XLSX está dañada o incompleta.");
  }
}

function findEndOfCentralDirectory(view: DataView) {
  const minimumOffset = Math.max(0, view.byteLength - 65_557);
  for (let offset = view.byteLength - 22; offset >= minimumOffset; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) return offset;
  }
  throw new Error("La plantilla XLSX no contiene un directorio ZIP válido.");
}

export function readXlsxEntries(input: Uint8Array) {
  const bytes = new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endOffset = findEndOfCentralDirectory(view);
  const totalEntries = view.getUint16(endOffset + 10, true);
  const directorySize = view.getUint32(endOffset + 12, true);
  const directoryOffset = view.getUint32(endOffset + 16, true);
  if (
    view.getUint16(endOffset + 4, true) !== 0 ||
    view.getUint16(endOffset + 6, true) !== 0 ||
    view.getUint16(endOffset + 8, true) !== totalEntries ||
    totalEntries === 0xffff ||
    directoryOffset === 0xffffffff ||
    directorySize === 0xffffffff
  ) {
    throw new Error("La plantilla XLSX usa una estructura ZIP no compatible.");
  }
  assertRange(bytes, directoryOffset, directorySize);

  const decoder = new TextDecoder();
  const entries = new Map<string, ZipEntry>();
  let offset = directoryOffset;
  for (let index = 0; index < totalEntries; index += 1) {
    assertRange(bytes, offset, 46);
    if (view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error("El directorio ZIP de la plantilla está dañado.");
    }
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const crc = view.getUint32(offset + 16, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const externalAttributes = view.getUint32(offset + 38, true);
    const localOffset = view.getUint32(offset + 42, true);
    const recordLength = 46 + nameLength + extraLength + commentLength;
    assertRange(bytes, offset, recordLength);
    if (flags & 1 || compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error("La plantilla XLSX usa cifrado o ZIP64, que no son compatibles.");
    }
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    if (entries.has(name)) throw new Error("La plantilla XLSX contiene rutas ZIP duplicadas.");

    assertRange(bytes, localOffset, 30);
    if (view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error("Una sección de la plantilla XLSX está dañada.");
    }
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    assertRange(bytes, dataOffset, compressedSize);
    const compressed = bytes.slice(dataOffset, dataOffset + compressedSize);
    let contents: Uint8Array;
    if (method === 0) contents = compressed.slice();
    else if (method === 8) contents = inflateRawSync(compressed);
    else throw new Error("La plantilla XLSX usa un método ZIP no compatible.");
    if (contents.length !== uncompressedSize || crc32(contents) !== crc) {
      throw new Error("Una sección de la plantilla XLSX no superó la verificación de integridad.");
    }
    entries.set(name, {
      name,
      bytes: contents,
      compressed,
      method,
      crc32: crc,
      time: view.getUint16(localOffset + 10, true),
      date: view.getUint16(localOffset + 12, true),
      versionMadeBy: view.getUint16(offset + 4, true),
      externalAttributes,
    });
    offset += recordLength;
  }
  return entries;
}

function writeUInt16(target: Uint8Array, offset: number, value: number) {
  new DataView(target.buffer, target.byteOffset, target.byteLength).setUint16(offset, value, true);
}

function writeUInt32(target: Uint8Array, offset: number, value: number) {
  new DataView(target.buffer, target.byteOffset, target.byteLength).setUint32(offset, value, true);
}

export function writeXlsxEntries(entries: Map<string, ZipEntry>, replacements: Map<string, Uint8Array>) {
  const encoder = new TextEncoder();
  const localRecords: Uint8Array[] = [];
  const centralRecords: Uint8Array[] = [];
  let localOffset = 0;

  for (const [name, entry] of entries) {
    const nameBytes = encoder.encode(name);
    const updatedBytes = replacements.get(name);
    const contents = updatedBytes ?? entry.bytes;
    const compressed = updatedBytes
      ? new Uint8Array(deflateRawSync(contents, { level: 6 }))
      : entry.compressed;
    const method = updatedBytes ? 8 : entry.method;
    const checksum = updatedBytes ? crc32(contents) : entry.crc32;
    if (nameBytes.length > 0xffff || compressed.length > 0xffffffff || contents.length > 0xffffffff) {
      throw new Error("La plantilla XLSX excede el tamaño ZIP compatible.");
    }

    const local = new Uint8Array(30 + nameBytes.length + compressed.length);
    writeUInt32(local, 0, 0x04034b50);
    writeUInt16(local, 4, 20);
    writeUInt16(local, 6, 0x0800);
    writeUInt16(local, 8, method);
    writeUInt16(local, 10, entry.time);
    writeUInt16(local, 12, entry.date);
    writeUInt32(local, 14, checksum);
    writeUInt32(local, 18, compressed.length);
    writeUInt32(local, 22, contents.length);
    writeUInt16(local, 26, nameBytes.length);
    local.set(nameBytes, 30);
    local.set(compressed, 30 + nameBytes.length);
    localRecords.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    writeUInt32(central, 0, 0x02014b50);
    writeUInt16(central, 4, entry.versionMadeBy);
    writeUInt16(central, 6, 20);
    writeUInt16(central, 8, 0x0800);
    writeUInt16(central, 10, method);
    writeUInt16(central, 12, entry.time);
    writeUInt16(central, 14, entry.date);
    writeUInt32(central, 16, checksum);
    writeUInt32(central, 20, compressed.length);
    writeUInt32(central, 24, contents.length);
    writeUInt16(central, 28, nameBytes.length);
    writeUInt32(central, 38, entry.externalAttributes);
    writeUInt32(central, 42, localOffset);
    central.set(nameBytes, 46);
    centralRecords.push(central);
    localOffset += local.length;
  }

  if (entries.size > 0xffff || localOffset > 0xffffffff) {
    throw new Error("La plantilla XLSX excede el tamaño ZIP compatible.");
  }
  const centralOffset = localOffset;
  const centralSize = centralRecords.reduce((sum, record) => sum + record.length, 0);
  if (centralOffset + centralSize > 0xffffffff) {
    throw new Error("La plantilla XLSX excede el tamaño ZIP compatible.");
  }
  const end = new Uint8Array(22);
  writeUInt32(end, 0, 0x06054b50);
  writeUInt16(end, 8, entries.size);
  writeUInt16(end, 10, entries.size);
  writeUInt32(end, 12, centralSize);
  writeUInt32(end, 16, centralOffset);
  const records = [...localRecords, ...centralRecords, end];
  const output = new Uint8Array(records.reduce((sum, record) => sum + record.length, 0));
  let offset = 0;
  for (const record of records) {
    output.set(record, offset);
    offset += record.length;
  }
  return output;
}

export function writeZipArchive(files: Map<string, Uint8Array>) {
  const entries = new Map<string, ZipEntry>();
  for (const [name, bytes] of files) {
    entries.set(name, {
      name,
      bytes,
      compressed: new Uint8Array(),
      method: 0,
      crc32: crc32(bytes),
      time: 0,
      date: 0,
      versionMadeBy: 20,
      externalAttributes: 0,
    });
  }
  return writeXlsxEntries(entries, files);
}
