"use client";

import { ChangeEvent, useState } from "react";
import {
  buildStructureImportCsv,
  buildStructureCsvReport,
  buildTeacherScheduleLoadCsv,
} from "@/lib/csv";
import {
  parseStructureCsvPreview,
  type StructureCsvPreview as Preview,
} from "@/lib/structure-csv-preview";
import { xlsxWorksheetToCsv } from "@/lib/xlsx-to-csv";
import {
  LOCAL_STRUCTURE_IMPORT_KEY,
  createLocalStructureImport,
  parseLocalStructureImport,
  type LocalStructureImport,
} from "@/lib/structure-import-storage";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const PREVIEW_PAGE_SIZE = 50;
const days = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];

export default function StructureCsvPreview() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [filename, setFilename] = useState("");
  const [isReading, setIsReading] = useState(false);
  const [editingLine, setEditingLine] = useState<number | null>(null);
  const [editedValues, setEditedValues] = useState<string[]>([]);
  const [previewPage, setPreviewPage] = useState(1);
  const [localImport, setLocalImport] = useState<LocalStructureImport | null>(null);
  const [status, setStatus] = useState("");

  function downloadReport() {
    if (!preview) return;
    const report = buildStructureCsvReport(preview);
    const url = URL.createObjectURL(new Blob(["\uFEFF", report], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "reporte-revision-estructura.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function downloadTeacherLoads() {
    if (!preview) return;
    const report = buildTeacherScheduleLoadCsv(preview.teacher_loads);
    const url = URL.createObjectURL(new Blob(["\uFEFF", report], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "resumen-carga-horaria-docentes.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function inspectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPreview(null);
    setEditingLine(null);
    setPreviewPage(1);
    setError("");
    setStatus("");
    setFilename(file?.name ?? "");
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLocaleLowerCase("es");
    if (extension !== "csv" && extension !== "xlsx") {
      setError("Selecciona un archivo CSV o XLSX. Los archivos XLS antiguos no son compatibles.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("El archivo excede el límite de 10 MB.");
      return;
    }
    setIsReading(true);
    try {
      const contents = extension === "xlsx"
        ? await xlsxWorksheetToCsv(await file.arrayBuffer())
        : await file.text();
      const result = parseStructureCsvPreview(contents);
      setPreview(result);
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : "No se pudo leer el archivo.");
    } finally {
      setIsReading(false);
    }
  }

  function importStructureLocally() {
    if (!preview) return;
    if (!window.confirm("La estructura revisada se guardará en este navegador y reemplazará la importación local anterior, si existe. No se enviará al servidor. ¿Continuar?")) {
      return;
    }
    try {
      const imported = createLocalStructureImport(preview, filename);
      window.localStorage.setItem(LOCAL_STRUCTURE_IMPORT_KEY, JSON.stringify(imported));
      setLocalImport(imported);
      setStatus(`${preview.total_records.toLocaleString("es")} registros importados localmente en este navegador.`);
      setError("");
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "No se pudo guardar la importación local.");
    }
  }

  function restoreLocalImport() {
    try {
      const saved = window.localStorage.getItem(LOCAL_STRUCTURE_IMPORT_KEY);
      if (!saved) {
        setError("No hay una importación local guardada en este navegador.");
        return;
      }
      const restored = parseLocalStructureImport(saved);
      setPreview(restored.preview);
      setFilename(restored.import.source_filename);
      setLocalImport(restored.import);
      setPreviewPage(1);
      setEditingLine(null);
      setError("");
      setStatus("Se recuperó la importación local guardada.");
    } catch (restoreError) {
      setError(restoreError instanceof Error
        ? `No se pudo recuperar la importación local: ${restoreError.message}`
        : "No se pudo recuperar la importación local.");
    }
  }

  function editSourceRow(line: number) {
    if (!preview) return;
    const rowIndex = preview.rows.findIndex((row) => row.line === line);
    if (rowIndex < 0) {
      setError(`No se encontró la fila ${line} en el borrador actual.`);
      return;
    }
    const row = preview.rows[rowIndex];
    setPreviewPage(Math.floor(rowIndex / PREVIEW_PAGE_SIZE) + 1);
    setEditingLine(row.line);
    setEditedValues([...row.values]);
    requestAnimationFrame(() => {
      document.getElementById("structure-row-editor")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function downloadReviewedStructure() {
    if (!preview) return;
    const csv = buildStructureImportCsv(preview);
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "estructura-revisada-local.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function revalidateEditedRow(event: ChangeEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || editingLine === null) return;
    const rows = preview.rows.map((row) =>
      row.line === editingLine ? { ...row, values: editedValues } : row,
    );
    try {
      setPreview(parseStructureCsvPreview(buildStructureImportCsv({
        source_headers: preview.source_headers,
        headers: preview.headers,
        rows,
      })));
      setError("");
      setEditingLine(null);
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : "No se pudo validar el borrador.");
    }
  }

  const previewPageCount = preview
    ? Math.max(1, Math.ceil(preview.rows.length / PREVIEW_PAGE_SIZE))
    : 1;
  const visibleRows = preview
    ? preview.rows.slice(
        (previewPage - 1) * PREVIEW_PAGE_SIZE,
        previewPage * PREVIEW_PAGE_SIZE,
      )
    : [];

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Revisión de estructura desde Excel</h1>
          <p className="muted">Revisa y prepara un Excel o CSV de estructura en este navegador, sin enviarlo al servidor.</p>
        </div>
      </div>
      <section className="card">
        <div className="card-body">
          <div className="field">
            <label htmlFor="structure-csv">Archivo Excel (.xlsx) o CSV</label>
            <input
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              id="structure-csv"
              onChange={(event) => void inspectFile(event)}
              type="file"
            />
            <span className="muted">La lectura es local. Guardar la importación es opcional; se conserva solo en este navegador. Máximo 10 MB. No se admite XLS antiguo.</span>
          </div>
          {filename && <p className="muted" style={{ marginTop: ".75rem" }}>Archivo: {filename}</p>}
          {isReading && <div className="alert" role="status">Leyendo archivo…</div>}
          {error && <div className="alert" role="alert">{error}</div>}
          {status && <div className="alert" role="status">{status}</div>}
          <div className="row-actions" style={{ marginTop: ".75rem" }}>
            <button className="button button-secondary button-small" onClick={restoreLocalImport} type="button">
              Recuperar importación guardada
            </button>
            {localImport && (
              <span className="muted">
              Importación guardada: {localImport.source_filename} · {new Date(localImport.imported_at).toLocaleString("es")}
              </span>
            )}
          </div>
        </div>
      </section>

      {preview && (
        <>
          <section aria-label="Resumen de validación" className="module-grid" style={{ marginTop: "1rem" }}>
            {[
              ["Registros", preview.total_records],
              ["No ofertar", preview.no_offer],
              ["Vacantes", preview.vacant],
              ["Con horario", preview.records_with_schedule],
              ["Sin horario", preview.records_without_schedule],
              ["Bloques detectados", preview.schedule_blocks],
              ["Observaciones", preview.errors.length],
              ["Encabezados a revisar", preview.header_issues.length],
              ["Traslapes potenciales", preview.total_conflicts],
              ["Docentes con horario", preview.teacher_load_count],
            ].map(([label, count]) => (
              <article className="module-card" key={label}>
                <strong>{count}</strong>
                <span className="muted">{label}</span>
              </article>
            ))}
          </section>
          <section className="card" style={{ marginTop: "1rem" }}>
            <div className="card-body">
              <div className="page-heading">
                <h2>Encabezados ({preview.header_issues.length} a revisar)</h2>
                <button className="button button-secondary" onClick={downloadReport} type="button">
                  Descargar reporte CSV
                </button>
              </div>
              {preview.header_issues.length ? (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Columna</th><th>Esperado</th><th>Encontrado</th></tr></thead>
                    <tbody>
                      {preview.header_issues.map((issue) => (
                        <tr key={issue.column}>
                          <td>{issue.column}</td>
                          <td>{issue.expected}</td>
                          <td>{issue.actual}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>Los encabezados clave coinciden con las posiciones reconocidas de la plantilla.</p>
              )}
              <p className="muted">La revisión de encabezados es orientativa; no impide continuar ni confirma todas las columnas internas del formato legado.</p>
            </div>
          </section>
          <section className="card" style={{ marginTop: "1rem" }}>
            <div className="card-body">
              <div className="page-heading">
                <div>
                  <h2>Carga horaria en el archivo ({preview.teacher_load_count} docentes)</h2>
                  <p className="muted">
                    Suma intervalos válidos de las columnas de horario; no equivale a horas de plaza ni valida asignaciones reales.
                  </p>
                </div>
                <button
                  className="button button-secondary"
                  disabled={preview.teacher_loads.length === 0}
                  onClick={downloadTeacherLoads}
                  type="button"
                >
                  Descargar CSV
                </button>
              </div>
              {preview.teacher_loads.length ? (
                <>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Docente</th>
                          <th>Registros</th>
                          <th>Grupos</th>
                          <th>Bloques válidos</th>
                          <th>Horas de horario</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.teacher_loads.slice(0, 100).map((load) => (
                          <tr key={load.teacher}>
                            <td>{load.teacher}</td>
                            <td>{load.records}</td>
                            <td>{load.groups}</td>
                            <td>{load.schedule_blocks}</td>
                            <td>{(load.total_minutes / 60).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {preview.teacher_load_count > 100 && (
                    <p className="muted">
                      Mostrando los primeros 100 docentes ordenados por horas.
                      El CSV descarga todos los docentes detectados.
                    </p>
                  )}
                </>
              ) : (
                <p>No hay docentes asignados en el archivo.</p>
              )}
            </div>
          </section>
          <section className="card" style={{ marginTop: "1rem" }}>
            <div className="card-body">
              <h2>Traslapes potenciales ({preview.total_conflicts})</h2>
              {preview.total_conflicts === 0 ? (
                <p>No se detectaron traslapes de docente, grupo o aula en el archivo.</p>
              ) : (
                <>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Recurso</th><th>Día</th><th>Primer registro</th><th>Segundo registro</th><th>Revisar</th></tr></thead>
                      <tbody>
                        {preview.conflicts.map((conflict, index) => (
                          <tr key={`${conflict.resource_type}-${conflict.day}-${conflict.first_line}-${conflict.second_line}-${index}`}>
                            <td>{conflict.resource_type}: {conflict.resource}</td>
                            <td>{days[conflict.day]}</td>
                            <td>Fila {conflict.first_line}, {conflict.first_start}–{conflict.first_end}</td>
                            <td>Fila {conflict.second_line}, {conflict.second_start}–{conflict.second_end}</td>
                            <td>
                              <div className="row-actions">
                                <button
                                  className="button button-secondary button-small"
                                  onClick={() => editSourceRow(conflict.first_line)}
                                  type="button"
                                >Editar fila {conflict.first_line}</button>
                                <button
                                  className="button button-secondary button-small"
                                  onClick={() => editSourceRow(conflict.second_line)}
                                  type="button"
                                >Editar fila {conflict.second_line}</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {preview.total_conflicts > preview.conflicts.length && (
                    <p className="muted">Mostrando los primeros {preview.conflicts.length} traslapes.</p>
                  )}
                  <p className="muted">La detección compara nombres/códigos del archivo; todavía no confirma identidad ni disponibilidad contra los catálogos de Supabase.</p>
                </>
              )}
            </div>
          </section>
          <section className="card" style={{ marginTop: "1rem" }}>
            <div className="card-body">
              <h2>Observaciones locales ({preview.errors.length})</h2>
              {preview.errors.length ? (
                <ul>
                  {preview.errors.slice(0, 100).map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
                </ul>
              ) : (
                <p>No se detectaron filas incompletas ni horarios con un solo extremo.</p>
              )}
              {preview.errors.length > 100 && <p className="muted">Mostrando las primeras 100 observaciones.</p>}
              <p className="muted">Esta revisión comprueba formato y consistencia local. No valida entidades contra la base de datos ni procesa la estructura.</p>
            </div>
          </section>
          <section className="card" style={{ marginTop: "1rem" }}>
            <div className="card-body">
              <div className="page-heading">
                <div>
                  <h2>Vista previa de todas las columnas ({visibleRows.length} filas)</h2>
                  <p className="muted">{preview.total_records.toLocaleString("es")} registros en el borrador local.</p>
                </div>
                <div className="row-actions">
                  <button
                    className="button button-primary"
                    disabled={!preview.total_records || preview.errors.length > 0 || preview.header_issues.length > 0}
                    onClick={importStructureLocally}
                    type="button"
                  >Importar estructura localmente</button>
                  <button className="button button-secondary" onClick={downloadReviewedStructure} type="button">
                    Descargar estructura revisada
                  </button>
                </div>
              </div>
              <p className="muted">Corrige las observaciones y encabezados para habilitar la importación local. Los traslapes son advertencias; la importación no modifica el archivo original, el servidor ni la base de datos.</p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Fila</th>
                      {preview.headers.map((header, index) => (
                        <th key={index}>{header || `Columna ${index + 1}`}</th>
                      ))}
                      <th>Edición local</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <tr key={row.line}>
                        <td>{row.line}</td>
                        {preview.headers.map((_, index) => <td key={index}>{row.values[index] ?? ""}</td>)}
                        <td>
                          <button
                            className="button button-secondary button-small"
                            onClick={() => editSourceRow(row.line)}
                            type="button"
                          >Editar</button>
                        </td>
                      </tr>
                    ))}
                    {preview.rows.length === 0 && <tr><td className="empty-state" colSpan={preview.headers.length + 2}>El archivo no contiene registros para mostrar.</td></tr>}
                  </tbody>
                </table>
              </div>
              {previewPageCount > 1 && (
                <div className="form-actions" style={{ marginTop: ".75rem" }}>
                  <button
                    className="button button-secondary"
                    disabled={previewPage === 1}
                    onClick={() => {
                      setEditingLine(null);
                      setPreviewPage((page) => page - 1);
                    }}
                    type="button"
                  >Anterior</button>
                  <span className="muted">
                    Página {previewPage} de {previewPageCount} · {preview.rows.length.toLocaleString("es")} filas en el borrador
                  </span>
                  <button
                    className="button button-secondary"
                    disabled={previewPage === previewPageCount}
                    onClick={() => {
                      setEditingLine(null);
                      setPreviewPage((page) => page + 1);
                    }}
                    type="button"
                  >Siguiente</button>
                </div>
              )}
              {editingLine !== null && (
                <form className="card" id="structure-row-editor" onSubmit={revalidateEditedRow} style={{ marginTop: "1rem" }}>
                  <div className="card-body">
                    <h3>Editar fila {editingLine} en el borrador</h3>
                    <div className="form-grid">
                      {preview.headers.map((header, index) => (
                        <div className="field" key={index}>
                          <label htmlFor={`structure-cell-${index}`}>{header || `Columna ${index + 1}`}</label>
                          <input
                            id={`structure-cell-${index}`}
                            onChange={(event) => {
                              const values = [...editedValues];
                              values[index] = event.target.value;
                              setEditedValues(values);
                            }}
                            value={editedValues[index] ?? ""}
                          />
                        </div>
                      ))}
                    </div>
                    <div className="form-actions" style={{ marginTop: "1rem" }}>
                      <button className="button button-primary" type="submit">Guardar y revalidar borrador</button>
                      <button className="button button-secondary" onClick={() => setEditingLine(null)} type="button">Cancelar</button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </section>
        </>
      )}
    </>
  );
}
