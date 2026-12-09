import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { C20Catalog } from "./c20-catalog.ts";
import { readXlsxEntries, writeXlsxEntries, writeZipArchive } from "./xlsx-template-zip.ts";

type StoredStructureRecord = { line?: number; values: string[] };

type StoredStructure = {
  source_headers: string[];
  records: StoredStructureRecord[];
};

export type C20CatalogData = Pick<
  C20Catalog,
  "teachers" | "academy_presidents" | "department_heads" | "subjects_by_department"
>;

type C20Teacher = C20Catalog["teachers"][number] & {
  type: string;
  classes: C20Class[];
  total_hours: number;
  base_hours: number;
  interim_hours: number;
};

type C20Class = {
  key: string;
  subject: string;
  group: string;
  academy: string;
  room: string;
  hours: number;
  days: Record<string, string>;
  day_hours: Record<string, number>;
};

export type C20GenerationSummary = {
  files: number;
  excluded_invited: number;
  truncated_classes: number;
  missing_teacher_record: number;
  missing_degree: number;
  missing_hire_date: number;
  missing_category: number;
  missing_academy_president: number;
  missing_department_head: number;
  missing_subject_department: number;
};

const DAYS = [
  ["LUNES", "lunes", "I"],
  ["MARTES", "martes", "J"],
  ["MIERCOLES", "miercoles", "L"],
  ["JUEVES", "jueves", "M"],
  ["VIERNES", "viernes", "N"],
] as const;
const MAX_CLASSES = 18;
const FIRST_CLASS_ROW = 18;

function normalizeText(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleUpperCase("es-MX")
    .replace(/\s+/g, " ");
}

function normalizeKey(value: unknown) {
  return normalizeText(value).replace(/[^A-Z0-9]/g, "");
}

function normalizeEmployee(value: unknown) {
  return String(value ?? "").trim().replace(/\.0$/, "").toLocaleUpperCase("es-MX");
}

function safeSlug(value: string) {
  return normalizeText(value).replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "DOCENTE";
}

function parseNumber(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = Number(String(value ?? "").trim().replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseClock(value: unknown) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const numeric = Number(text);
  if (Number.isFinite(numeric) && numeric >= 0 && numeric < 1) {
    const minutes = Math.round(numeric * 24 * 60) % (24 * 60);
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  }
  const match = /(?:^|\D)(\d{1,2}):([0-5]\d)(?::[0-5]\d)?\s*(AM|PM)?/i.exec(text);
  if (!match) return "";
  let hours = Number(match[1]);
  const suffix = match[3]?.toUpperCase();
  if (suffix === "PM" && hours < 12) hours += 12;
  if (suffix === "AM" && hours === 12) hours = 0;
  if (hours > 23) return "";
  return `${String(hours).padStart(2, "0")}:${match[2]}`;
}

function scheduleDuration(schedule: string) {
  const [start, end] = schedule.split("-");
  const [startHours, startMinutes] = (start ?? "").split(":").map(Number);
  const [endHours, endMinutes] = (end ?? "").split(":").map(Number);
  const minutes = (endHours * 60 + endMinutes) - (startHours * 60 + startMinutes);
  return minutes > 0 ? minutes / 60 : 0;
}

function buildColumns(headers: string[]) {
  const columns = new Map<string, number[]>();
  headers.forEach((header, index) => {
    const key = normalizeKey(header);
    columns.set(key, [...(columns.get(key) ?? []), index]);
  });
  return columns;
}

function validateStructureHeaders(headers: string[]) {
  const available = new Set(headers.map(normalizeKey));
  const required = [
    ["DOCENTE", "PROFESOR"],
    ["CLAVE", "CLAVE MATERIA", "MATERIA"],
    ["ASIGNATURA", "NOMBRE MATERIA"],
    ["GRUPO"],
    ["HORAS"],
    ["ACADEMIA"],
    ["AULA"],
    ...DAYS.flatMap(([day]) => [[`${day} ENTRADA`], [`${day} SALIDA`]]),
  ];
  if (required.some((aliases) => !aliases.some((alias) => available.has(normalizeKey(alias))))) {
    throw new Error("La versión de estructura no contiene los encabezados necesarios para generar C20.");
  }
}

function readValue(row: string[], columns: Map<string, number[]>, aliases: string[]) {
  for (const alias of aliases) {
    const index = columns.get(normalizeKey(alias))?.[0];
    if (index !== undefined) {
      const value = row[index];
      if (value !== undefined && String(value).trim()) return String(value).trim();
    }
  }
  return "";
}

function readFirstNonEmpty(row: string[], columns: Map<string, number[]>, header: string) {
  for (const index of columns.get(normalizeKey(header)) ?? []) {
    const value = row[index];
    if (value !== undefined && String(value).trim()) return String(value).trim();
  }
  return "";
}

function mostFrequent(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? "";
}

function stripAcademyPrefix(value: string) {
  return normalizeText(value).replace(/^\d+\s+/, "");
}

const DEGREE_PREFIXES: Record<string, string> = {
  DR: "DR.",
  DRA: "DRA.",
  MTRO: "MTRO.",
  MTRA: "MTRA.",
  LIC: "LIC.",
  ING: "ING.",
};

function nameWithDegree(degree: string, name: string) {
  const cleanName = name.trim();
  const degreeKey = normalizeKey(degree);
  const prefix = DEGREE_PREFIXES[degreeKey] ?? (degree.trim() ? `${degree.trim().replace(/\.*$/, "")}.` : "");
  if (!prefix || normalizeKey(cleanName).startsWith(normalizeKey(prefix))) return cleanName;
  return `${prefix} ${cleanName}`.trim();
}

function makeClass(
  row: string[],
  columns: Map<string, number[]>,
): C20Class | null {
  const teacherName = readValue(row, columns, ["DOCENTE", "PROFESOR"]);
  const subject = readValue(row, columns, ["ASIGNATURA", "NOMBRE MATERIA"]);
  if (!teacherName || normalizeKey(teacherName) === "NA" ||
    normalizeText(subject) === "SIN CARGA EN ESTRUCTURA FUENTE") return null;

  const hours = Math.max(0, parseNumber(readValue(row, columns, ["HORAS"])));
  const classHours = Math.max(0, hours);
  const days: Record<string, string> = {};
  const day_hours: Record<string, number> = {};
  for (const [sourceDay, key] of DAYS) {
    const start = parseClock(readValue(row, columns, [`${sourceDay} ENTRADA`]));
    const end = parseClock(readValue(row, columns, [`${sourceDay} SALIDA`]));
    const schedule = start && end ? `${start}-${end}` : "";
    days[key] = schedule;
    day_hours[key] = scheduleDuration(schedule);
  }

  return {
    key: readValue(row, columns, ["CLAVE", "CLAVE MATERIA", "MATERIA"]),
    subject,
    group: readValue(row, columns, ["GRUPO"]),
    academy: readValue(row, columns, ["ACADEMIA"]),
    room: readFirstNonEmpty(row, columns, "AULA"),
    hours: classHours,
    days,
    day_hours,
  };
}

function buildTeachers(structure: StoredStructure, catalog: C20CatalogData) {
  const columns = buildColumns(structure.source_headers);
  const byEmployee = new Map<string, C20Teacher>();
  const byName = new Map<string, C20Teacher>();

  for (const record of structure.records) {
    const row = record.values.map((value) => String(value ?? ""));
    const teacherName = readValue(row, columns, ["DOCENTE", "PROFESOR"]);
    if (!teacherName || normalizeKey(teacherName) === "NA") continue;
    const employeeNumber = normalizeEmployee(readValue(row, columns, [
      "N° EMPLEADO", "NUM EMP", "NUMERO EMPLEADO", "EMPLEADO",
    ]));
    const nameKey = normalizeText(teacherName);
    const existing = (employeeNumber ? byEmployee.get(employeeNumber) : undefined) ?? byName.get(nameKey);
    const teacher = existing ?? {
      name: teacherName,
      employee_number: employeeNumber,
      rfc: readValue(row, columns, ["RFC"]),
      degree: "",
      hire_date: null,
      category: "",
      appointment_hours: null,
      type: "",
      classes: [],
      total_hours: 0,
      base_hours: 0,
      interim_hours: 0,
    };
    const classRow = makeClass(row, columns);
    if (classRow) {
      const interimHours = Math.min(Math.max(0, parseNumber(readValue(row, columns, ["H.N.", "HN"]))), classRow.hours);
      teacher.classes.push(classRow);
      teacher.total_hours += classRow.hours;
      teacher.interim_hours += interimHours;
      teacher.base_hours += classRow.hours - interimHours;
    }
    if (!teacher.type) teacher.type = readValue(row, columns, ["TIPO DOCENTE", "TIPO"]);
    if (!teacher.rfc) teacher.rfc = readValue(row, columns, ["RFC"]);
    if (employeeNumber && !teacher.employee_number) teacher.employee_number = employeeNumber;
    if (employeeNumber) byEmployee.set(employeeNumber, teacher);
    byName.set(nameKey, teacher);
  }

  const catalogByEmployee = new Map(catalog.teachers.map((teacher) => [
    normalizeEmployee(teacher.employee_number),
    teacher,
  ]));
  const catalogByName = new Map(catalog.teachers.map((teacher) => [normalizeText(teacher.name), teacher]));
  const merged: C20Teacher[] = [];

  for (const teacher of new Set([...byEmployee.values(), ...byName.values()])) {
    const complement = (teacher.employee_number ? catalogByEmployee.get(teacher.employee_number) : undefined) ??
      catalogByName.get(normalizeText(teacher.name));
    merged.push({
      ...teacher,
      name: teacher.name || complement?.name || "",
      employee_number: teacher.employee_number || complement?.employee_number || "",
      rfc: teacher.rfc || complement?.rfc || "",
      degree: complement?.degree ?? "",
      hire_date: complement?.hire_date ?? null,
      category: complement?.category ?? "",
      appointment_hours: complement?.appointment_hours ?? null,
    });
  }

  const presentEmployees = new Set(merged.map((teacher) => normalizeEmployee(teacher.employee_number)).filter(Boolean));
  const presentNames = new Set(merged.map((teacher) => normalizeText(teacher.name)));
  for (const complement of catalog.teachers) {
    if (presentEmployees.has(normalizeEmployee(complement.employee_number)) ||
      presentNames.has(normalizeText(complement.name))) continue;
    merged.push({
      ...complement,
      type: "",
      classes: [],
      total_hours: 0,
      base_hours: 0,
      interim_hours: 0,
    });
  }

  return merged;
}

function formatTeacherWorkbook(
  teacher: C20Teacher,
  cycleName: string,
  catalog: C20CatalogData,
) {
  const cappedClasses = teacher.classes.slice(0, MAX_CLASSES);
  const subjectDepartments = new Map(catalog.subjects_by_department.map(({ key, department }) => [
    normalizeKey(key),
    department,
  ]));
  const academyKeys = teacher.classes.map(({ academy }) => stripAcademyPrefix(academy));
  const mainAcademy = mostFrequent(academyKeys);
  const mainDepartment = mostFrequent(teacher.classes
    .map(({ key }) => subjectDepartments.get(normalizeKey(key)) ?? "")
    .filter(Boolean));
  const president = catalog.academy_presidents.find(
    ({ academy }) => normalizeText(stripAcademyPrefix(academy)) === normalizeText(mainAcademy),
  );
  const head = catalog.department_heads.find(
    ({ department }) => normalizeText(department) === normalizeText(mainDepartment),
  );

  const values = new Map<string, string | number | null>([
    ["N6", cycleName],
    ["C7", teacher.name],
    ["N7", teacher.rfc],
    ["Q7", teacher.employee_number],
    ["D8", teacher.degree],
    ["B9", mainAcademy],
    ["C12", teacher.hire_date
      ? (Date.parse(`${teacher.hire_date}T00:00:00.000Z`) / 86_400_000) + 25_569
      : null],
    ["E12", teacher.appointment_hours],
    ["G11", teacher.category],
  ]);

  const hasBase = teacher.base_hours > 0;
  const hasInterim = teacher.interim_hours > 0;
  values.set("B12", hasBase ? "X" : "");
  values.set("B13", !hasBase && hasInterim ? "X" : "");
  values.set("B14", !hasBase && !hasInterim ? "X" : "");

  for (let index = 0; index < MAX_CLASSES; index += 1) {
    const row = FIRST_CLASS_ROW + index;
    const item = cappedClasses[index];
    for (const column of ["A", "B", "F", "H", "I", "J", "L", "M", "N", "Q"]) {
      values.set(`${column}${row}`, null);
    }
    if (!item) continue;
    values.set(`A${row}`, item.key);
    values.set(`B${row}`, item.subject);
    values.set(`F${row}`, item.group);
    values.set(`H${row}`, item.room);
    for (const [, day, column] of DAYS) {
      values.set(`${column}${row}`, item.days[day] || "");
    }
    values.set(`Q${row}`, item.hours);
  }

  for (const [, day, column] of DAYS) {
    const total = cappedClasses.reduce((sum, item) => sum + item.day_hours[day], 0);
    values.set(`${column}36`, total || "");
  }
  values.set("Q36", teacher.total_hours);
  values.set("A51", nameWithDegree(teacher.degree, teacher.name));
  values.set("E51", nameWithDegree(president?.degree ?? "", president?.name ?? ""));
  values.set("I51", nameWithDegree(head?.degree ?? "", head?.name ?? ""));
  return {
    values,
    issues: {
      missingAcademyPresident: !president && Boolean(mainAcademy),
      missingDepartmentHead: !head && Boolean(mainDepartment),
    },
  };
}

function escapeXml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function columnNumber(reference: string) {
  const letters = /^([A-Z]+)/i.exec(reference)?.[1]?.toUpperCase() ?? "";
  let number = 0;
  for (const letter of letters) number = number * 26 + letter.charCodeAt(0) - 64;
  return number;
}

function cellXml(reference: string, value: string | number | null, oldCell = "") {
  const attributes = /^<c\b([^>]*)/.exec(oldCell)?.[1] ?? ` r="${reference}"`;
  const cleanAttributes = attributes
    .replace(/\s+r=(?:"[^"]*"|'[^']*')/, "")
    .replace(/\s+t=(?:"[^"]*"|'[^']*')/, "")
    .replace(/\/\s*$/, "");
  const prefix = `<c r="${reference}"${cleanAttributes}`;
  if (value === null || value === "") return `${prefix}/>`;
  if (typeof value === "number") return `${prefix}><v>${value}</v></c>`;
  return `${prefix} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function replaceCells(xml: string, values: Map<string, string | number | null>) {
  const rows = new Map<number, { attributes: string; cells: Map<string, string>; other: string }>();
  const rowPattern = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  for (const match of xml.matchAll(rowPattern)) {
    const rowNumber = Number(/\br="(\d+)"/.exec(match[1])?.[1]);
    if (!rowNumber) continue;
    const cells = new Map<string, string>();
    const cellPattern = /<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g;
    const other = match[2].replace(cellPattern, (cell) => {
      const reference = /\br="([A-Z]+\d+)"/i.exec(cell)?.[1]?.toUpperCase();
      if (reference) cells.set(reference, cell);
      return "";
    });
    rows.set(rowNumber, { attributes: match[1], cells, other });
  }

  for (const [reference, value] of values) {
    const rowNumber = Number(/\d+$/.exec(reference)?.[0]);
    const row = rows.get(rowNumber) ?? { attributes: ` r="${rowNumber}"`, cells: new Map(), other: "" };
    row.cells.set(reference, cellXml(reference, value, row.cells.get(reference)));
    rows.set(rowNumber, row);
  }

  const rowXml = [...rows.entries()].sort(([left], [right]) => left - right).map(([, row]) => {
    const cells = [...row.cells.entries()].sort(([left], [right]) => columnNumber(left) - columnNumber(right));
    const contents = cells.map(([, cell]) => cell).join("") + row.other;
    return `<row${row.attributes}>${contents}</row>`;
  }).join("");
  const sheetData = /<sheetData\b([^>]*)>[\s\S]*?<\/sheetData>/.exec(xml);
  if (!sheetData) throw new Error("La hoja C20 de la plantilla no contiene filas editables.");
  return xml.replace(sheetData[0], `<sheetData${sheetData[1]}>${rowXml}</sheetData>`);
}

function encodeZipFile(structure: ReturnType<typeof formatTeacherWorkbook>, templateEntries: ReturnType<typeof readXlsxEntries>) {
  const sheetEntry = templateEntries.get("xl/worksheets/sheet1.xml");
  if (!sheetEntry) throw new Error('La plantilla C20 no contiene la hoja "C20".');
  const sheetXml = new TextDecoder().decode(sheetEntry.bytes);
  const updatedSheet = new TextEncoder().encode(replaceCells(sheetXml, structure.values));
  return writeXlsxEntries(templateEntries, new Map([["xl/worksheets/sheet1.xml", updatedSheet]]));
}

export async function generateC20Archive(
  structure: StoredStructure,
  catalog: C20CatalogData,
  cycleName: string,
) {
  validateStructureHeaders(structure.source_headers);
  const templateBytes = await readFile(join(process.cwd(), "public", "c20", "Formato_C20.xlsx"));
  const templateEntries = readXlsxEntries(templateBytes);
  const teachers = buildTeachers(structure, catalog);
  const summary: C20GenerationSummary = {
    files: 0,
    excluded_invited: 0,
    truncated_classes: 0,
    missing_teacher_record: 0,
    missing_degree: 0,
    missing_hire_date: 0,
    missing_category: 0,
    missing_academy_president: 0,
    missing_department_head: 0,
    missing_subject_department: 0,
  };
  const files = new Map<string, Uint8Array>();
  const filenames = new Set<string>();

  for (const teacher of teachers) {
    if (normalizeText(teacher.type) === "INVITADO") {
      summary.excluded_invited += 1;
      continue;
    }
    summary.truncated_classes += Math.max(0, teacher.classes.length - MAX_CLASSES);
    const fields = formatTeacherWorkbook(teacher, cycleName, catalog);
    const generated = encodeZipFile(fields, templateEntries);
    if (!teacher.degree) summary.missing_degree += 1;
    if (!teacher.hire_date) summary.missing_hire_date += 1;
    if (!teacher.category) summary.missing_category += 1;
    if (!catalog.teachers.some(({ employee_number, name }) =>
      (teacher.employee_number && normalizeEmployee(employee_number) === normalizeEmployee(teacher.employee_number)) ||
      normalizeText(name) === normalizeText(teacher.name))) {
      summary.missing_teacher_record += 1;
    }
    if (fields.issues.missingAcademyPresident) summary.missing_academy_president += 1;
    if (fields.issues.missingDepartmentHead) summary.missing_department_head += 1;
    const teacherDepartments = teacher.classes.map(({ key }) =>
      catalog.subjects_by_department.some((subject) => normalizeKey(subject.key) === normalizeKey(key)));
    if (teacher.classes.length && teacherDepartments.some((exists) => !exists)) summary.missing_subject_department += 1;

    let filename = `C20_${safeSlug(cycleName)}_${safeSlug(teacher.name)}.xlsx`;
    let suffix = 2;
    while (filenames.has(filename)) {
      filename = `C20_${safeSlug(cycleName)}_${safeSlug(teacher.name)}_${suffix}.xlsx`;
      suffix += 1;
    }
    filenames.add(filename);
    files.set(filename, generated);
    summary.files += 1;
  }

  return { archive: Buffer.from(writeZipArchive(files)), summary };
}
