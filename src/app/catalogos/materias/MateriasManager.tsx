"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type Materia = {
  id_materia: number;
  id_especialidad_asignatura: number;
  id_tipo_aula: number;
  id_academia: number;
  clave_estructura: string;
  clave_materia: string;
  titular_materia: boolean;
  nombre: string;
  creditos: string;
  horas_teoria: string;
  horas_practica: string;
  estatus: boolean;
  especialidad: { especialidad: string; nombre: string };
  tipoAula: { nombre: string };
  academia: { nombre: string };
};
type Option = { id: number; label: string };
type MateriaForm = {
  clave_estructura: string;
  id_especialidad_asignatura: string;
  id_tipo_aula: string;
  id_academia: string;
  clave_materia: string;
  titular_materia: string;
  nombre: string;
  creditos: string;
  horas_teoria: string;
  horas_practica: string;
  estatus: string;
};
type ApiResponse = { ok?: boolean; msg?: string; data?: Materia[]; errors?: Record<string, string> };
const emptyForm: MateriaForm = {
  clave_estructura: "",
  id_especialidad_asignatura: "",
  id_tipo_aula: "",
  id_academia: "",
  clave_materia: "",
  titular_materia: "1",
  nombre: "",
  creditos: "0.00",
  horas_teoria: "0.00",
  horas_practica: "0.00",
  estatus: "1",
};

function optionLabel(value: string) {
  return value.trim().toLocaleLowerCase("es");
}

export default function MateriasManager({
  initialMaterias,
  especialidades,
  tiposAula,
  academias,
}: {
  initialMaterias: Materia[];
  especialidades: Option[];
  tiposAula: Option[];
  academias: Option[];
}) {
  const [materias, setMaterias] = useState(initialMaterias);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visible = useMemo(() => {
    const query = optionLabel(search);
    return materias.filter((materia) => {
      const text = optionLabel([
        materia.clave_estructura,
        materia.clave_materia,
        materia.nombre,
        materia.especialidad.especialidad,
        materia.especialidad.nombre,
        materia.tipoAula.nombre,
        materia.academia.nombre,
        materia.titular_materia ? "si titular" : "no titular",
        materia.creditos,
        materia.horas_teoria,
        materia.horas_practica,
      ].join(" "));
      return (!query || text.includes(query)) &&
        (statusFilter === "todos" || String(Number(materia.estatus)) === statusFilter);
    });
  }, [materias, search, statusFilter]);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setErrors({});
  }

  async function reload() {
    const response = await fetch("/api/catalogos/materias", { cache: "no-store" });
    const result = (await response.json()) as ApiResponse;
    if (!response.ok) throw new Error(result.msg ?? "No se pudo actualizar la lista de materias.");
    setMaterias(result.data ?? []);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/catalogos/materias/${editingId}` : "/api/catalogos/materias",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            id_especialidad_asignatura: Number(form.id_especialidad_asignatura),
            id_tipo_aula: Number(form.id_tipo_aula),
            id_academia: Number(form.id_academia),
            titular_materia: Number(form.titular_materia),
            estatus: Number(form.estatus),
          }),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar la materia.");
        return;
      }
      await reload();
      resetForm();
      setMessage(result.msg ?? "Materia guardada correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al guardar.");
    } finally {
      setIsSaving(false);
    }
  }

  function edit(materia: Materia) {
    setEditingId(materia.id_materia);
    setForm({
      clave_estructura: materia.clave_estructura,
      id_especialidad_asignatura: String(materia.id_especialidad_asignatura),
      id_tipo_aula: String(materia.id_tipo_aula),
      id_academia: String(materia.id_academia),
      clave_materia: materia.clave_materia,
      titular_materia: materia.titular_materia ? "1" : "0",
      nombre: materia.nombre,
      creditos: materia.creditos,
      horas_teoria: materia.horas_teoria,
      horas_practica: materia.horas_practica,
      estatus: materia.estatus ? "1" : "0",
    });
    setErrors({});
    setMessage("");
    document.getElementById("materia-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function remove(materia: Materia) {
    if (!window.confirm(`¿Eliminar la materia ${materia.clave_estructura} - ${materia.nombre}?`)) return;
    try {
      const response = await fetch(`/api/catalogos/materias/${materia.id_materia}`, { method: "DELETE" });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) throw new Error(result.msg ?? "No se pudo eliminar la materia.");
      await reload();
      setMessage(result.msg ?? "Materia eliminada correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al eliminar.");
    }
  }

  function exportCsv() {
    const rows = [
      ["Clave estructura", "Clave materia", "Nombre", "Especialidad", "Tipo de aula", "Academia", "Titular", "Créditos", "Horas teoría", "Horas práctica", "Estatus"],
      ...visible.map((materia) => [
        materia.clave_estructura,
        materia.clave_materia,
        materia.nombre,
        `${materia.especialidad.especialidad} - ${materia.especialidad.nombre}`,
        materia.tipoAula.nombre,
        materia.academia.nombre,
        materia.titular_materia ? "SÍ" : "NO",
        materia.creditos,
        materia.horas_teoria,
        materia.horas_practica,
        materia.estatus ? "ACTIVO" : "INACTIVO",
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-materias.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function fieldError(field: string) {
    return errors[field] ? <span className="field-error">{errors[field]}</span> : null;
  }

  function selectField(
    name: "id_especialidad_asignatura" | "id_tipo_aula" | "id_academia",
    label: string,
    options: Option[],
  ) {
    return (
      <div className="field" key={name}>
        <label htmlFor={`materia-${name}`}>{label} *</label>
        <select
          id={`materia-${name}`}
          onChange={(event) => setForm({ ...form, [name]: event.target.value })}
          required
          value={form[name]}
        >
          <option value="">Selecciona</option>
          {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
        {fieldError(name)}
      </div>
    );
  }

  return (
    <>
      <div className="page-heading"><div><h1>Materias de Licenciatura</h1><p className="muted">Administra materias, especialidad, academia y tipo de aula.</p></div></div>
      {message && <div className="alert" role="status">{message}</div>}
      <section className="card" id="materia-form"><div className="card-body">
        <h2>{editingId ? "Editar materia" : "Nueva materia"}</h2>
        <form onSubmit={save}><div className="form-grid">
          <div className="field"><label htmlFor="materia-clave-estructura">Clave estructura *</label><input id="materia-clave-estructura" maxLength={30} onChange={(event) => setForm({ ...form, clave_estructura: event.target.value })} required value={form.clave_estructura} />{fieldError("clave_estructura")}</div>
          <div className="field"><label htmlFor="materia-clave">Clave materia *</label><input id="materia-clave" maxLength={5} onChange={(event) => setForm({ ...form, clave_materia: event.target.value })} required value={form.clave_materia} />{fieldError("clave_materia")}</div>
          <div className="field"><label htmlFor="materia-nombre">Nombre *</label><input id="materia-nombre" maxLength={250} onChange={(event) => setForm({ ...form, nombre: event.target.value })} required value={form.nombre} />{fieldError("nombre")}</div>
          {selectField("id_especialidad_asignatura", "Especialidad / asignatura", especialidades)}
          {selectField("id_tipo_aula", "Tipo de aula", tiposAula)}
          {selectField("id_academia", "Academia", academias)}
          <div className="field"><label htmlFor="materia-titular">Titular materia</label><select id="materia-titular" onChange={(event) => setForm({ ...form, titular_materia: event.target.value })} value={form.titular_materia}><option value="1">SÍ</option><option value="0">NO</option></select>{fieldError("titular_materia")}</div>
          <div className="field"><label htmlFor="materia-creditos">Créditos</label><input id="materia-creditos" max="999.99" min="0" onChange={(event) => setForm({ ...form, creditos: event.target.value })} placeholder="0.00" step="0.01" type="number" value={form.creditos} />{fieldError("creditos")}</div>
          <div className="field"><label htmlFor="materia-teoria">Horas teoría</label><input id="materia-teoria" max="999.99" min="0" onChange={(event) => setForm({ ...form, horas_teoria: event.target.value })} placeholder="0.00" step="0.01" type="number" value={form.horas_teoria} />{fieldError("horas_teoria")}</div>
          <div className="field"><label htmlFor="materia-practica">Horas práctica</label><input id="materia-practica" max="999.99" min="0" onChange={(event) => setForm({ ...form, horas_practica: event.target.value })} placeholder="0.00" step="0.01" type="number" value={form.horas_practica} />{fieldError("horas_practica")}</div>
          <div className="field"><label htmlFor="materia-estatus">Estatus</label><select id="materia-estatus" onChange={(event) => setForm({ ...form, estatus: event.target.value })} value={form.estatus}><option value="1">ACTIVO</option><option value="0">INACTIVO</option></select></div>
        </div><div className="form-actions" style={{ marginTop: "1rem" }}><button className="button button-primary" disabled={isSaving} type="submit">{isSaving ? "Guardando…" : "Guardar"}</button>{editingId !== null && <button className="button button-secondary" onClick={resetForm} type="button">Cancelar edición</button>}</div></form>
      </div></section>
      <section className="card" style={{ marginTop: "1rem" }}><div className="card-body">
        <div className="toolbar"><input aria-label="Buscar materias" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar clave, nombre, academia…" value={search} /><select aria-label="Filtrar por estatus" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="todos">Todos los estatus</option><option value="1">ACTIVO</option><option value="0">INACTIVO</option></select><button className="button button-secondary" onClick={exportCsv} type="button">Exportar CSV ({visible.length})</button></div>
        <div className="table-wrap"><table><thead><tr><th>Clave estructura</th><th>Clave materia</th><th>Nombre</th><th>Especialidad</th><th>Tipo aula</th><th>Academia</th><th>Titular</th><th>Créditos</th><th>Horas teoría</th><th>Horas práctica</th><th>Estatus</th><th>Acciones</th></tr></thead><tbody>
          {visible.map((materia) => <tr key={materia.id_materia}><td>{materia.clave_estructura}</td><td>{materia.clave_materia}</td><td>{materia.nombre}</td><td>{materia.especialidad.especialidad} - {materia.especialidad.nombre}</td><td>{materia.tipoAula.nombre}</td><td>{materia.academia.nombre}</td><td>{materia.titular_materia ? "SÍ" : "NO"}</td><td>{materia.creditos}</td><td>{materia.horas_teoria}</td><td>{materia.horas_practica}</td><td><span className={`badge ${materia.estatus ? "badge-success" : ""}`}>{materia.estatus ? "ACTIVO" : "INACTIVO"}</span></td><td><div className="row-actions"><button className="button button-secondary button-small" onClick={() => edit(materia)} type="button">Editar</button><button className="button button-danger button-small" onClick={() => void remove(materia)} type="button">Eliminar</button></div></td></tr>)}
          {visible.length === 0 && <tr><td className="empty-state" colSpan={12}>No hay materias que coincidan con la búsqueda.</td></tr>}
        </tbody></table></div>
      </div></section>
    </>
  );
}
