"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type Zona = {
  id_zp: number;
  ur: string | null;
  descripcion: string;
  subunidad: string;
  programa: string;
  estatus: boolean;
};
type FormData = {
  id_zp: string;
  ur: string;
  descripcion: string;
  subunidad: string;
  programa: string;
  estatus: string;
};
type ApiResponse = { ok?: boolean; msg?: string; data?: Zona[]; errors?: Record<string, string> };
const emptyForm: FormData = {
  id_zp: "",
  ur: "",
  descripcion: "",
  subunidad: "",
  programa: "",
  estatus: "1",
};

export default function ZonasPagadorasManager({ initialZonas }: { initialZonas: Zona[] }) {
  const [zonas, setZonas] = useState(initialZonas);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return zonas.filter((zona) => {
      const text = `${zona.id_zp} ${zona.ur ?? ""} ${zona.descripcion} ${zona.subunidad} ${zona.programa}`.toLocaleLowerCase("es");
      return (!query || text.includes(query)) &&
        (statusFilter === "todos" || String(Number(zona.estatus)) === statusFilter);
    });
  }, [zonas, search, statusFilter]);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setErrors({});
  }

  async function reload() {
    const response = await fetch("/api/catalogos/zonas-pagadoras", { cache: "no-store" });
    const result = (await response.json()) as ApiResponse;
    if (!response.ok) throw new Error(result.msg ?? "No se pudo actualizar la lista de zonas pagadoras.");
    setZonas(result.data ?? []);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/catalogos/zonas-pagadoras/${editingId}` : "/api/catalogos/zonas-pagadoras",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, id_zp: Number(form.id_zp), estatus: Number(form.estatus) }),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar la zona pagadora.");
        return;
      }
      await reload();
      resetForm();
      setMessage(result.msg ?? "Zona pagadora guardada correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al guardar.");
    } finally {
      setIsSaving(false);
    }
  }

  function edit(zona: Zona) {
    setEditingId(zona.id_zp);
    setForm({
      id_zp: String(zona.id_zp),
      ur: zona.ur ?? "",
      descripcion: zona.descripcion,
      subunidad: zona.subunidad,
      programa: zona.programa,
      estatus: zona.estatus ? "1" : "0",
    });
    setErrors({});
    setMessage("");
    document.getElementById("zona-pagadora-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function remove(zona: Zona) {
    if (!window.confirm(`¿Eliminar la zona pagadora ${zona.id_zp} - ${zona.descripcion}?`)) return;
    try {
      const response = await fetch(`/api/catalogos/zonas-pagadoras/${zona.id_zp}`, { method: "DELETE" });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) throw new Error(result.msg ?? "No se pudo eliminar la zona pagadora.");
      await reload();
      setMessage(result.msg ?? "Zona pagadora eliminada correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al eliminar.");
    }
  }

  function exportCsv() {
    const rows = [
      ["ID ZP", "UR", "Descripción", "Subunidad", "Programa", "Estatus"],
      ...visible.map((zona) => [
        String(zona.id_zp),
        zona.ur ?? "",
        zona.descripcion,
        zona.subunidad,
        zona.programa,
        zona.estatus ? "ACTIVO" : "INACTIVO",
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-zonas-pagadoras.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading"><div><h1>Zonas pagadoras</h1><p className="muted">Administra zonas y sus códigos de unidad, subunidad y programa.</p></div></div>
      {message && <div className="alert" role="status">{message}</div>}
      <section className="card" id="zona-pagadora-form"><div className="card-body">
        <h2>{editingId ? "Editar zona pagadora" : "Nueva zona pagadora"}</h2>
        <form onSubmit={save}><div className="form-grid">
          <div className="field"><label htmlFor="zona-id">ID ZP *</label><input disabled={editingId !== null} id="zona-id" min={1} onChange={(event) => setForm({ ...form, id_zp: event.target.value })} required type="number" value={form.id_zp} />{errors.id_zp && <span className="field-error">{errors.id_zp}</span>}</div>
          <div className="field"><label htmlFor="zona-ur">UR</label><input id="zona-ur" maxLength={7} onChange={(event) => setForm({ ...form, ur: event.target.value })} value={form.ur} />{errors.ur && <span className="field-error">{errors.ur}</span>}</div>
          <div className="field"><label htmlFor="zona-descripcion">Descripción *</label><input id="zona-descripcion" maxLength={150} onChange={(event) => setForm({ ...form, descripcion: event.target.value })} required value={form.descripcion} />{errors.descripcion && <span className="field-error">{errors.descripcion}</span>}</div>
          <div className="field"><label htmlFor="zona-subunidad">Subunidad *</label><input id="zona-subunidad" maxLength={2} onChange={(event) => setForm({ ...form, subunidad: event.target.value })} required value={form.subunidad} />{errors.subunidad && <span className="field-error">{errors.subunidad}</span>}</div>
          <div className="field"><label htmlFor="zona-programa">Programa *</label><input id="zona-programa" maxLength={2} onChange={(event) => setForm({ ...form, programa: event.target.value })} required value={form.programa} />{errors.programa && <span className="field-error">{errors.programa}</span>}</div>
          <div className="field"><label htmlFor="zona-estatus">Estatus</label><select id="zona-estatus" onChange={(event) => setForm({ ...form, estatus: event.target.value })} value={form.estatus}><option value="1">ACTIVO</option><option value="0">INACTIVO</option></select>{errors.estatus && <span className="field-error">{errors.estatus}</span>}</div>
        </div><div className="form-actions" style={{ marginTop: "1rem" }}><button className="button button-primary" disabled={isSaving} type="submit">{isSaving ? "Guardando…" : "Guardar"}</button>{editingId !== null && <button className="button button-secondary" onClick={resetForm} type="button">Cancelar edición</button>}</div></form>
      </div></section>
      <section className="card" style={{ marginTop: "1rem" }}><div className="card-body">
        <div className="toolbar"><input aria-label="Buscar zonas pagadoras" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar ID, UR o descripción" value={search} /><select aria-label="Filtrar por estatus" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="todos">Todos los estatus</option><option value="1">ACTIVO</option><option value="0">INACTIVO</option></select><button className="button button-secondary" onClick={exportCsv} type="button">Exportar CSV ({visible.length})</button></div>
        <div className="table-wrap"><table><thead><tr><th>ID ZP</th><th>UR</th><th>Descripción</th><th>Subunidad</th><th>Programa</th><th>Estatus</th><th>Acciones</th></tr></thead><tbody>
          {visible.map((zona) => <tr key={zona.id_zp}><td>{zona.id_zp}</td><td>{zona.ur ?? ""}</td><td>{zona.descripcion}</td><td>{zona.subunidad}</td><td>{zona.programa}</td><td><span className={`badge ${zona.estatus ? "badge-success" : ""}`}>{zona.estatus ? "ACTIVO" : "INACTIVO"}</span></td><td><div className="row-actions"><button className="button button-secondary button-small" onClick={() => edit(zona)} type="button">Editar</button><button className="button button-danger button-small" onClick={() => void remove(zona)} type="button">Eliminar</button></div></td></tr>)}
          {visible.length === 0 && <tr><td className="empty-state" colSpan={7}>No hay zonas pagadoras que coincidan con la búsqueda.</td></tr>}
        </tbody></table></div>
      </div></section>
    </>
  );
}
