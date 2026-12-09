"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type Grupo = {
  id_grupo: string;
  grupo: string;
  semestre: number;
  id_carrera: number;
  id_modalidad: number;
  id_turno: number;
  estatus: boolean;
  carrera: { clave: string | null; nombre: string };
  modalidad: { nombre: string };
  turno: { clave: string; nombre: string };
};
type Option = { id: number; label: string };
type FormData = {
  grupo: string;
  semestre: string;
  id_carrera: string;
  id_modalidad: string;
  id_turno: string;
  estatus: string;
};
type ApiResponse = {
  ok?: boolean;
  msg?: string;
  data?: Grupo[];
  errors?: Record<string, string>;
};
const emptyForm: FormData = {
  grupo: "",
  semestre: "",
  id_carrera: "",
  id_modalidad: "",
  id_turno: "",
  estatus: "1",
};

export default function GruposManager({
  initialGrupos,
  carreras,
  modalidades,
  turnos,
}: {
  initialGrupos: Grupo[];
  carreras: Option[];
  modalidades: Option[];
  turnos: Option[];
}) {
  const [grupos, setGrupos] = useState(initialGrupos);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return grupos.filter((item) => {
      const text = `${item.grupo} ${item.semestre} ${item.carrera.nombre} ${item.carrera.clave ?? ""} ${item.modalidad.nombre} ${item.turno.clave} ${item.turno.nombre}`.toLocaleLowerCase("es");
      return (!query || text.includes(query)) &&
        (statusFilter === "todos" || String(Number(item.estatus)) === statusFilter);
    });
  }, [grupos, search, statusFilter]);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setErrors({});
  }

  async function reload() {
    const response = await fetch("/api/catalogos/grupos", { cache: "no-store" });
    const result = (await response.json()) as ApiResponse;
    if (!response.ok) throw new Error(result.msg ?? "No se pudo actualizar la lista de grupos.");
    setGrupos(result.data ?? []);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/catalogos/grupos/${editingId}` : "/api/catalogos/grupos",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            semestre: Number(form.semestre),
            id_carrera: Number(form.id_carrera),
            id_modalidad: Number(form.id_modalidad),
            id_turno: Number(form.id_turno),
            estatus: Number(form.estatus),
          }),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar el grupo.");
        return;
      }
      await reload();
      resetForm();
      setMessage(result.msg ?? "Grupo guardado correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al guardar.");
    } finally {
      setIsSaving(false);
    }
  }

  function edit(item: Grupo) {
    setEditingId(item.id_grupo);
    setForm({
      grupo: item.grupo,
      semestre: String(item.semestre),
      id_carrera: String(item.id_carrera),
      id_modalidad: String(item.id_modalidad),
      id_turno: String(item.id_turno),
      estatus: item.estatus ? "1" : "0",
    });
    setErrors({});
    setMessage("");
    document.getElementById("grupo-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function deactivate(item: Grupo) {
    if (!window.confirm(`¿Deseas desactivar el grupo ${item.grupo}?`)) return;
    try {
      const response = await fetch(`/api/catalogos/grupos/${item.id_grupo}`, { method: "DELETE" });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) throw new Error(result.msg ?? "No se pudo desactivar el grupo.");
      await reload();
      setMessage(result.msg ?? "Grupo desactivado correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error.");
    }
  }

  function exportCsv() {
    const rows = [
      ["Grupo", "Semestre", "Carrera", "Modalidad", "Turno", "Estatus"],
      ...visible.map((item) => [
        item.grupo,
        String(item.semestre),
        item.carrera.clave ? `${item.carrera.nombre} (${item.carrera.clave})` : item.carrera.nombre,
        item.modalidad.nombre,
        `${item.turno.clave} - ${item.turno.nombre}`,
        item.estatus ? "ACTIVO" : "INACTIVO",
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-grupos.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const fields: { key: "id_carrera" | "id_modalidad" | "id_turno"; label: string; options: Option[] }[] = [
    { key: "id_carrera", label: "Carrera", options: carreras },
    { key: "id_modalidad", label: "Modalidad", options: modalidades },
    { key: "id_turno", label: "Turno", options: turnos },
  ];

  return (
    <>
      <div className="page-heading"><div><h1>Catálogo de Grupos</h1><p className="muted">Administra grupos académicos por carrera, modalidad, turno y semestre.</p></div></div>
      {message && <div className="alert" role="status">{message}</div>}
      <section className="card" id="grupo-form"><div className="card-body">
        <h2>{editingId ? "Editar grupo" : "Nuevo grupo"}</h2>
        <form onSubmit={save}><div className="form-grid">
          <div className="field"><label htmlFor="grupo-nombre">Grupo *</label><input id="grupo-nombre" maxLength={30} onChange={(event) => setForm({ ...form, grupo: event.target.value })} required value={form.grupo} />{errors.grupo && <span className="field-error">{errors.grupo}</span>}</div>
          <div className="field"><label htmlFor="grupo-semestre">Semestre *</label><input id="grupo-semestre" max={12} min={1} onChange={(event) => setForm({ ...form, semestre: event.target.value })} required type="number" value={form.semestre} />{errors.semestre && <span className="field-error">{errors.semestre}</span>}</div>
          {fields.map((field) => <div className="field" key={field.key}><label htmlFor={`grupo-${field.key}`}>{field.label} *</label><select id={`grupo-${field.key}`} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} required value={form[field.key]}><option value="">Selecciona</option>{field.options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select>{errors[field.key] && <span className="field-error">{errors[field.key]}</span>}</div>)}
          <div className="field"><label htmlFor="grupo-estatus">Estatus</label><select id="grupo-estatus" onChange={(event) => setForm({ ...form, estatus: event.target.value })} value={form.estatus}><option value="1">ACTIVO</option><option value="0">INACTIVO</option></select></div>
        </div><div className="form-actions" style={{ marginTop: "1rem" }}><button className="button button-primary" disabled={isSaving} type="submit">{isSaving ? "Guardando…" : "Guardar"}</button>{editingId !== null && <button className="button button-secondary" onClick={resetForm} type="button">Cancelar edición</button>}</div></form>
      </div></section>
      <section className="card" style={{ marginTop: "1rem" }}><div className="card-body">
        <div className="toolbar"><input aria-label="Buscar grupos" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar grupo, carrera, turno…" value={search} /><select aria-label="Filtrar por estatus" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="todos">Todos los estatus</option><option value="1">ACTIVO</option><option value="0">INACTIVO</option></select><button className="button button-secondary" onClick={exportCsv} type="button">Exportar CSV ({visible.length})</button></div>
        <div className="table-wrap"><table><thead><tr><th>Grupo</th><th>Semestre</th><th>Carrera</th><th>Modalidad</th><th>Turno</th><th>Estatus</th><th>Acciones</th></tr></thead><tbody>
          {visible.map((item) => <tr key={item.id_grupo}><td>{item.grupo}</td><td>{item.semestre}</td><td>{item.carrera.nombre}{item.carrera.clave ? ` (${item.carrera.clave})` : ""}</td><td>{item.modalidad.nombre}</td><td>{item.turno.clave} - {item.turno.nombre}</td><td><span className={`badge ${item.estatus ? "badge-success" : ""}`}>{item.estatus ? "ACTIVO" : "INACTIVO"}</span></td><td><div className="row-actions"><button className="button button-secondary button-small" onClick={() => edit(item)} type="button">Editar</button>{item.estatus && <button className="button button-danger button-small" onClick={() => void deactivate(item)} type="button">Desactivar</button>}</div></td></tr>)}
          {visible.length === 0 && <tr><td className="empty-state" colSpan={7}>No hay grupos que coincidan con la búsqueda.</td></tr>}
        </tbody></table></div>
      </div></section>
    </>
  );
}
