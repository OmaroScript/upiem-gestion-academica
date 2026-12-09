import assert from "node:assert/strict";
import test from "node:test";
import { generateC20Archive } from "../src/lib/c20-generator.ts";
import { readXlsxEntries } from "../src/lib/xlsx-template-zip.ts";
import type { C20Catalog } from "../src/lib/c20-catalog.ts";
import { xlsxWorkbookToCsvSheets } from "../src/lib/xlsx-to-csv.ts";

const headers = [
  "DOCENTE",
  "N° EMPLEADO",
  "RFC",
  "TIPO DOCENTE",
  "CLAVE",
  "ASIGNATURA",
  "GRUPO",
  "ACADEMIA",
  "HORAS",
  "H.N.",
  "AULA",
  "LUNES ENTRADA",
  "LUNES SALIDA",
  "MARTES ENTRADA",
  "MARTES SALIDA",
  "MIÉRCOLES ENTRADA",
  "MIÉRCOLES SALIDA",
  "JUEVES ENTRADA",
  "JUEVES SALIDA",
  "VIERNES ENTRADA",
  "VIERNES SALIDA",
];

function row(values: Record<string, string>) {
  return headers.map((header) => values[header] ?? "");
}

const catalog: C20Catalog = {
  source_headers: {},
  teachers: [
    {
      name: "PERSONA PRUEBA",
      employee_number: "E0001",
      rfc: "RFCDEMO000000",
      degree: "LIC.",
      hire_date: "2020-01-02",
      category: "PROFESOR",
      appointment_hours: 10,
    },
    {
      name: "DOCENTE CATALOGO",
      employee_number: "E0002",
      rfc: "",
      degree: "",
      hire_date: null,
      category: "",
      appointment_hours: null,
    },
  ],
  academy_presidents: [{
    academy: "CIENCIAS",
    degree: "LIC.",
    name: "RESPONSABLE DEMO",
    employee_number: "E0003",
  }],
  department_heads: [{
    department: "DEPARTAMENTO DEMO",
    degree: "ING.",
    name: "RESPONSABLE DEMO DOS",
    position: "JEFE",
  }],
  subjects_by_department: [{
    key: "A001",
    subject: "MATERIA DEMO",
    department: "DEPARTAMENTO DEMO",
  }],
};

function cellValue(xml: string, reference: string) {
  const escaped = reference.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const cell = new RegExp(`<c\\b[^>]*?\\br="${escaped}"[^>]*?>([\\s\\S]*?)<\\/c>`).exec(xml)?.[1] ?? "";
  return /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(cell)?.[1] ??
    /<v>([\s\S]*?)<\/v>/.exec(cell)?.[1] ??
    "";
}

test("genera un ZIP C20 con formatos de plantilla, carga y firmas", async () => {
  const structure = {
    source_headers: headers,
    records: [
      {
        values: row({
          DOCENTE: "PERSONA PRUEBA",
          "N° EMPLEADO": "E0001",
          RFC: "RFCDEMO000000",
          "TIPO DOCENTE": "BASE",
          CLAVE: "A001",
          ASIGNATURA: "MATERIA DEMO",
          GRUPO: "1A",
          ACADEMIA: "1 CIENCIAS",
          HORAS: "4",
          "H.N.": "0",
          AULA: "LAB1",
          "LUNES ENTRADA": "08:00",
          "LUNES SALIDA": "10:00",
        }),
      },
      {
        values: row({
          DOCENTE: "INVITADO DEMO",
          "TIPO DOCENTE": "INVITADO",
          CLAVE: "B001",
          ASIGNATURA: "MATERIA DEMO DOS",
          GRUPO: "2A",
          HORAS: "2",
        }),
      },
    ],
  };
  const generated = await generateC20Archive(structure, catalog, "27-2");
  assert.equal(generated.summary.files, 2);
  assert.equal(generated.summary.excluded_invited, 1);
  assert.equal(generated.summary.missing_academy_president, 0);
  assert.equal(generated.summary.missing_department_head, 0);

  const zipEntries = readXlsxEntries(generated.archive);
  assert.equal(zipEntries.size, 2);
  const firstFile = [...zipEntries.values()].find(({ name }) => name.includes("PERSONA_PRUEBA.xlsx"));
  assert.ok(firstFile);
  const xlsxEntries = readXlsxEntries(firstFile.bytes);
  const sheet = xlsxEntries.get("xl/worksheets/sheet1.xml");
  assert.ok(sheet);
  const xml = new TextDecoder().decode(sheet.bytes);
  assert.equal(cellValue(xml, "N6"), "27-2");
  assert.equal(cellValue(xml, "C7"), "PERSONA PRUEBA");
  assert.equal(cellValue(xml, "A18"), "A001");
  assert.equal(cellValue(xml, "I18"), "08:00-10:00");
  assert.equal(cellValue(xml, "I36"), "2");
  assert.equal(cellValue(xml, "Q36"), "4");
  assert.equal(cellValue(xml, "E51"), "LIC. RESPONSABLE DEMO");
  assert.ok(xlsxEntries.has("xl/media/image3.png"));

  const workbookBuffer = new ArrayBuffer(firstFile.bytes.byteLength);
  new Uint8Array(workbookBuffer).set(firstFile.bytes);
  const parsedSheets = await xlsxWorkbookToCsvSheets(workbookBuffer);
  assert.deepEqual(parsedSheets.map(({ name }) => name), ["C20", "Claves"]);
  assert.ok(parsedSheets[0].csv.includes('"PERSONA PRUEBA"'));
});
