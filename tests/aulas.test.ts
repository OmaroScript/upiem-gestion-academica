import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import test from "node:test";
import { validateAulaInput } from "../src/lib/aulas.ts";
import {
  buildStructureImportCsv,
  buildTeacherScheduleLoadCsv,
  buildStructureCsvReport,
  encodeCsvCell,
} from "../src/lib/csv.ts";
import { validateTipoAulaInput } from "../src/lib/tipos-aula.ts";
import { validateNivelAcademicoInput } from "../src/lib/niveles-academicos.ts";
import { validateCarreraInput } from "../src/lib/carreras.ts";
import { getDatabaseUrl } from "../src/lib/database-url.ts";
import {
  basicCatalogs,
  validateBasicCatalogInput,
} from "../src/lib/catalog-definitions.ts";
import { validateCicloInput } from "../src/lib/ciclos.ts";
import {
  validateTurnoInput,
  validateTurnoRangoInput,
} from "../src/lib/turnos.ts";
import { validateGrupoInput } from "../src/lib/grupos.ts";
import { validatePlanInput } from "../src/lib/planes.ts";
import { validateMateriaInput } from "../src/lib/materias.ts";
import { validatePlazaDocenteInput } from "../src/lib/plazas-docentes.ts";
import { validateZonaPagadoraInput } from "../src/lib/zonas-pagadoras.ts";
import {
  parseStructureCsvPreview,
  serializeStructureCsv,
} from "../src/lib/structure-csv-preview.ts";
import {
  createLocalStructureImport,
  parseLocalStructureImport,
} from "../src/lib/structure-import-storage.ts";
import { formatOfertaParameterValue } from "../src/lib/oferta-parameters.ts";
import {
  decomposeWeeklyHours,
  simulateSchedule,
} from "../src/lib/schedule-simulator.ts";
import {
  createDemoScheduleData,
  mergeStructureIntoScheduleSimulator,
  parseScheduleSimulatorData,
} from "../src/lib/schedule-simulator-data.ts";
import { xlsxWorkbookToCsvSheets, xlsxWorksheetToCsv } from "../src/lib/xlsx-to-csv.ts";

function createDeflatedZip(entries: {
  name: string;
  contents: string;
  corrupt_checksum?: boolean;
}[]) {
  const localRecords: Buffer[] = [];
  const centralRecords: Buffer[] = [];
  let localOffset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name);
    const raw = Buffer.from(entry.contents);
    const compressed = deflateRawSync(raw);
    const checksum = testCrc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    localRecords.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE((checksum ^ (entry.corrupt_checksum ? 1 : 0)) >>> 0, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(localOffset, 42);
    centralRecords.push(central, name);
    localOffset += local.length + name.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralRecords);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(localOffset, 16);
  const zip = Buffer.concat([...localRecords, centralDirectory, end]);
  return zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer;
}

function testCrc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function excelColumn(index: number) {
  let result = "";
  let value = index + 1;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

test("normaliza los campos de texto y permite campos opcionales vacíos", () => {
  const result = validateAulaInput({
    clave: "  lc-1 ",
    nombre: " Laboratorio ",
    id_tipo_aula: "2",
    capacidad: "",
    edificio: " ",
    piso: "",
    estatus: "1",
  });

  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.data, {
    clave: "LC-1",
    nombre: "Laboratorio",
    id_tipo_aula: 2,
    capacidad: null,
    edificio: null,
    piso: null,
    estatus: 1,
  });
});

test("requiere tipo de aula para registros activos", () => {
  const result = validateAulaInput({
    clave: "A1",
    nombre: "Aula 1",
    id_tipo_aula: null,
    capacidad: null,
    estatus: 1,
  });

  assert.equal(
    result.errors.id_tipo_aula,
    "Selecciona un tipo de aula para las aulas activas.",
  );
  assert.equal(result.data, undefined);
});

test("permite aulas inactivas sin tipo y conserva capacidad positiva", () => {
  const result = validateAulaInput({
    clave: "A1",
    nombre: "Aula 1",
    id_tipo_aula: null,
    capacidad: "35",
    estatus: 0,
  });

  assert.deepEqual(result.errors, {});
  assert.equal(result.data?.estatus, 0);
  assert.equal(result.data?.capacidad, 35);
});

test("rechaza datos fuera de dominio y tipos opcionales mal formados", () => {
  const result = validateAulaInput({
    clave: "",
    nombre: "Aula",
    id_tipo_aula: true,
    capacidad: "1.5",
    edificio: 10,
    estatus: true,
  });

  assert.ok(result.errors.clave);
  assert.ok(result.errors.id_tipo_aula);
  assert.ok(result.errors.capacidad);
  assert.ok(result.errors.edificio);
  assert.ok(result.errors.estatus);
  assert.equal(result.data, undefined);
});

test("rechaza objetos que no sean payloads", () => {
  const result = validateAulaInput([]);
  assert.equal(result.errors.form, "Los datos enviados no son válidos.");
});

test("escapa valores CSV y neutraliza fórmulas de hoja de cálculo", () => {
  assert.equal(encodeCsvCell('Aula "A"'), '"Aula ""A"""');
  assert.equal(encodeCsvCell("=HYPERLINK(url)"), "\"'=HYPERLINK(url)\"");
  assert.equal(encodeCsvCell("  +1+1"), "\"'  +1+1\"");
});

test("normaliza el tipo de aula y acepta su estatus booleano", () => {
  const result = validateTipoAulaInput({ nombre: " laboratorio ", estatus: "1" });
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.data, { nombre: "LABORATORIO", estatus: true });
});

test("valida nombre requerido, longitud máxima y estatus de tipo de aula", () => {
  const empty = validateTipoAulaInput({ nombre: "   ", estatus: "2" });
  assert.ok(empty.errors.nombre);
  assert.ok(empty.errors.estatus);

  const tooLong = validateTipoAulaInput({ nombre: "A".repeat(81) });
  assert.ok(tooLong.errors.nombre);
});

test("normaliza y valida los niveles académicos", () => {
  const valid = validateNivelAcademicoInput({ nombre: " licenciatura ", estatus: "0" });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.data, { nombre: "LICENCIATURA", estatus: false });

  const invalid = validateNivelAcademicoInput({ nombre: "A".repeat(51), estatus: "x" });
  assert.ok(invalid.errors.nombre);
  assert.ok(invalid.errors.estatus);
});

test("valida la relación obligatoria de carreras activas con niveles", () => {
  const active = validateCarreraInput({
    clave: " ing ",
    nombre: " Ingeniería ",
    id_nivel_academico: "3",
    estatus: "1",
  });
  assert.deepEqual(active.errors, {});
  assert.deepEqual(active.data, {
    clave: "ing",
    nombre: "Ingeniería",
    id_nivel_academico: 3,
    estatus: 1,
  });

  const inactive = validateCarreraInput({
    clave: "",
    nombre: "Carrera histórica",
    id_nivel_academico: null,
    estatus: 0,
  });
  assert.deepEqual(inactive.errors, {});
  assert.equal(inactive.data?.clave, null);
});

test("rechaza carrera activa sin nivel y entradas de carrera no válidas", () => {
  const result = validateCarreraInput({
    clave: "x".repeat(21),
    nombre: "",
    id_nivel_academico: "abc",
    estatus: 1,
  });
  assert.ok(result.errors.clave);
  assert.ok(result.errors.nombre);
  assert.ok(result.errors.id_nivel_academico);
  assert.equal(result.data, undefined);
});

test("requiere DATABASE_URL de PostgreSQL y no usa DB_* locales", () => {
  assert.equal(
    getDatabaseUrl({
      DATABASE_URL: "postgresql://app:password@db.example:5432/postgres",
      DB_HOST: "ignored",
    }),
    "postgresql://app:password@db.example:5432/postgres",
  );

  assert.throws(() => getDatabaseUrl({ DB_HOST: "127.0.0.1", DB_USER: "root", DB_NAME: "local" }), /Supabase/);
  for (const url of ["mysql://root@localhost/app", "postgresql://app@localhost/postgres", "postgresql://app@127.0.0.1/postgres", "postgresql://app@[::1]/postgres", "invalid"]) {
    assert.throws(() => getDatabaseUrl({ DATABASE_URL: url }), /DATABASE_URL/);
  }
});

test("falla explícitamente sin configuración PostgreSQL de Supabase", () => {
  assert.throws(() => getDatabaseUrl({}), /PostgreSQL de Supabase/);
});

test("formatea valores de parámetros de oferta según su tipo", () => {
  const base = {
    valor_texto: null,
    valor_numero: null,
    valor_booleano: null,
    valor_json: null,
  };
  assert.equal(formatOfertaParameterValue({ ...base, tipo_valor: "TEXT", valor_texto: "ABC" }), "ABC");
  assert.equal(formatOfertaParameterValue({ ...base, tipo_valor: "NUMERIC", valor_numero: "12.50" }), "12.50");
  assert.equal(formatOfertaParameterValue({ ...base, tipo_valor: "BOOLEAN", valor_booleano: false }), "INACTIVO");
  assert.equal(formatOfertaParameterValue({ ...base, tipo_valor: "BOOLEAN" }), "Sin valor");
  assert.equal(formatOfertaParameterValue({ ...base, tipo_valor: "JSON", valor_json: { dias: [1, 2] } }), '{"dias":[1,2]}');
  assert.equal(formatOfertaParameterValue({ ...base, tipo_valor: "OTHER" }), "Tipo de valor no reconocido: OTHER");
});

test("lee la primera hoja XLSX y convierte celdas compartidas y horas de Excel", async () => {
  const shared: string[] = [];
  const makeSharedCell = (reference: string, value: string) => {
    const index = shared.push(value) - 1;
    return `<c r="${reference}" t="s"><v>${index}</v></c>`;
  };
  const headers = [
    "Consecutivo", "Carrera", "Semestre", "Turno", "Grupo", "Clave materia",
    "Clave estructura", "Asignatura", "Academia", "Docente", "Num. empleado",
    "RFC", "Tipo docente", "Tipo aula", "Ocupabilidad", "Horas",
    ...Array.from({ length: 19 }, (_, index) => `Dato ${index + 17}`),
  ];
  const headingRow = headers.map((value, index) =>
    makeSharedCell(`${excelColumn(index)}1`, value),
  ).join("");
  const rowValues = Array.from({ length: 35 }, () => "");
  rowValues[0] = "1";
  rowValues[4] = "2IM1";
  rowValues[7] = "Cálculo";
  rowValues[9] = "Docente Á & Uno";
  rowValues[18] = "0.3333333333";
  rowValues[19] = "0.375";
  const dataRow = rowValues.map((value, index) =>
    index === 7
      ? `<c r="H2" t="inlineStr"><is><t>${value}</t></is></c>`
      : makeSharedCell(`${excelColumn(index)}2`, value),
  ).join("");
  const workbook = createDeflatedZip([
    {
      name: "xl/workbook.xml",
      contents: '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="1"/></bookViews><sheets><sheet name="Datos" sheetId="1" r:id="rId1"/><sheet name="Resumen" sheetId="2" r:id="rId2"/></sheets></workbook>',
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      contents: '<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId2" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    },
    {
      name: "xl/worksheets/sheet1.xml",
      contents: "<worksheet><sheetData><row r=\"1\"><c r=\"A1\" t=\"inlineStr\"><is><t>Resumen irrelevante</t></is></c></row></sheetData></worksheet>",
    },
    {
      name: "xl/sharedStrings.xml",
      contents: `<sst>${shared.map((value) => `<si><t>${value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</t></si>`).join("")}</sst>`,
    },
    {
      name: "xl/worksheets/sheet2.xml",
      contents: `<worksheet><sheetData><row r="1">${headingRow}</row><row r="2">${dataRow}</row></sheetData></worksheet>`,
    },
  ]);
  const result = parseStructureCsvPreview(await xlsxWorksheetToCsv(workbook));

  assert.equal(result.total_records, 1);
  assert.equal(result.rows[0].values[7], "Cálculo");
  assert.equal(result.rows[0].values[9], "Docente Á & Uno");
  assert.equal(result.schedule_blocks, 1);
  assert.equal(result.errors.length, 0);
  const sheets = await xlsxWorkbookToCsvSheets(workbook);
  assert.deepEqual(sheets.map(({ name }) => name), ["Datos", "Resumen"]);
  assert.match(sheets[0].csv, /Consecutivo/);
  assert.match(sheets[1].csv, /Resumen irrelevante/);
});

test("rechaza libros Excel corruptos e incompletos", async () => {
  const badChecksum = createDeflatedZip([
    { name: "xl/workbook.xml", contents: "<workbook/>", corrupt_checksum: true },
  ]);
  await assert.rejects(() => xlsxWorksheetToCsv(badChecksum), /integridad/);
  await assert.rejects(() => xlsxWorksheetToCsv(new ArrayBuffer(16)), /directorio ZIP/);
});

test("reconoce los 41 encabezados exactos del formato oficial 27-2", () => {
  const headers = [
    "CONSECUTIVO", "CARRERA", "SEMESTRE", "TURNO", "GRUPO", "CLAVE",
    "ID ESTRUCTURA", "ASIGNATURA", "ACADEMIA", "DOCENTE", "N° EMPLEADO",
    "RFC", "TIPO DOCENTE", "TIPO DE AULA", "OCUPABILIDAD", "HORAS", "H.N.",
    "AULA", "LUNES ENTRADA", "LUNES SALIDA", "AULA", "MARTES ENTRADA",
    "MARTES SALIDA", "AULA", "MIÉRCOLES ENTRADA", "MIÉRCOLES SALIDA",
    "AULA", "JUEVES ENTRADA", "JUEVES SALIDA", "AULA", "VIERNES ENTRADA",
    "VIERNES SALIDA", "HORAS DE BASE", "HORAS INTERINAS", "CARGAS PARCIALES",
    "HORAS LUNES CALCULADAS", "HORAS MARTES CALCULADAS",
    "HORAS MIERCOLES CALCULADAS", "HORAS JUEVES CALCULADAS",
    "HORAS VIERNES CALCULADAS", "HORAS MIXTAS CALCULADAS",
  ];
  assert.equal(headers.length, 41);
  const row = Array.from({ length: 41 }, () => "");
  row[0] = "1";
  row[7] = "Materia demo";
  const result = parseStructureCsvPreview(`${headers.join(",")}\n${row.join(",")}`);

  assert.equal(result.expected_columns, 41);
  assert.deepEqual(result.header_issues, []);
  assert.deepEqual(result.errors, []);
});

test("carga y valida el conjunto de datos simulado desde JSON", () => {
  const sample = createDemoScheduleData();
  const parsed = parseScheduleSimulatorData(JSON.stringify(sample));
  assert.equal(parsed.teachers.length, 3);
  assert.equal(parsed.tasks.length, 6);
  const weeklyTask = {
    id: "weekly",
    subject: "Materia semanal",
    teacher_id: "demo-ana",
    group: "2IM1",
    room: "Aula A",
    duration_minutes: 0,
    weekly_hours: 3.5,
  };
  assert.equal(parseScheduleSimulatorData(JSON.stringify({
    teachers: sample.teachers,
    tasks: [weeklyTask],
  })).tasks[0].weekly_hours, 3.5);
  const proposal = simulateSchedule(parsed.tasks, parsed.teachers);
  assert.equal(proposal.scheduled.length, 6);
  assert.equal(proposal.search_complete, true);
  assert.throws(() => parseScheduleSimulatorData("{"), /JSON válido/);
  assert.throws(() => parseScheduleSimulatorData(JSON.stringify({ teachers: [], tasks: [{ duration_minutes: -2 }] })), /formato desconocido/);
  assert.throws(() => parseScheduleSimulatorData(JSON.stringify({
    teachers: [
      { id: "duplicate", name: "Uno", preferences: [] },
      { id: "duplicate", name: "Dos", preferences: [] },
    ],
    tasks: [],
  })), /identificadores repetidos/);
});

test("detecta choques simulados de grupo y aula entre docentes distintos", () => {
  const teachers = ["t1", "t2"].map((id) => ({
    id,
    name: id,
    preferences: [{ day: 1, start: 480, end: 540, priority: 1 }],
  }));
  const sharedRoom = simulateSchedule([
    { id: "a", subject: "A", teacher_id: "t1", group: "G1", room: "Aula compartida", duration_minutes: 60 },
    { id: "b", subject: "B", teacher_id: "t2", group: "G2", room: "Aula compartida", duration_minutes: 60 },
  ], teachers);
  const sharedGroup = simulateSchedule([
    { id: "c", subject: "C", teacher_id: "t1", group: "G3", room: "Aula 1", duration_minutes: 60 },
    { id: "d", subject: "D", teacher_id: "t2", group: "G3", room: "Aula 2", duration_minutes: 60 },
  ], teachers);

  assert.equal(sharedRoom.scheduled.length, 1);
  assert.equal(sharedGroup.scheduled.length, 1);
});

test("aplica la ventana base, preferencias opcionales y tope diario del generador legado", () => {
  const teacher = { id: "teacher", name: "Docente", preferences: [] };
  const freeTasks = [{
    id: "without-preferences",
    subject: "Materia",
    teacher_id: "teacher",
    group: "G1",
    room: "A1",
    duration_minutes: 60,
  }];
  const unrestricted = simulateSchedule(freeTasks, [teacher]);
  assert.equal(unrestricted.scheduled.length, 1);
  assert.equal(unrestricted.scheduled[0].preference_priority, 0);
  assert.ok(unrestricted.scheduled[0].start >= 7 * 60);
  assert.ok(unrestricted.scheduled[0].end <= 21 * 60);

  const dailyLimit = simulateSchedule(
    Array.from({ length: 4 }, (_, index) => ({
      id: `daily-${index}`,
      subject: `Materia ${index}`,
      teacher_id: "teacher",
      group: `G${index}`,
      room: `A${index}`,
      duration_minutes: 60,
    })),
    [{ ...teacher, preferences: [{ day: 1, start: 7 * 60, end: 12 * 60, priority: 1 }] }],
  );
  assert.equal(dailyLimit.scheduled.length, 3);
  assert.equal(dailyLimit.unscheduled.length, 1);
});

test("descompone horas semanales con bloques legado y programa cada sesión", () => {
  assert.deepEqual(decomposeWeeklyHours(3.5), [120, 90]);
  assert.deepEqual(decomposeWeeklyHours(4.5), []);
  assert.deepEqual(decomposeWeeklyHours(2.5), []);
  assert.deepEqual(decomposeWeeklyHours(0), []);
  const task = {
    id: "weekly",
    subject: "Materia semanal",
    teacher_id: "teacher",
    group: "G1",
    room: "A1",
    duration_minutes: 0,
    weekly_hours: 3.5,
  };
  const teacher = {
    id: "teacher",
    name: "Docente",
    preferences: [
      { day: 1, start: 7 * 60, end: 9 * 60, priority: 2 },
      { day: 2, start: 7 * 60, end: 8 * 60 + 30, priority: 2 },
    ],
  };
  const result = simulateSchedule([task], [teacher]);
  assert.equal(result.scheduled.length, 2);
  assert.deepEqual(result.scheduled.map((entry) => entry.duration_minutes).sort((a, b) => b - a), [120, 90]);
  assert.ok(result.scheduled.every((entry) => entry.source_task_id === task.id));
  assert.equal(simulateSchedule([{ ...task, weekly_hours: 2.5 }], [teacher]).unscheduled.length, 1);
});

test("convierte filas del formato oficial a actividades semanales del simulador", () => {
  const headers = Array.from({ length: 41 }, (_, index) => `Columna ${index + 1}`);
  const makeRow = (consecutivo: string, teacher: string, hours: string) => {
    const values = Array.from({ length: 41 }, () => "");
    values[0] = consecutivo;
    values[4] = "2IM1";
    values[5] = `MAT${consecutivo}`;
    values[7] = "Materia importada";
    values[9] = teacher;
    values[15] = hours;
    values[17] = "Aula A";
    return values;
  };
  const preview = parseStructureCsvPreview([
    headers.join(","),
    makeRow("1", "Ana Torres (demo)", "3.5").join(","),
    makeRow("2", "N/A", "2").join(","),
    makeRow("3", "Docente nuevo", "no válido").join(","),
  ].join("\n"));
  const result = mergeStructureIntoScheduleSimulator(preview, createDemoScheduleData());

  assert.equal(result.imported_count, 1);
  assert.equal(result.no_offer_count, 1);
  assert.equal(result.skipped_count, 1);
  assert.equal(result.data.teachers.length, 3);
  assert.equal(result.data.tasks.length, 7);
  assert.equal(result.data.tasks.at(-1)?.weekly_hours, 3.5);
  assert.equal(result.data.tasks.at(-1)?.teacher_id, "demo-ana");
});

test("serializa para persistencia conservando celdas que parecen fórmulas", () => {
  const headers = Array.from({ length: 35 }, (_, index) => `Columna ${index + 1}`);
  const values = Array.from({ length: 35 }, () => "");
  values[0] = "1";
  values[7] = "=HYPERLINK(\"https://example.com\")";
  const parsed = parseStructureCsvPreview(`${headers.join(",")}\n${values.map((value) => `"${value.replaceAll('"', '""')}"`).join(",")}`);
  const serialized = serializeStructureCsv(parsed);
  assert.match(serialized, /"=HYPERLINK/);
  assert.equal(parseStructureCsvPreview(serialized).rows[0].values[7], values[7]);
});

test("optimiza horarios de muestra sin traslapes y señala tareas sin espacio", () => {
  const teachers = [{
    id: "teacher-1",
    name: "Docente Demo",
    preferences: [
      { day: 1, start: 8 * 60, end: 10 * 60, priority: 8 },
      { day: 2, start: 8 * 60, end: 9 * 60, priority: 3 },
    ],
  }];
  const tasks = [
    { id: "a", subject: "Álgebra", teacher_id: "teacher-1", group: "G1", room: "A1", duration_minutes: 60 },
    { id: "b", subject: "Cálculo", teacher_id: "teacher-1", group: "G2", room: "A2", duration_minutes: 60 },
    { id: "c", subject: "Geometría", teacher_id: "teacher-1", group: "G1", room: "A3", duration_minutes: 60 },
    { id: "d", subject: "Materia con docente faltante", teacher_id: "missing", group: "G4", room: "A4", duration_minutes: 60 },
  ];
  const result = simulateSchedule(tasks, teachers);

  assert.equal(result.scheduled.length, 3);
  assert.equal(result.unscheduled.length, 1);
  assert.match(result.unscheduled[0].reason, /docente no existe/);
  assert.ok(result.scheduled.every((entry) => entry.day === 1 || entry.day === 2));
  for (let left = 0; left < result.scheduled.length; left += 1) {
    for (let right = left + 1; right < result.scheduled.length; right += 1) {
      const first = result.scheduled[left];
      const second = result.scheduled[right];
      if (first.day !== second.day) continue;
      assert.ok(first.end <= second.start || second.end <= first.start);
    }
  }
  assert.equal(result.search_complete, true);
});

test("exporta y vuelve a leer el borrador completo sin ocultar columnas faltantes o extras", () => {
  const headers = Array.from({ length: 35 }, (_, index) => `C${index + 1}`);
  const records = Array.from({ length: 60 }, (_, index) => {
    const row = Array.from({ length: 35 }, () => "");
    row[0] = String(index + 1);
    row[7] = index === 0 ? "=1+1" : `Materia ${index + 1}`;
    return row;
  });
  records[1].push("columna extra");
  records[2].length = 33;
  const parsed = parseStructureCsvPreview([
    headers.join(","),
    ...records.map((row) => row.join(",")),
  ].join("\n"));
  const exported = buildStructureImportCsv(parsed);
  const restored = parseStructureCsvPreview(exported);

  assert.equal(restored.total_records, 60);
  assert.equal(restored.source_headers.length, 35);
  assert.equal(restored.rows[0].values[7], "'=1+1");
  assert.equal(restored.rows[1].values.length, 36);
  assert.equal(restored.rows[2].values.length, 33);
  assert.ok(restored.errors.some((error) => error.includes("columnas adicionales")));
  assert.ok(restored.errors.some((error) => error.includes("faltan columnas")));
});

test("rechaza sesiones mayores a dos horas y permite docentes sin preferencias", () => {
  const teacher = { id: "t", name: "Docente", preferences: [{ day: 1, start: 480, end: 720, priority: 1 }] };
  const result = simulateSchedule([
    { id: "long", subject: "Sesión larga", teacher_id: "t", group: "G1", room: "A1", duration_minutes: 150 },
    { id: "short", subject: "Sesión corta", teacher_id: "t", group: "G2", room: "A2", duration_minutes: 60 },
    { id: "none", subject: "Sin preferencia", teacher_id: "empty", group: "G3", room: "A3", duration_minutes: 60 },
  ], [teacher, { id: "empty", name: "Sin horario", preferences: [] }]);

  assert.deepEqual(result.scheduled.map((entry) => entry.id), ["none", "short"]);
  assert.match(result.unscheduled.find((entry) => entry.task.id === "long")?.reason ?? "", /2 horas/);
  assert.equal(result.scheduled.find((entry) => entry.id === "none")?.preference_priority, 0);
});

test("valida y normaliza entradas del catálogo básico", () => {
  const modalidad = basicCatalogs.find((catalog) => catalog.slug === "modalidades");
  assert.ok(modalidad);
  const valid = validateBasicCatalogInput(modalidad, {
    nombre: " en línea ",
    estatus: "1",
    ignored: "not persisted",
  });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.data, { nombre: "EN LÍNEA", estatus: true });

  const invalid = validateBasicCatalogInput(modalidad, {
    nombre: " ",
    estatus: "yes",
  });
  assert.ok(invalid.errors.nombre);
  assert.ok(invalid.errors.estatus);
  assert.equal(invalid.data, undefined);
});

test("valida ciclos, fechas y banderas booleanas", () => {
  const valid = validateCicloInput({
    nombre: "2026-2",
    fecha_inicio: "2026-08-01",
    fecha_fin: "2026-12-20",
    vigente: "1",
    estatus: true,
  });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.data, {
    nombre: "2026-2",
    fecha_inicio: "2026-08-01",
    fecha_fin: "2026-12-20",
    vigente: true,
    estatus: true,
  });

  const invalid = validateCicloInput({
    nombre: "2026-2027-CICLO",
    fecha_inicio: "2026-12-31",
    fecha_fin: "2026-12-01",
    vigente: "sí",
    estatus: "0",
  });
  assert.ok(invalid.errors.nombre);
  assert.ok(invalid.errors.fecha_fin);
  assert.ok(invalid.errors.vigente);
});

test("normaliza y valida los turnos", () => {
  const valid = validateTurnoInput({
    clave: " m ",
    nombre: " matutino ",
    estatus: "1",
  });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.data, {
    clave: "M",
    nombre: "MATUTINO",
    estatus: true,
  });

  const invalid = validateTurnoInput({
    clave: "N",
    nombre: " ",
    estatus: "sí",
  });
  assert.ok(invalid.errors.clave);
  assert.ok(invalid.errors.nombre);
  assert.ok(invalid.errors.estatus);
  assert.equal(invalid.data, undefined);
});

test("valida rangos de turno y rechaza horas invertidas", () => {
  const valid = validateTurnoRangoInput({
    id_turno: "2",
    dia_semana: "5",
    hora_inicio: "08:00",
    hora_fin: "13:30",
    estatus: "0",
  });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.data, {
    id_turno: 2,
    dia_semana: 5,
    hora_inicio: "08:00",
    hora_fin: "13:30",
    estatus: false,
  });

  const invalid = validateTurnoRangoInput({
    id_turno: 0,
    dia_semana: 8,
    hora_inicio: "10:00",
    hora_fin: "08:00",
    estatus: "invalid",
  });
  assert.ok(invalid.errors.id_turno);
  assert.ok(invalid.errors.dia_semana);
  assert.ok(invalid.errors.hora_fin);
  assert.ok(invalid.errors.estatus);
  assert.equal(invalid.data, undefined);

  const malformedTime = validateTurnoRangoInput({
    id_turno: 1,
    dia_semana: 1,
    hora_inicio: "25:00",
    hora_fin: "26:00",
  });
  assert.ok(malformedTime.errors.hora_inicio);
  assert.ok(malformedTime.errors.hora_fin);
});

test("valida grupos, semestre y relaciones obligatorias", () => {
  const valid = validateGrupoInput({
    grupo: "  2IM1 ",
    semestre: "2",
    id_carrera: "3",
    id_modalidad: "1",
    id_turno: "2",
    estatus: "1",
  });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.data, {
    grupo: "2IM1",
    semestre: 2,
    id_carrera: 3,
    id_modalidad: 1,
    id_turno: 2,
    estatus: true,
  });

  const invalid = validateGrupoInput({
    grupo: "",
    semestre: 13,
    id_carrera: 0,
    id_modalidad: "x",
    id_turno: null,
    estatus: "invalid",
  });
  assert.ok(invalid.errors.grupo);
  assert.ok(invalid.errors.semestre);
  assert.ok(invalid.errors.id_carrera);
  assert.ok(invalid.errors.id_modalidad);
  assert.ok(invalid.errors.id_turno);
  assert.ok(invalid.errors.estatus);
  assert.equal(invalid.data, undefined);
});

test("valida planes, campos opcionales y vigencia", () => {
  const valid = validatePlanInput({
    id_carrera: "2",
    clave: "  PLAN-2025 ",
    nombre: " Ingeniería en sistemas ",
    version: "",
    vigente_desde: "2025-01-01",
    vigente_hasta: "2028-12-31",
    estatus: "1",
  });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.data, {
    id_carrera: 2,
    clave: "PLAN-2025",
    nombre: "Ingeniería en sistemas",
    version: null,
    vigente_desde: "2025-01-01",
    vigente_hasta: "2028-12-31",
    estatus: true,
  });

  const invalid = validatePlanInput({
    id_carrera: 0,
    nombre: "",
    clave: "x".repeat(31),
    version: "x".repeat(51),
    vigente_desde: "2025-02-01",
    vigente_hasta: "2025-01-01",
    estatus: "invalid",
  });
  assert.ok(invalid.errors.id_carrera);
  assert.ok(invalid.errors.nombre);
  assert.ok(invalid.errors.clave);
  assert.ok(invalid.errors.version);
  assert.ok(invalid.errors.vigente_hasta);
  assert.ok(invalid.errors.estatus);
  assert.equal(invalid.data, undefined);

  const invalidDate = validatePlanInput({
    id_carrera: 1,
    nombre: "Plan",
    vigente_desde: "2025-02-29",
  });
  assert.ok(invalidDate.errors.vigente_desde);
});

test("valida materias, relaciones, titulares y valores decimales", () => {
  const valid = validateMateriaInput({
    clave_estructura: " abc-123 ",
    id_especialidad_asignatura: "1",
    id_tipo_aula: 2,
    id_academia: "3",
    clave_materia: " mat ",
    titular_materia: "1",
    nombre: " fundamentos de programación ",
    creditos: "5",
    horas_teoria: "3.5",
    horas_practica: "",
    estatus: "0",
  });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.data, {
    clave_estructura: "ABC-123",
    id_especialidad_asignatura: 1,
    id_tipo_aula: 2,
    id_academia: 3,
    clave_materia: "MAT",
    titular_materia: true,
    nombre: "FUNDAMENTOS DE PROGRAMACIÓN",
    creditos: "5.00",
    horas_teoria: "3.50",
    horas_practica: null,
    estatus: false,
  });

  const invalid = validateMateriaInput({
    clave_estructura: "",
    id_especialidad_asignatura: 0,
    id_tipo_aula: "x",
    id_academia: null,
    clave_materia: "A".repeat(6),
    titular_materia: "maybe",
    nombre: "",
    creditos: "-1",
    horas_teoria: "1000",
    horas_practica: "2.345",
    estatus: "maybe",
  });
  for (const field of [
    "clave_estructura",
    "id_especialidad_asignatura",
    "id_tipo_aula",
    "id_academia",
    "clave_materia",
    "titular_materia",
    "nombre",
    "creditos",
    "horas_teoria",
    "horas_practica",
    "estatus",
  ]) {
    assert.ok(invalid.errors[field], `expected validation error for ${field}`);
  }
  assert.equal(invalid.data, undefined);
});

test("valida zona pagadora, normaliza campos y permite UR vacía", () => {
  const valid = validateZonaPagadoraInput({
    id_zp: "15",
    ur: " ur123 ",
    descripcion: " zona norte ",
    subunidad: " a1 ",
    programa: " p2 ",
    estatus: "1",
  });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.data, {
    id_zp: 15,
    ur: "UR123",
    descripcion: "ZONA NORTE",
    subunidad: "A1",
    programa: "P2",
    estatus: true,
  });
  assert.equal(
    validateZonaPagadoraInput({
      id_zp: 15,
      ur: "",
      descripcion: "ZONA",
      subunidad: "A",
      programa: "01",
      estatus: "0",
    }).data?.ur,
    null,
  );
  const invalid = validateZonaPagadoraInput({
    id_zp: 0,
    ur: "U".repeat(8),
    descripcion: "",
    subunidad: "XYZ",
    programa: "",
    estatus: "2",
  });
  for (const field of ["id_zp", "ur", "descripcion", "subunidad", "programa", "estatus"]) {
    assert.ok(invalid.errors[field]);
  }
});

test("valida reglas de horas de plazas docentes con precisión de centésimas", () => {
  const valid = validatePlazaDocenteInput({
    cve_cateogria: " prof ",
    nombre: " docente de asignatura ",
    hrs_base: "40",
    hrs_min_frente_grupo_base: "10.10",
    hrs_max_frente_grupo_base: "20.25",
    hrs_min_descarga: "19.75",
    hrs_max_descarga: "29.90",
  });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.data, {
    cve_cateogria: "PROF",
    nombre: "DOCENTE DE ASIGNATURA",
    hrs_base: "40.00",
    hrs_min_frente_grupo_base: "10.10",
    hrs_max_frente_grupo_base: "20.25",
    hrs_min_descarga: "19.75",
    hrs_max_descarga: "29.90",
  });

  const invalid = validatePlazaDocenteInput({
    cve_cateogria: "",
    nombre: "",
    hrs_base: "41",
    hrs_min_frente_grupo_base: "43",
    hrs_max_frente_grupo_base: "42",
    hrs_min_descarga: "25",
    hrs_max_descarga: "15",
  });
  for (const field of [
    "cve_cateogria",
    "nombre",
    "hrs_base",
    "hrs_min_frente_grupo_base",
    "hrs_max_frente_grupo_base",
    "hrs_min_descarga",
    "hrs_max_descarga",
  ]) {
    assert.ok(invalid.errors[field], `expected validation error for ${field}`);
  }

  const rounded = validatePlazaDocenteInput({
    cve_cateogria: "A",
    nombre: "B",
    hrs_base: "1.005",
    hrs_min_frente_grupo_base: "0.505",
    hrs_max_frente_grupo_base: "0.505",
    hrs_min_descarga: "0.50",
    hrs_max_descarga: "0.50",
  });
  assert.equal(rounded.data?.hrs_base, "1.01");
  assert.equal(rounded.data?.hrs_min_frente_grupo_base, "0.51");
});

test("previsualiza CSV de estructura sin BD, detecta vacantes y horarios incompletos", () => {
  const header = Array.from({ length: 35 }, (_, index) => `Columna ${index + 1}`);
  const assigned = Array.from({ length: 35 }, () => "");
  assigned[0] = "1";
  assigned[4] = "2IM1";
  assigned[7] = "Matemáticas; avanzadas\nI";
  assigned[9] = "N/A";
  assigned[18] = "08:00";
  assigned[19] = "09:00";
  const vacant = Array.from({ length: 35 }, () => "");
  vacant[0] = "2";
  vacant[4] = "2IM1";
  vacant[7] = "Programación";
  vacant[21] = "10:00";

  const csv = [
    header.join(";"),
    assigned.map((value) => `"${value.replaceAll('"', '""')}"`).join(";"),
    vacant.map((value) => `"${value.replaceAll('"', '""')}"`).join(";"),
  ].join("\r\n");
  const result = parseStructureCsvPreview(`\uFEFF${csv}`);

  assert.equal(result.delimiter, ";");
  assert.equal(result.total_records, 2);
  assert.equal(result.no_offer, 1);
  assert.equal(result.vacant, 1);
  assert.equal(result.records_with_schedule, 1);
  assert.equal(result.records_without_schedule, 1);
  assert.equal(result.schedule_blocks, 1);
  assert.equal(result.teacher_load_count, 0);
  assert.deepEqual(result.teacher_loads, []);
  assert.deepEqual(result.headers, header);
  assert.deepEqual(result.errors, ["Fila 4: horario incompleto en el día 2."]);
  assert.equal(result.rows[0].values[7], "Matemáticas; avanzadas\nI");
});

test("calcula resumen por docente con bloques válidos y combina nombres normalizados", () => {
  const header = Array.from({ length: 35 }, (_, index) => `C${index + 1}`);
  const makeRow = (teacher: string, group: string, start: string, end: string) => {
    const row = Array.from({ length: 35 }, () => "");
    row[0] = "1";
    row[4] = group;
    row[7] = "Materia";
    row[9] = teacher;
    row[18] = start;
    row[19] = end;
    return row.join(",");
  };
  const csv = [
    header.join(","),
    makeRow("Docente Á", "Grupo 1", "08:00", "09:30"),
    makeRow("docente a", "Grupo 2", "10:00", "11:00"),
    makeRow("DOCENTE A", "Grupo 1", "25:00", "26:00"),
    makeRow("N/A", "Grupo 3", "12:00", "13:00"),
  ].join("\n");
  const result = parseStructureCsvPreview(csv);

  assert.equal(result.teacher_load_count, 1);
  assert.deepEqual(result.teacher_loads, [{
    teacher: "Docente Á",
    records: 3,
    groups: 2,
    schedule_blocks: 2,
    total_minutes: 150,
  }]);
  assert.deepEqual(result.errors, ["Fila 4: hora inválida en el día 1."]);

  const report = buildTeacherScheduleLoadCsv(result.teacher_loads);
  assert.match(report, /"Docente Á","3","2","2","2\.50"/);
});

test("muestra columnas adicionales encontradas en filas de datos", () => {
  const header = Array.from({ length: 35 }, (_, index) => `Columna ${index + 1}`);
  const row = Array.from({ length: 36 }, () => "");
  row[0] = "1";
  row[7] = "Materia";
  row[35] = "Dato extra";
  const result = parseStructureCsvPreview(`${header.join(",")}\n${row.join(",")}`);

  assert.equal(result.headers.length, 36);
  assert.equal(result.headers[35], "");
  assert.equal(result.rows[0].values[35], "Dato extra");
  assert.ok(result.errors.some((error) => error.includes("Fila 2")));
});

test("rechaza CSV vacío, encabezados cortos y comillas sin cerrar", () => {
  assert.throws(() => parseStructureCsvPreview(" \n"), /vacío/);
  assert.throws(() => parseStructureCsvPreview("a,b,c"), /35 columnas/);

  const header = Array.from({ length: 35 }, (_, index) => `C${index}`).join(",");
  assert.throws(
    () => parseStructureCsvPreview(`${header}\n"fila sin cerrar`),
    /comilla sin cerrar/,
  );
});

test("detecta traslapes de docente, grupo y aula, pero permite horarios contiguos", () => {
  const header = Array.from({ length: 35 }, (_, index) => `C${index + 1}`);
  const makeRow = ({
    group,
    teacher,
    room,
    start,
    end,
  }: {
    group: string;
    teacher: string;
    room: string;
    start: string;
    end: string;
  }) => {
    const row = Array.from({ length: 35 }, () => "");
    row[0] = "1";
    row[4] = group;
    row[7] = "Materia";
    row[9] = teacher;
    row[17] = room;
    row[18] = start;
    row[19] = end;
    return row.map((value) => `"${value}"`).join(",");
  };
  const csv = [
    header.join(","),
    makeRow({ group: "2IM1", teacher: "Docente A", room: "A-1", start: "08:00", end: "10:00" }),
    makeRow({ group: "2IM2", teacher: "docente a", room: "a-1", start: "09:00 AM", end: "11:00 AM" }),
    makeRow({ group: "2im1", teacher: "Docente B", room: "A-2", start: "09:30", end: "10:30" }),
    makeRow({ group: "2IM3", teacher: "Docente C", room: "A-3", start: "10:00", end: "12:00" }),
  ].join("\n");
  const result = parseStructureCsvPreview(csv);

  assert.equal(result.total_conflicts, 3);
  assert.deepEqual(
    result.conflicts.map((conflict) => conflict.resource_type).sort(),
    ["aula", "docente", "grupo"],
  );
  assert.ok(result.conflicts.every((conflict) => conflict.first_line !== conflict.second_line));
  assert.deepEqual(result.errors, []);
});

test("reporta formato de hora inválido e salida anterior a entrada", () => {
  const header = Array.from({ length: 35 }, (_, index) => `C${index + 1}`).join(",");
  const row = Array.from({ length: 35 }, () => "");
  row[0] = "1";
  row[7] = "Materia";
  row[18] = "25:00";
  row[19] = "08:00";
  row[21] = "11:00";
  row[22] = "10:00";
  const result = parseStructureCsvPreview(`${header}\n${row.join(",")}`);

  assert.deepEqual(result.errors, [
    "Fila 2: hora inválida en el día 1.",
    "Fila 2: la hora de salida debe ser posterior a la entrada en el día 2.",
  ]);
  assert.equal(result.total_conflicts, 0);
  assert.equal(result.header_issues.length, 16);
});

test("valida horas numéricas usadas por el importador legado", () => {
  const header = Array.from({ length: 35 }, (_, index) => `C${index + 1}`).join(",");
  const validRow = Array.from({ length: 35 }, () => "");
  validRow[0] = "1";
  validRow[7] = "Materia";
  validRow[15] = "4.5";
  validRow[32] = "3";
  validRow[33] = "0.5";
  validRow[34] = "1e0";

  const invalidRow = [...validRow];
  invalidRow[0] = "2";
  invalidRow[15] = "cuatro";
  invalidRow[32] = "-1";
  const result = parseStructureCsvPreview(
    `${header}\n${validRow.join(",")}\n${invalidRow.join(",")}`,
  );

  assert.deepEqual(result.errors, [
    "Fila 3: horas de materia debe ser un valor numérico (columna 16).",
    "Fila 3: horas base no puede ser negativo (columna 33).",
  ]);
});

test("reconoce encabezados de plantilla y crea un reporte CSV seguro", () => {
  const header = [
    "Consecutivo",
    "Carrera",
    "Semestre",
    "Turno",
    "Grupo",
    "Clave materia",
    "Clave estructura",
    "Asignatura",
    "Academia",
    "Docente",
    "Num. empleado",
    "RFC",
    "Tipo docente",
    "Tipo aula",
    "Ocupabilidad",
    "Horas",
    ...Array.from({ length: 19 }, (_, index) => `Dato ${index + 17}`),
  ];
  assert.equal(header.length, 35);
  const preview = parseStructureCsvPreview(header.join(","));
  assert.deepEqual(preview.header_issues, []);

  const report = buildStructureCsvReport({
    ...preview,
    header_issues: [{ column: 1, expected: "CONSECUTIVO", actual: "=HYPERLINK(url)" }],
    errors: ["=HYPERLINK(url)"],
  });

  test("guarda y recupera una importación local validada de estructura", () => {
    const headers = [
      "Consecutivo", "Carrera", "Semestre", "Turno", "Grupo", "Clave", "ID ESTRUCTURA",
      "Asignatura", "Academia", "Docente", "NumEmp", "RFC", "Tipo docente", "Tipo de aula",
      "Ocupabilidad", "Horas", "HN", "Aula", "Lunes Entrada", "Lunes Salida", "Aula",
      "Martes Entrada", "Martes Salida", "Aula", "Miércoles Entrada", "Miércoles Salida",
      "Aula", "Jueves Entrada", "Jueves Salida", "Aula", "Viernes Entrada", "Viernes Salida",
      "Horas de base", "Horas interinas", "Cargas parciales", "Horas lunes calculadas",
      "Horas martes calculadas", "Horas miércoles calculadas", "Horas jueves calculadas",
      "Horas viernes calculadas", "Horas mixtas calculadas",
    ];
    const values = Array.from({ length: 41 }, () => "");
    values[0] = "1";
    values[4] = "2IM1";
    values[5] = "MAT01";
    values[7] = "=1+2";
    values[9] = "Docente de prueba";
    values[18] = "08:00";
    values[19] = "10:00";
    const preview = parseStructureCsvPreview(`${headers.join(",")}\n${values.join(",")}`);
    const snapshot = createLocalStructureImport(preview, "estructura.xlsx", "2026-11-27T12:00:00.000Z");
    const restored = parseLocalStructureImport(JSON.stringify(snapshot));

    assert.equal(restored.import.source_filename, "estructura.xlsx");
    assert.equal(restored.import.imported_at, "2026-11-27T12:00:00.000Z");
    assert.equal(restored.preview.total_records, 1);
    assert.equal(restored.preview.rows[0].values[7], "=1+2");
    assert.throws(() => parseLocalStructureImport("{"), /JSON inválido/);
  });

  test("no permite importar localmente una estructura con errores o sin registros", () => {
    const headers = Array.from({ length: 35 }, (_, index) => `Columna ${index + 1}`);
    const invalidPreview = parseStructureCsvPreview(headers.join(","));
    assert.throws(
      () => createLocalStructureImport(invalidPreview, "estructura.csv"),
      /No hay registros/,
    );
    const row = Array.from({ length: 35 }, () => "");
    row[0] = "1";
    row[7] = "Materia";
    const previewWithHeaderIssues = parseStructureCsvPreview(`${headers.join(",")}\n${row.join(",")}`);
    assert.throws(
      () => createLocalStructureImport(previewWithHeaderIssues, "estructura.csv"),
      /encabezados señalados/,
    );
  });
  assert.match(report, /"Encabezado","1"/);
  assert.match(report, /"'=HYPERLINK/);
  assert.match(report, /"Observación","","'=HYPERLINK/);
});
