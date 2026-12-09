export type StructureCsvRow = {
  line: number;
  values: string[];
};

export type HeaderIssue = {
  column: number;
  expected: string;
  actual: string;
};

export type ScheduleConflict = {
  resource_type: "docente" | "grupo" | "aula";
  resource: string;
  day: number;
  first_line: number;
  first_start: string;
  first_end: string;
  second_line: number;
  second_start: string;
  second_end: string;
};

export type TeacherScheduleLoad = {
  teacher: string;
  records: number;
  groups: number;
  schedule_blocks: number;
  total_minutes: number;
};

export type StructureCsvPreview = {
  delimiter: "," | ";" | "\t";
  expected_columns: number;
  source_headers: string[];
  headers: string[];
  total_records: number;
  no_offer: number;
  vacant: number;
  records_with_schedule: number;
  records_without_schedule: number;
  schedule_blocks: number;
  header_issues: HeaderIssue[];
  errors: string[];
  teacher_load_count: number;
  teacher_loads: TeacherScheduleLoad[];
  total_conflicts: number;
  conflicts: ScheduleConflict[];
  rows: StructureCsvRow[];
};

export function serializeStructureCsv(preview: StructureCsvPreview) {
  const rows = [
    preview.source_headers,
    ...preview.rows.map(({ values }) => values),
  ];
  return rows
    .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
}

const REQUIRED_COLUMNS = 35;
const OFFICIAL_TEMPLATE_COLUMNS = 41;
const MAX_RECORDS = 100_000;
const SCHEDULE_COLUMNS = [
  [18, 19],
  [21, 22],
  [24, 25],
  [27, 28],
  [30, 31],
] as const;
const HOURS_COLUMNS = [
  [15, "horas de materia"],
  [32, "horas base"],
  [33, "horas interinas"],
  [34, "horas parciales"],
] as const;
const EXPECTED_HEADER_ALIASES = [
  ["CONSECUTIVO", "CONSEC", "NUMERO"],
  ["CARRERA"],
  ["SEMESTRE"],
  ["TURNO"],
  ["GRUPO"],
  ["CLAVE", "CLAVEMATERIA", "MATERIA"],
  ["IDESTRUCTURA", "CLAVEESTRUCTURA", "ESTRUCTURA"],
  ["ASIGNATURA", "NOMBREMATERIA"],
  ["ACADEMIA"],
  ["DOCENTE", "PROFESOR"],
  ["NUMEMP", "NUMEROEMPLEADO", "EMPLEADO"],
  ["RFC"],
  ["TIPODOCENTE"],
  ["TIPODEAULA", "TIPOAULA"],
  ["OCUPABILIDAD"],
  ["HORAS"],
  ["HN"],
  ["AULA"],
  ["LUNESENTRADA"],
  ["LUNESSALIDA"],
  ["AULA"],
  ["MARTESENTRADA"],
  ["MARTESSALIDA"],
  ["AULA"],
  ["MIERCOLESENTRADA"],
  ["MIERCOLESSALIDA"],
  ["AULA"],
  ["JUEVESENTRADA"],
  ["JUEVESSALIDA"],
  ["AULA"],
  ["VIERNESENTRADA"],
  ["VIERNESSALIDA"],
  ["HORASDEBASE", "HORASBASE"],
  ["HORASINTERINAS"],
  ["CARGASPARCIALES", "HORASPARCIALES"],
  ["HORASLUNESCALCULADAS"],
  ["HORASMARTESCALCULADAS"],
  ["HORASMIERCOLESCALCULADAS"],
  ["HORASJUEVESCALCULADAS"],
  ["HORASVIERNESCALCULADAS"],
  ["HORASMIXTASCALCULADAS"],
] as const;

function parseRecords(contents: string, delimiter: string) {
  const records: StructureCsvRow[] = [];
  let line = 1;
  let recordLine = 1;
  let cells: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < contents.length; index += 1) {
    const character = contents[index];
    if (character === '"') {
      if (quoted && contents[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === delimiter && !quoted) {
      cells.push(value);
      value = "";
    } else if (character === "\n") {
      if (quoted) {
        value += character;
      } else {
        cells.push(value);
        records.push({ line: recordLine, values: cells });
        if (records.length > MAX_RECORDS) {
          throw new Error(`El archivo excede el límite de ${MAX_RECORDS.toLocaleString("es")} registros.`);
        }
        cells = [];
        value = "";
        recordLine = line + 1;
      }
      line += 1;
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error("Hay una comilla sin cerrar en el archivo.");
  if (value !== "" || cells.length > 0) {
    cells.push(value);
    records.push({ line: recordLine, values: cells });
    if (records.length > MAX_RECORDS) {
      throw new Error(`El archivo excede el límite de ${MAX_RECORDS.toLocaleString("es")} registros.`);
    }
  }
  return records;
}

function detectDelimiter(contents: string): "," | ";" | "\t" {
  const candidates = [",", ";", "\t"] as const;
  return candidates
    .map((delimiter) => ({
      delimiter,
      columns: parseRecords(contents, delimiter).find(
        (record) => record.values.some((cell) => cell.trim()),
      )?.values.length ?? 0,
    }))
    .sort((left, right) => right.columns - left.columns)[0].delimiter;
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
}

function normalizeHeader(value: string) {
  return normalizeText(value).replace(/[^A-Z0-9]/g, "");
}

function parseClock(value: string) {
  const text = value.trim().toUpperCase();
  const match = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?(?:\s*(AM|PM))?$/.exec(text);
  if (match) {
    let hours = Number(match[1]);
    if (hours > 23) return null;
    if (match[4]) {
      if (hours < 1 || hours > 12) return null;
      hours = (hours % 12) + (match[4] === "PM" ? 12 : 0);
    }
    return { minutes: hours * 60 + Number(match[2]), text: `${String(hours).padStart(2, "0")}:${match[2]}` };
  }
  if (/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(text)) {
    const minutes = Math.round(Number(text) * 24 * 60) % (24 * 60);
    return {
      minutes,
      text: `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`,
    };
  }
  return null;
}

export function parseStructureCsvPreview(contents: string): StructureCsvPreview {
  const normalized = contents.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!normalized.trim()) throw new Error("El archivo está vacío.");
  const delimiter = detectDelimiter(normalized);
  const records = parseRecords(normalized, delimiter);
  const headerIndex = records.findIndex((record) =>
    record.values.some((cell) => cell.trim()),
  );
  if (headerIndex < 0) throw new Error("El archivo está vacío.");
  const header = records[headerIndex].values;
  if (header.length < REQUIRED_COLUMNS) {
    throw new Error(
      `El archivo debe tener al menos ${REQUIRED_COLUMNS} columnas; se detectaron ${header.length}.`,
    );
  }
  const recognizedCoreHeader = EXPECTED_HEADER_ALIASES.slice(0, REQUIRED_COLUMNS)
    .every((aliases, index) => {
      const normalized = normalizeHeader(header[index] ?? "");
      return aliases.some((alias) => normalized.includes(alias));
    });
  const usesOfficialTemplate = header.length >= OFFICIAL_TEMPLATE_COLUMNS && recognizedCoreHeader;
  const expectedColumns = usesOfficialTemplate ? OFFICIAL_TEMPLATE_COLUMNS : REQUIRED_COLUMNS;
  const headerAliases = usesOfficialTemplate
    ? EXPECTED_HEADER_ALIASES
    : EXPECTED_HEADER_ALIASES.slice(0, 16);

  const result: StructureCsvPreview = {
    delimiter,
    expected_columns: expectedColumns,
    source_headers: header.map((cell) => cell.trim()),
    headers: Array.from(
      {
        length: records.reduce(
          (max, record) => Math.max(max, record.values.length),
          header.length,
        ),
      },
      (_, index) => header[index]?.trim() ?? "",
    ),
    total_records: 0,
    no_offer: 0,
    vacant: 0,
    records_with_schedule: 0,
    records_without_schedule: 0,
    schedule_blocks: 0,
    header_issues: headerAliases.flatMap((aliases, index) => {
      const actual = header[index] ?? "";
      const normalized = normalizeHeader(actual);
      return aliases.some((alias) => normalized.includes(alias))
        ? []
        : [{
            column: index + 1,
            expected: aliases[0],
            actual: actual.trim() || "(vacía)",
          }];
    }),
    errors: [],
    teacher_load_count: 0,
    teacher_loads: [],
    total_conflicts: 0,
    conflicts: [],
    rows: [],
  };
  const scheduleEntries: {
    resource_type: ScheduleConflict["resource_type"];
    resource: string;
    normalized_resource: string;
    day: number;
    line: number;
    start_minutes: number;
    end_minutes: number;
    start: string;
    end: string;
  }[] = [];
  const teacherLoads = new Map<string, {
    teacher: string;
    records: number;
    groups: Set<string>;
    schedule_blocks: number;
    total_minutes: number;
  }>();
  for (const record of records.slice(headerIndex + 1)) {
    const { line, values } = record;
    if (values.every((value) => !value.trim())) continue;

    const consecutivo = values[0]?.trim() ?? "";
    const grupo = values[4]?.trim() ?? "";
    const claveMateria = values[5]?.trim() ?? "";
    const asignatura = values[7]?.trim() ?? "";
    if (!consecutivo && !asignatura && !grupo && !claveMateria) continue;

    result.total_records += 1;
    if (values.length < expectedColumns) {
      result.errors.push(
        `Fila ${line}: faltan columnas (se esperaban ${expectedColumns} y hay ${values.length}).`,
      );
    } else if (values.length > expectedColumns) {
      result.errors.push(
        `Fila ${line}: hay columnas adicionales (se esperaban ${expectedColumns} y hay ${values.length}).`,
      );
    }
    for (const [column, label] of HOURS_COLUMNS) {
      const value = values[column]?.trim() ?? "";
      if (!value) continue;
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) {
        result.errors.push(
          `Fila ${line}: ${label} debe ser un valor numérico (columna ${column + 1}).`,
        );
      } else if (Number(value) < 0) {
        result.errors.push(
          `Fila ${line}: ${label} no puede ser negativo (columna ${column + 1}).`,
        );
      }
    }

    const teacher = normalizeText(values[9] ?? "");
    if (["N_A", "NA", "N/A"].includes(teacher)) result.no_offer += 1;
    else if (!teacher) result.vacant += 1;
    const assignedTeacher = values[9]?.trim() ?? "";
    const normalizedTeacher = normalizeText(assignedTeacher);
    const teacherLoad = assignedTeacher && !["N_A", "NA", "N/A"].includes(normalizedTeacher)
      ? teacherLoads.get(normalizedTeacher) ?? {
          teacher: assignedTeacher,
          records: 0,
          groups: new Set<string>(),
          schedule_blocks: 0,
          total_minutes: 0,
        }
      : undefined;
    if (teacherLoad) {
      teacherLoad.records += 1;
      if (grupo) teacherLoad.groups.add(normalizeText(grupo));
      teacherLoads.set(normalizedTeacher, teacherLoad);
    }

    let blocks = 0;
    for (const [entryColumn, exitColumn] of SCHEDULE_COLUMNS) {
      const entry = values[entryColumn]?.trim() ?? "";
      const exit = values[exitColumn]?.trim() ?? "";
      if (entry && exit) {
        blocks += 1;
        const start = parseClock(entry);
        const end = parseClock(exit);
        const day = ((entryColumn - 18) / 3) + 1;
        if (!start || !end) {
          result.errors.push(`Fila ${line}: hora inválida en el día ${day}.`);
        } else if (start.minutes >= end.minutes) {
          result.errors.push(`Fila ${line}: la hora de salida debe ser posterior a la entrada en el día ${day}.`);
        } else {
          if (teacherLoad) {
            teacherLoad.schedule_blocks += 1;
            teacherLoad.total_minutes += end.minutes - start.minutes;
          }
          const resources: {
            resource_type: ScheduleConflict["resource_type"];
            resource: string;
          }[] = [];
          const group = values[4]?.trim() ?? "";
          const teacher = values[9]?.trim() ?? "";
          const room = values[entryColumn - 1]?.trim() ?? "";
          if (group) resources.push({ resource_type: "grupo", resource: group });
          if (teacher && !["N_A", "NA", "N/A"].includes(normalizeText(teacher))) {
            resources.push({ resource_type: "docente", resource: teacher });
          }
          if (room) resources.push({ resource_type: "aula", resource: room });
          for (const resource of resources) {
            scheduleEntries.push({
              ...resource,
              normalized_resource: normalizeText(resource.resource),
              day,
              line,
              start_minutes: start.minutes,
              end_minutes: end.minutes,
              start: start.text,
              end: end.text,
            });
          }
        }
      } else if (entry || exit) {
        const day = ((entryColumn - 18) / 3) + 1;
        result.errors.push(
          `Fila ${line}: horario incompleto en el día ${day}.`,
        );
      }
    }
    result.schedule_blocks += blocks;
    if (blocks > 0) result.records_with_schedule += 1;
    else result.records_without_schedule += 1;
    result.rows.push({ line, values });
  }

  const sortedTeacherLoads = [...teacherLoads.values()]
    .map((load) => ({
      teacher: load.teacher,
      records: load.records,
      groups: load.groups.size,
      schedule_blocks: load.schedule_blocks,
      total_minutes: load.total_minutes,
    }))
    .sort((left, right) =>
      right.total_minutes - left.total_minutes ||
      left.teacher.localeCompare(right.teacher),
    );
  result.teacher_load_count = sortedTeacherLoads.length;
  result.teacher_loads = sortedTeacherLoads.slice(0, 100);

  scheduleEntries.sort(
    (left, right) =>
      left.resource_type.localeCompare(right.resource_type) ||
      left.normalized_resource.localeCompare(right.normalized_resource) ||
      left.day - right.day ||
      left.start_minutes - right.start_minutes,
  );
  const entriesByResource = new Map<string, typeof scheduleEntries>();
  for (const entry of scheduleEntries) {
    const key = `${entry.resource_type}\0${entry.normalized_resource}\0${entry.day}`;
    const priorEntries = entriesByResource.get(key) ?? [];
    for (const prior of priorEntries) {
      if (prior.end_minutes <= entry.start_minutes) continue;
      result.total_conflicts += 1;
      if (result.conflicts.length < 200) {
        result.conflicts.push({
          resource_type: entry.resource_type,
          resource: entry.resource,
          day: entry.day,
          first_line: prior.line,
          first_start: prior.start,
          first_end: prior.end,
          second_line: entry.line,
          second_start: entry.start,
          second_end: entry.end,
        });
      }
    }
    priorEntries.push(entry);
    entriesByResource.set(key, priorEntries);
  }
  return result;
}
