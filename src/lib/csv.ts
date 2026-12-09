export function encodeCsvCell(value: string) {
  const safeValue = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replaceAll('"', '""')}"`;
}

export function buildStructureCsvReport(preview: {
  header_issues: { column: number; expected: string; actual: string }[];
  errors: string[];
  conflicts: {
    resource_type: string;
    resource: string;
    day: number;
    first_line: number;
    first_start: string;
    first_end: string;
    second_line: number;
    second_start: string;
    second_end: string;
  }[];
  total_conflicts: number;
}) {
  const rows: string[][] = [["Tipo", "Fila", "Detalle"]];
  for (const issue of preview.header_issues) {
    rows.push([
      "Encabezado",
      String(issue.column),
      `Se esperaba ${issue.expected}; se encontró ${issue.actual}`,
    ]);
  }
  for (const error of preview.errors) rows.push(["Observación", "", error]);
  for (const conflict of preview.conflicts) {
    rows.push([
      `Traslape de ${conflict.resource_type}`,
      `${conflict.first_line}/${conflict.second_line}`,
      `${conflict.resource}, día ${conflict.day}: ${conflict.first_start}-${conflict.first_end} y ${conflict.second_start}-${conflict.second_end}`,
    ]);
  }
  if (preview.total_conflicts > preview.conflicts.length) {
    rows.push([
      "Traslapes omitidos",
      "",
      `${preview.total_conflicts - preview.conflicts.length} conflictos adicionales no incluidos en el detalle limitado.`,
    ]);
  }
  return rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
}

export function buildTeacherScheduleLoadCsv(loads: {
  teacher: string;
  records: number;
  groups: number;
  schedule_blocks: number;
  total_minutes: number;
}[]) {
  const rows = [
    ["Docente", "Registros asignados", "Grupos", "Bloques válidos", "Horas de horario"],
    ...loads.map((load) => [
      load.teacher,
      String(load.records),
      String(load.groups),
      String(load.schedule_blocks),
      (load.total_minutes / 60).toFixed(2),
    ]),
  ];
  return rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
}

export function buildStructureImportCsv(preview: {
  source_headers: string[];
  headers: string[];
  rows: { values: string[] }[];
}) {
  const rows = [
    preview.source_headers,
    ...preview.rows.map(({ values }) => values),
  ];
  return rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
}
