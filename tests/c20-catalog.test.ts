import assert from "node:assert/strict";
import test from "node:test";
import { parseC20CatalogSheets } from "../src/lib/c20-catalog.ts";

function catalogSheets() {
  return [
    {
      name: "Datos Docentes",
      headers: ["DOCENTE", "N° EMPLEADO", "RFC", "GRADO", "FECHA INGRESO IPN", "CATEGORÍA", "HORAS NOMBRAMIENTO"],
      rows: [
        ["DOCENTE DEMO", "00123", "DEMO900101AAA", "LIC.", "44271", "PROFESOR ASIGNATURA A ES DF", "19"],
        ["DOCENTE DOS", "456", "DEMO900101BBB", "M. EN C.", "44272", "PROFESOR ASIGNATURA B ES DF", "15.5"],
      ],
    },
    {
      name: "Presidentes de Academia",
      headers: ["ACADEMIA", "GRADO", "NOMBRE", "N° EMPLEADO"],
      rows: [["1 MATEMÁTICAS", "M. EN C.", "PRESIDENTE DEMO", "00123"]],
    },
    {
      name: "Jefes de Departamento",
      headers: ["DEPARTAMENTO", "GRADO", "NOMBRE", "CARGO"],
      rows: [["FORMACIÓN BÁSICA", "LIC.", "JEFE DEMO", "JEFE DEL DEPARTAMENTO"]],
    },
    {
      name: "Materias por Departamento",
      headers: ["CLAVE", "ASIGNATURA", "DEPARTAMENTO"],
      rows: [["A607", "ASIGNATURA DEMO", "FORMACIÓN PROFESIONAL"]],
    },
  ];
}

test("valida y transforma las cuatro hojas del catálogo compartido C20", () => {
  const parsed = parseC20CatalogSheets(catalogSheets());
  assert.equal(parsed.teachers.length, 2);
  assert.equal(parsed.teachers[0].employee_number, "00123");
  assert.equal(parsed.teachers[0].appointment_hours, 19);
  assert.match(parsed.teachers[0].hire_date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(parsed.academy_presidents[0].academy, "1 MATEMÁTICAS");
  assert.equal(parsed.department_heads[0].position, "JEFE DEL DEPARTAMENTO");
  assert.equal(parsed.subjects_by_department[0].key, "A607");
});

test("rechaza hojas faltantes y columnas requeridas ausentes", () => {
  assert.throws(() => parseC20CatalogSheets(catalogSheets().slice(0, 3)), /hoja requerida/);
  const invalid = catalogSheets();
  invalid[0].headers[0] = "NOMBRE";
  assert.throws(() => parseC20CatalogSheets(invalid), /columna requerida "DOCENTE"/);
});

test("rechaza identificadores duplicados y horas inválidas sin publicar registros parciales", () => {
  const duplicateEmployees = catalogSheets();
  duplicateEmployees[0].rows[1][1] = "00123";
  assert.throws(() => parseC20CatalogSheets(duplicateEmployees), /números de empleado duplicados/);

  const invalidHours = catalogSheets();
  invalidHours[0].rows[0][6] = "-1";
  assert.throws(() => parseC20CatalogSheets(invalidHours), /horas de nombramiento/);

  const duplicateSubjects = catalogSheets();
  duplicateSubjects[3].rows.push(["A607", "OTRA ASIGNATURA", "OTRO DEPARTAMENTO"]);
  assert.throws(() => parseC20CatalogSheets(duplicateSubjects), /claves duplicadas/);
});
