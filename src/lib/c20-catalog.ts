import { xlsxWorkbookToCsvSheets } from "./xlsx-to-csv.ts";

type CsvRow = string[];

export type C20CatalogSheet = {
  name: string;
  headers: string[];
  rows: CsvRow[];
};

export type C20Catalog = {
  source_headers: Record<string, string[]>;
  teachers: Array<{
    name: string;
    employee_number: string;
    rfc: string;
    degree: string;
    hire_date: string | null;
    category: string;
    appointment_hours: number | null;
  }>;
  academy_presidents: Array<{
    academy: string;
    degree: string;
    name: string;
    employee_number: string;
  }>;
  department_heads: Array<{
    department: string;
    degree: string;
    name: string;
    position: string;
  }>;
  subjects_by_department: Array<{
    key: string;
    subject: string;
    department: string;
  }>;
};

const REQUIRED_HEADERS = {
  "Datos Docentes": [
    "DOCENTE",
    "N° EMPLEADO",
    "RFC",
    "GRADO",
    "FECHA INGRESO IPN",
    "CATEGORÍA",
    "HORAS NOMBRAMIENTO",
  ],
  "Presidentes de Academia": ["ACADEMIA", "GRADO", "NOMBRE", "N° EMPLEADO"],
  "Jefes de Departamento": ["DEPARTAMENTO", "GRADO", "NOMBRE", "CARGO"],
  "Materias por Departamento": ["CLAVE", "ASIGNATURA", "DEPARTAMENTO"],
} as const;

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

function normalizeHeader(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleUpperCase("es-MX")
    .replace(/[^A-Z0-9]/g, "");
}

function parseCsv(csv: string): CsvRow[] {
  const rows: CsvRow[] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (character === '"') {
      if (quoted && csv[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && csv[index + 1] === "\n") index += 1;
      row.push(value);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error("El catálogo contiene una celda con comillas sin cerrar.");
  if (value !== "" || row.length) {
    row.push(value);
    if (row.some((cell) => cell.trim())) rows.push(row);
  }
  return rows;
}

function requireColumnIndexes(sheet: C20CatalogSheet) {
  const normalizedHeaders = sheet.headers.map(normalizeHeader);
  const indexes = new Map<string, number>();
  for (const header of REQUIRED_HEADERS[sheet.name as keyof typeof REQUIRED_HEADERS]) {
    const normalized = normalizeHeader(header);
    const index = normalizedHeaders.indexOf(normalized);
    if (index < 0) {
      throw new Error(`La hoja "${sheet.name}" no contiene la columna requerida "${header}".`);
    }
    if (normalizedHeaders.lastIndexOf(normalized) !== index) {
      throw new Error(`La hoja "${sheet.name}" contiene la columna "${header}" duplicada.`);
    }
    indexes.set(normalized, index);
  }
  return indexes;
}

function cell(row: CsvRow, columns: Map<string, number>, header: string, line: number, sheet: string) {
  const value = row[columns.get(normalizeHeader(header)) ?? -1]?.trim() ?? "";
  if (!value) throw new Error(`La hoja "${sheet}" contiene un valor vacío en "${header}", fila ${line}.`);
  return value;
}

function optionalCell(row: CsvRow, columns: Map<string, number>, header: string) {
  return row[columns.get(normalizeHeader(header)) ?? -1]?.trim() ?? "";
}

function excelDate(value: string, line: number) {
  if (!value) return null;
  const serial = Number(value);
  if (!Number.isFinite(serial) || serial < 1 || serial > 100_000) {
    throw new Error(`La fecha de ingreso de la fila ${line} no es válida.`);
  }
  const date = new Date(EXCEL_EPOCH + Math.round(serial) * 86_400_000);
  return date.toISOString().slice(0, 10);
}

function parseCatalogSheets(sheets: C20CatalogSheet[]): C20Catalog {
  const requiredNames = Object.keys(REQUIRED_HEADERS);
  const byName = new Map(sheets.map((sheet) => [sheet.name.trim(), sheet]));
  for (const name of requiredNames) {
    if (!byName.has(name)) throw new Error(`Falta la hoja requerida "${name}" en el catálogo compartido.`);
  }
  if (sheets.length !== requiredNames.length) {
    throw new Error("El catálogo compartido debe contener únicamente sus cuatro hojas oficiales.");
  }

  const rowsFor = (name: keyof typeof REQUIRED_HEADERS) => {
    const sheet = byName.get(name)!;
    if (sheet.rows.length === 0) throw new Error(`La hoja "${name}" no contiene registros.`);
    const columns = requireColumnIndexes(sheet);
    return sheet.rows.map((row, index) => ({ row, columns, line: index + 2, sheet: name }));
  };

  const teachers = rowsFor("Datos Docentes").map(({ row, columns, line, sheet }) => {
    const employee_number = cell(row, columns, "N° EMPLEADO", line, sheet);
    const rawHours = optionalCell(row, columns, "HORAS NOMBRAMIENTO");
    const appointment_hours = rawHours ? Number(rawHours) : null;
    if (employee_number.length > 30 || /[\u0000-\u001f]/.test(employee_number)) {
      throw new Error(`El número de empleado de la fila ${line} no es válido.`);
    }
    if (appointment_hours !== null && (!Number.isFinite(appointment_hours) || appointment_hours < 0 || appointment_hours > 100)) {
      throw new Error(`Las horas de nombramiento de la fila ${line} no son válidas.`);
    }
    return {
      name: cell(row, columns, "DOCENTE", line, sheet),
      employee_number,
      rfc: optionalCell(row, columns, "RFC").toLocaleUpperCase("es-MX"),
      degree: optionalCell(row, columns, "GRADO"),
      hire_date: excelDate(optionalCell(row, columns, "FECHA INGRESO IPN"), line),
      category: optionalCell(row, columns, "CATEGORÍA"),
      appointment_hours,
    };
  });
  if (new Set(teachers.map(({ employee_number }) => employee_number)).size !== teachers.length) {
    throw new Error("La hoja de docentes contiene números de empleado duplicados.");
  }

  const academy_presidents = rowsFor("Presidentes de Academia").map(({ row, columns, line, sheet }) => ({
    academy: cell(row, columns, "ACADEMIA", line, sheet),
    degree: optionalCell(row, columns, "GRADO"),
    name: optionalCell(row, columns, "NOMBRE"),
    employee_number: optionalCell(row, columns, "N° EMPLEADO"),
  }));
  const department_heads = rowsFor("Jefes de Departamento").map(({ row, columns, line, sheet }) => ({
    department: cell(row, columns, "DEPARTAMENTO", line, sheet),
    degree: optionalCell(row, columns, "GRADO"),
    name: cell(row, columns, "NOMBRE", line, sheet),
    position: cell(row, columns, "CARGO", line, sheet),
  }));
  const subjects_by_department = rowsFor("Materias por Departamento").map(({ row, columns, line, sheet }) => ({
    key: cell(row, columns, "CLAVE", line, sheet),
    subject: cell(row, columns, "ASIGNATURA", line, sheet),
    department: cell(row, columns, "DEPARTAMENTO", line, sheet),
  }));
  if (new Set(subjects_by_department.map(({ key }) => key.toLocaleUpperCase("es-MX"))).size !== subjects_by_department.length) {
    throw new Error("La hoja de materias contiene claves duplicadas.");
  }
  return {
    source_headers: Object.fromEntries(
      requiredNames.map((name) => [name, byName.get(name)!.headers]),
    ),
    teachers,
    academy_presidents,
    department_heads,
    subjects_by_department,
  };
}

export async function parseC20CatalogWorkbook(buffer: ArrayBuffer): Promise<C20Catalog> {
  const sheets = await xlsxWorkbookToCsvSheets(buffer);
  const catalogSheets = sheets.map(({ name, csv }) => {
    const [headers = [], ...rows] = parseCsv(csv);
    return { name, headers, rows };
  });
  return parseCatalogSheets(catalogSheets);
}

export const parseC20CatalogSheets = parseCatalogSheets;
