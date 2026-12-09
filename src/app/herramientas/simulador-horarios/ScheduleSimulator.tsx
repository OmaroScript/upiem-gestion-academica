"use client";

import { ChangeEvent, FormEvent, useMemo, useState, useSyncExternalStore } from "react";
import { encodeCsvCell } from "@/lib/csv";
import {
  formatMinutes,
  parseTimeToMinutes,
  simulateSchedule,
  type ScheduleSimulationResult,
} from "@/lib/schedule-simulator";
import {
  createDemoScheduleData,
  mergeStructureIntoScheduleSimulator,
  parseScheduleSimulatorData,
  type ScheduleSimulatorData,
} from "@/lib/schedule-simulator-data";
import {
  LOCAL_STRUCTURE_IMPORT_KEY,
  parseLocalStructureImport,
} from "@/lib/structure-import-storage";

const STORAGE_KEY = "upiem.schedule-simulator.v1";
const STORAGE_ERROR = "__UPIEM_STORAGE_UNAVAILABLE__";
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const DAYS = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];
const emptyPreference = { day: "1", start: "08:00", end: "10:00", priority: "5" };

function subscribeToStorage(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("upiem-simulator-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("upiem-simulator-change", callback);
  };
}

function getStorageSnapshot() {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return STORAGE_ERROR;
  }
}

function getServerStorageSnapshot() {
  return null;
}

export default function ScheduleSimulator() {
  const savedSnapshot = useSyncExternalStore(
    subscribeToStorage,
    getStorageSnapshot,
    getServerStorageSnapshot,
  );
  const [draftData, setDraftData] = useState<ScheduleSimulatorData | null>(null);
  const [result, setResult] = useState<ScheduleSimulationResult | null>(null);
  const [storageIssue, setStorageIssue] = useState("");
  const [feedback, setFeedback] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [preferenceTeacherId, setPreferenceTeacherId] = useState("");
  const [preference, setPreference] = useState(emptyPreference);
  const [taskForm, setTaskForm] = useState({
    subject: "",
    teacher_id: "",
    group: "",
    room: "",
    weekly_hours: "3",
  });
  const savedData = useMemo(() => {
    if (!savedSnapshot) return { data: createDemoScheduleData(), issue: "" };
    if (savedSnapshot === STORAGE_ERROR) {
      return {
        data: createDemoScheduleData(),
        issue: "El navegador no permite leer el almacenamiento local.",
      };
    }
    try {
      return { data: parseScheduleSimulatorData(savedSnapshot), issue: "" };
    } catch (error) {
      return {
        data: createDemoScheduleData(),
        issue: error instanceof Error ? error.message : "No se pudieron leer los datos locales.",
      };
    }
  }, [savedSnapshot]);
  const data = draftData ?? savedData.data;
  const visibleStorageIssue = storageIssue || savedData.issue;

  const teachersById = useMemo(
    () => new Map(data.teachers.map((teacher) => [teacher.id, teacher])),
    [data.teachers],
  );
  const dailyMinutes = useMemo(() => {
    const totals = [0, 0, 0, 0, 0, 0];
    for (const entry of result?.scheduled ?? []) totals[entry.day] += entry.duration_minutes;
    return totals;
  }, [result]);
  const maximumDailyMinutes = Math.max(60, ...dailyMinutes.slice(1));

  function updateData(next: ScheduleSimulatorData) {
    setDraftData(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("upiem-simulator-change"));
      setStorageIssue("");
    } catch {
      setStorageIssue("El navegador no pudo guardar los cambios localmente; estos se perderán al cerrar la página.");
    }
    setResult(null);
    setFeedback("");
  }

  function restoreDemoData() {
    updateData(createDemoScheduleData());
    setStorageIssue("");
    setFeedback("Se restauraron los datos de demostración.");
  }

  function importReviewedStructure() {
    const serialized = window.localStorage.getItem(LOCAL_STRUCTURE_IMPORT_KEY);
    if (!serialized) {
      setFeedback("No hay una estructura revisada guardada. Guárdala primero desde Revisión de estructura.");
      return;
    }
    try {
      const { preview } = parseLocalStructureImport(serialized);
      if (!window.confirm("Se agregarán las asignaturas válidas de la estructura guardada al simulador. Se conservarán docentes, tareas y propuestas demo; las filas de esta estructura ya importadas se actualizarán. ¿Continuar?")) {
        return;
      }
      const imported = mergeStructureIntoScheduleSimulator(preview, data);
      updateData(imported.data);
      setFeedback(
        `Se añadieron ${imported.imported_count} actividades semanales; ` +
        `${imported.skipped_count} filas no se pudieron convertir y ` +
        `${imported.no_offer_count} filas marcadas “No ofertar” se omitieron.`,
      );
    } catch (error) {
      setFeedback(error instanceof Error
        ? `No se pudo importar la estructura guardada: ${error.message}`
        : "No se pudo importar la estructura guardada.");
    }
  }

  function exportData() {
    const url = URL.createObjectURL(new Blob(
      [JSON.stringify(data, null, 2)],
      { type: "application/json;charset=utf-8" },
    ));
    const link = document.createElement("a");
    link.href = url;
    link.download = "datos-simulador-horarios.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importData(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setFeedback("El archivo JSON excede el límite de 2 MB.");
      return;
    }
    if (!window.confirm("Importar este archivo reemplazará los docentes, preferencias y actividades locales actuales. ¿Continuar?")) {
      return;
    }
    try {
      const imported = parseScheduleSimulatorData(await file.text());
      updateData(imported);
      setFeedback("Se importaron y validaron los datos locales del simulador.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "No se pudo importar el archivo JSON.");
    }
  }

  function addTeacher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = teacherName.trim();
    if (!name) return;
    const id = `local-${Date.now()}`;
    updateData({
      ...data,
      teachers: [...data.teachers, { id, name, preferences: [] }],
    });
    setPreferenceTeacherId(id);
    setTeacherName("");
  }

  function addPreference(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const teacher = teachersById.get(preferenceTeacherId);
    const start = parseTimeToMinutes(preference.start);
    const end = parseTimeToMinutes(preference.end);
    const priority = Number(preference.priority);
    const day = Number(preference.day);
    if (!teacher || start === null || end === null || end <= start) {
      setFeedback("Selecciona un docente y un intervalo válido.");
      return;
    }
    if (!Number.isInteger(day) || day < 1 || day > 5 || !Number.isInteger(priority) || priority < 0 || priority > 10) {
      setFeedback("El día o la prioridad no son válidos.");
      return;
    }
    updateData({
      ...data,
      teachers: data.teachers.map((item) => item.id === teacher.id
        ? { ...item, preferences: [...item.preferences, { day, start, end, priority }] }
        : item),
    });
  }

  function removePreference(teacherId: string, preferenceIndex: number) {
    updateData({
      ...data,
      teachers: data.teachers.map((teacher) => teacher.id === teacherId
        ? { ...teacher, preferences: teacher.preferences.filter((_, index) => index !== preferenceIndex) }
        : teacher),
    });
  }

  function removeTeacher(teacherId: string) {
    if (data.tasks.some((task) => task.teacher_id === teacherId)) {
      setFeedback("No se puede quitar el docente mientras tenga actividades asignadas.");
      return;
    }
    const remaining = data.teachers.filter((teacher) => teacher.id !== teacherId);
    updateData({ ...data, teachers: remaining });
    if (preferenceTeacherId === teacherId) setPreferenceTeacherId(remaining[0]?.id ?? "");
    if (taskForm.teacher_id === teacherId) {
      setTaskForm({ ...taskForm, teacher_id: remaining[0]?.id ?? "" });
    }
  }

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subject = taskForm.subject.trim();
    const group = taskForm.group.trim();
    const room = taskForm.room.trim();
    const teacher = teachersById.get(taskForm.teacher_id);
    const weeklyHours = Number(taskForm.weekly_hours);
    if (!subject || !group || !room || !teacher || !Number.isFinite(weeklyHours) || weeklyHours <= 0 || weeklyHours > 40) {
      setFeedback("Completa los datos. Las horas semanales deben ser mayores que cero y no superar 40.");
      return;
    }
    updateData({
      ...data,
      tasks: [...data.tasks, {
        id: `local-task-${Date.now()}`,
        subject,
        teacher_id: teacher.id,
        group,
        room,
        duration_minutes: 0,
        weekly_hours: weeklyHours,
      }],
    });
    setTaskForm({ ...taskForm, subject: "", group: "", room: "" });
  }

  function updateTask(taskId: string, field: "teacher_id" | "room", value: string) {
    updateData({
      ...data,
      tasks: data.tasks.map((task) => task.id === taskId
        ? { ...task, [field]: value }
        : task),
    });
  }

  function removeTask(taskId: string) {
    updateData({ ...data, tasks: data.tasks.filter((task) => task.id !== taskId) });
  }

  function generateProposal() {
    setResult(simulateSchedule(data.tasks, data.teachers));
    setFeedback("");
  }

  function downloadReport() {
    if (!result) return;
    const rows = [
      ["Estado", "Sesión", "Día", "Inicio", "Fin", "Materia", "Grupo", "Docente", "Aula", "Detalle"],
      ...result.scheduled.map((entry) => [
        "PROGRAMADO",
        `Sesión ${entry.session_number}/${entry.session_count}`,
        DAYS[entry.day],
        formatMinutes(entry.start),
        formatMinutes(entry.end),
        entry.subject,
        entry.group,
        teachersById.get(entry.teacher_id)?.name ?? entry.teacher_id,
        entry.room,
        `Prioridad simulada ${entry.preference_priority}`,
      ]),
      ...result.unscheduled.map(({ task, reason, session_number }) => [
        "PENDIENTE",
        session_number ? `Sesión ${session_number}` : "",
        "",
        "",
        "",
        task.subject,
        task.group,
        teachersById.get(task.teacher_id)?.name ?? task.teacher_id,
        task.room,
        reason,
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "propuesta-simulada-horarios.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Simulador local de horarios</h1>
          <p className="muted">Docentes, preferencias, propuesta y reportes con datos de demostración editables.</p>
        </div>
        <button className="button button-secondary" onClick={restoreDemoData} type="button">
          Restaurar datos demo
        </button>
      </div>
      <section className="card">
        <div className="card-body">
          <div className="page-heading">
            <div>
              <h2>Respaldo local</h2>
              <p className="muted">Exporta o importa docentes, preferencias y actividades como JSON. El archivo permanece en tu dispositivo.</p>
            </div>
            <div className="row-actions">
              <button className="button button-secondary" onClick={exportData} type="button">Exportar JSON</button>
              <button className="button button-secondary" onClick={importReviewedStructure} type="button">Agregar estructura revisada</button>
              <label className="button button-secondary">
                Importar JSON
                <input
                  accept=".json,application/json"
                  aria-label="Importar datos JSON del simulador"
                  onChange={(event) => void importData(event)}
                  style={{ display: "none" }}
                  type="file"
                />
              </label>
            </div>
          </div>
        </div>
      </section>
      <div className="alert" role="note">
        <strong>Simulación local:</strong> estos datos no representan docentes, aulas ni disponibilidad oficial.
        No se envían al servidor. El simulador aproxima el generador legado con ventana base 07:00–21:00,
        bloques máximos de 2 horas, tope base de 3 horas diarias, preferencias opcionales y pasos de 30 minutos.
        No aplica los rangos de turno ni parámetros reales del ciclo; evita traslapes de docente, grupo y aula.
      </div>
      {visibleStorageIssue && (
        <div className="alert" role="alert">
          {visibleStorageIssue} Puedes restaurar los datos demo para continuar.
        </div>
      )}
      {feedback && <div className="alert" role="status">{feedback}</div>}

      <section className="card" style={{ marginTop: "1rem" }}>
        <div className="card-body">
          <h2>Docentes y preferencias</h2>
          <p className="muted">Prioridad de 0 a 10: el optimizador intenta favorecer horarios con prioridad más alta.</p>
          <form className="toolbar" onSubmit={addTeacher}>
            <label className="field">
              <span>Nuevo docente de demostración</span>
              <input maxLength={100} onChange={(event) => setTeacherName(event.target.value)} value={teacherName} />
            </label>
            <button className="button button-secondary" type="submit">Agregar docente</button>
          </form>
          <form className="toolbar" onSubmit={addPreference} style={{ marginTop: "1rem" }}>
            <label className="field">
              <span>Docente</span>
              <select onChange={(event) => setPreferenceTeacherId(event.target.value)} required value={preferenceTeacherId}>
                <option value="">Selecciona</option>
                {data.teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Día preferido</span>
              <select onChange={(event) => setPreference({ ...preference, day: event.target.value })} value={preference.day}>
                {DAYS.slice(1).map((day, index) => <option key={day} value={index + 1}>{day}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Desde</span>
              <input onChange={(event) => setPreference({ ...preference, start: event.target.value })} type="time" value={preference.start} />
            </label>
            <label className="field">
              <span>Hasta</span>
              <input onChange={(event) => setPreference({ ...preference, end: event.target.value })} type="time" value={preference.end} />
            </label>
            <label className="field">
              <span>Prioridad</span>
              <input max={10} min={0} onChange={(event) => setPreference({ ...preference, priority: event.target.value })} type="number" value={preference.priority} />
            </label>
            <button className="button button-secondary" type="submit">Agregar preferencia</button>
          </form>
          <div className="module-grid" style={{ marginTop: "1rem" }}>
            {data.teachers.map((teacher) => (
              <article className="module-card" key={teacher.id}>
                <strong>{teacher.name}</strong>
                <span className="muted">{teacher.preferences.length} preferencias</span>
                <button
                  className="button button-danger button-small"
                  disabled={data.tasks.some((task) => task.teacher_id === teacher.id)}
                  onClick={() => removeTeacher(teacher.id)}
                  type="button"
                >Quitar docente</button>
                {teacher.preferences.length ? (
                  <ul>
                    {teacher.preferences.map((item, index) => (
                      <li key={`${item.day}-${item.start}-${index}`}>
                        {DAYS[item.day]} {formatMinutes(item.start)}–{formatMinutes(item.end)} · prioridad {item.priority}
                        {" "}
                        <button
                          aria-label={`Eliminar preferencia ${DAYS[item.day]} de ${teacher.name}`}
                          className="button button-danger button-small"
                          onClick={() => removePreference(teacher.id, index)}
                          type="button"
                        >Quitar</button>
                      </li>
                    ))}
                  </ul>
                ) : <span className="muted">Sin horarios preferidos.</span>}
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="card" style={{ marginTop: "1rem" }}>
        <div className="card-body">
          <h2>Actividades de estructura simuladas</h2>
          <form className="toolbar" onSubmit={addTask}>
            <label className="field"><span>Materia</span><input maxLength={150} onChange={(event) => setTaskForm({ ...taskForm, subject: event.target.value })} required value={taskForm.subject} /></label>
            <label className="field"><span>Docente</span><select onChange={(event) => setTaskForm({ ...taskForm, teacher_id: event.target.value })} required value={taskForm.teacher_id}><option value="">Selecciona</option>{data.teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}</select></label>
            <label className="field"><span>Grupo</span><input maxLength={50} onChange={(event) => setTaskForm({ ...taskForm, group: event.target.value })} required value={taskForm.group} /></label>
            <label className="field"><span>Aula</span><input maxLength={80} onChange={(event) => setTaskForm({ ...taskForm, room: event.target.value })} required value={taskForm.room} /></label>
            <label className="field"><span>Horas por semana</span><select onChange={(event) => setTaskForm({ ...taskForm, weekly_hours: event.target.value })} value={taskForm.weekly_hours}>{["1", "1.5", "2", "3", "3.5", "4", "5", "5.5", "6", "7", "7.5", "8", "9", "10"].map((hours) => <option key={hours} value={hours}>{hours} h</option>)}</select></label>
            <button className="button button-secondary" type="submit">Agregar actividad</button>
          </form>
          <div className="table-wrap" style={{ marginTop: "1rem" }}>
            <table>
              <thead><tr><th>Materia</th><th>Docente</th><th>Grupo</th><th>Aula</th><th>Horas semanales</th><th>Acción</th></tr></thead>
              <tbody>
                {data.tasks.map((task) => (
                  <tr key={task.id}>
                    <td>{task.subject}</td>
                    <td><select aria-label={`Docente para ${task.subject}`} onChange={(event) => updateTask(task.id, "teacher_id", event.target.value)} value={task.teacher_id}>{data.teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}</select></td>
                    <td>{task.group}</td>
                    <td><input aria-label={`Aula para ${task.subject}`} maxLength={80} onChange={(event) => updateTask(task.id, "room", event.target.value)} value={task.room} /></td>
                    <td>{task.weekly_hours !== undefined
                      ? `${task.weekly_hours} h`
                      : `${task.duration_minutes / 60} h por sesión (demo)`}</td>
                    <td><button className="button button-danger button-small" onClick={() => removeTask(task.id)} type="button">Quitar</button></td>
                  </tr>
                ))}
                {data.tasks.length === 0 && <tr><td className="empty-state" colSpan={6}>Agrega actividades para generar una propuesta.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="form-actions" style={{ marginTop: "1rem" }}>
            <button className="button button-primary" disabled={!data.tasks.length || !data.teachers.length} onClick={generateProposal} type="button">Generar y optimizar propuesta</button>
          </div>
        </div>
      </section>

      {result && (
        <>
          <section aria-label="Resumen de propuesta" className="module-grid" style={{ marginTop: "1rem" }}>
            <article className="module-card"><strong>{result.scheduled.length}</strong><span className="muted">Actividades programadas</span></article>
            <article className="module-card"><strong>{result.unscheduled.length}</strong><span className="muted">Pendientes</span></article>
            <article className="module-card"><strong>{result.scheduled.reduce((sum, item) => sum + item.duration_minutes, 0) / 60}</strong><span className="muted">Horas programadas</span></article>
            <article className="module-card"><strong>{result.searched_states.toLocaleString("es")}</strong><span className="muted">Estados explorados</span></article>
          </section>
          {!result.search_complete && (
            <div className="alert" role="status">Se alcanzó el límite de búsqueda; esta propuesta es la mejor hallada, no necesariamente la óptima global.</div>
          )}
          <section className="card" style={{ marginTop: "1rem" }}>
            <div className="card-body">
              <div className="page-heading">
                <div>
                  <h2>Propuesta consolidada simulada</h2>
                  <p className="muted">Los intervalos solo respetan los datos y restricciones simulados.</p>
                </div>
                <button className="button button-secondary" onClick={downloadReport} type="button">Descargar reporte CSV</button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Día</th><th>Horario</th><th>Grupo</th><th>Materia</th><th>Docente</th><th>Aula</th><th>Prioridad</th></tr></thead>
                  <tbody>
                    {result.scheduled.map((entry) => (
                      <tr key={entry.id}>
                        <td>{DAYS[entry.day]}</td>
                        <td>{formatMinutes(entry.start)}–{formatMinutes(entry.end)}</td>
                        <td>{entry.group}</td>
                        <td>{entry.subject}{entry.session_count > 1 ? ` · sesión ${entry.session_number}/${entry.session_count}` : ""}</td>
                        <td>{teachersById.get(entry.teacher_id)?.name ?? entry.teacher_id}</td>
                        <td>{entry.room}</td>
                        <td>{entry.preference_priority}</td>
                      </tr>
                    ))}
                    {!result.scheduled.length && <tr><td className="empty-state" colSpan={7}>No se pudo programar ninguna actividad con las preferencias configuradas.</td></tr>}
                  </tbody>
                </table>
              </div>
              {result.unscheduled.length > 0 && (
                <div style={{ marginTop: "1rem" }}>
                  <h3>Actividades pendientes</h3>
                  <ul>{result.unscheduled.map(({ task, reason, session_number }, index) => <li key={`${task.id}-${session_number ?? index}`}><strong>{task.subject} ({task.group}){session_number ? ` · sesión ${session_number}` : ""}:</strong> {reason}</li>)}</ul>
                </div>
              )}
            </div>
          </section>
          <section className="card" style={{ marginTop: "1rem" }}>
            <div className="card-body">
              <h2>Reporte visual: horas programadas por día</h2>
              <div aria-label="Gráfica de horas programadas por día" role="img" style={{ display: "grid", gap: ".65rem", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", minHeight: "180px", alignItems: "end", marginTop: "1rem" }}>
                {DAYS.slice(1).map((day, index) => (
                  <div key={day} style={{ display: "grid", gap: ".35rem", justifyItems: "center" }}>
                    <strong>{(dailyMinutes[index + 1] / 60).toFixed(1)} h</strong>
                    <div style={{ width: "min(100%, 70px)", height: `${Math.max(4, dailyMinutes[index + 1] / maximumDailyMinutes * 130)}px`, background: "#198754", borderRadius: ".4rem .4rem 0 0" }} />
                    <span>{day}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </>
  );
}
