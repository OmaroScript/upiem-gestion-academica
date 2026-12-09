"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type Plan = {
  id_plan: number;
  id_carrera: number;
  carrera: { clave: string | null; nombre: string };
  clave: string | null;
  nombre: string;
  version: string | null;
  vigente_desde: string;
  vigente_hasta: string;
  estatus: boolean;
};
type Carrera = { id_carrera: number; clave: string | null; nombre: string };
type PlanForm = {
  id_carrera: string;
  clave: string;
  nombre: string;
  version: string;
  vigente_desde: string;
  vigente_hasta: string;
  estatus: string;
};
type ApiResponse = { ok?: boolean; msg?: string; data?: Plan[]; errors?: Record<string, string> };
const emptyForm: PlanForm = {
  id_carrera: "",
  clave: "",
  nombre: "",
  version: "",
  vigente_desde: "",
  vigente_hasta: "",
  estatus: "1",
};

export default function PlanesManager({
  initialPlanes,
  carreras,
}: {
  initialPlanes: Plan[];
  carreras: Carrera[];
}) {
  const [planes, setPlanes] = useState(initialPlanes);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return planes.filter((plan) => {
      const text = `${plan.nombre} ${plan.clave ?? ""} ${plan.version ?? ""} ${plan.carrera.nombre} ${plan.carrera.clave ?? ""}`.toLocaleLowerCase("es");
      return (!query || text.includes(query)) &&
        (statusFilter === "todos" || String(Number(plan.estatus)) === statusFilter);
    });
  }, [planes, search, statusFilter]);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setErrors({});
  }

  async function reload() {
    const response = await fetch("/api/catalogos/planes", { cache: "no-store" });
    const result = (await response.json()) as ApiResponse;
    if (!response.ok) throw new Error(result.msg ?? "No se pudo actualizar la lista de planes.");
    setPlanes(result.data ?? []);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/catalogos/planes/${editingId}` : "/api/catalogos/planes",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, id_carrera: Number(form.id_carrera), estatus: Number(form.estatus) }),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar el plan.");
        return;
      }
      await reload();
      resetForm();
      setMessage(result.msg ?? "Plan guardado correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al guardar.");
    } finally {
      setIsSaving(false);
    }
  }

  function edit(plan: Plan) {
    setEditingId(plan.id_plan);
    setForm({
      id_carrera: String(plan.id_carrera),
      clave: plan.clave ?? "",
      nombre: plan.nombre,
      version: plan.version ?? "",
      vigente_desde: plan.vigente_desde,
      vigente_hasta: plan.vigente_hasta,
      estatus: plan.estatus ? "1" : "0",
    });
    setErrors({});
    setMessage("");
    document.getElementById("plan-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function remove(plan: Plan) {
    if (!window.confirm(`¿Eliminar el plan ${plan.nombre}?`)) return;
    try {
      const response = await fetch(`/api/catalogos/planes/${plan.id_plan}`, { method: "DELETE" });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) throw new Error(result.msg ?? "No se pudo eliminar el plan.");
      await reload();
      setMessage(result.msg ?? "Plan eliminado correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al eliminar.");
    }
  }

  function exportCsv() {
    const rows = [
      ["Carrera", "Clave", "Nombre", "Versión", "Vigente desde", "Vigente hasta", "Estatus"],
      ...visible.map((plan) => [
        plan.carrera.clave ? `${plan.carrera.nombre} (${plan.carrera.clave})` : plan.carrera.nombre,
        plan.clave ?? "",
        plan.nombre,
        plan.version ?? "",
        plan.vigente_desde,
        plan.vigente_hasta,
        plan.estatus ? "ACTIVO" : "INACTIVO",
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-planes.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading"><div><h1>Catálogo de Planes</h1><p className="muted">Administra planes de estudio asociados a las carreras.</p></div></div>
      {message && <div className="alert" role="status">{message}</div>}
      <section className="card" id="plan-form"><div className="card-body">
        <h2>{editingId ? "Editar plan" : "Nuevo plan"}</h2>
        <form onSubmit={save}><div className="form-grid">
          <div className="field"><label htmlFor="plan-carrera">Carrera *</label><select id="plan-carrera" onChange={(event) => setForm({ ...form, id_carrera: event.target.value })} required value={form.id_carrera}><option value="">Selecciona</option>{carreras.map((carrera) => <option key={carrera.id_carrera} value={carrera.id_carrera}>{carrera.nombre}{carrera.clave ? ` (${carrera.clave})` : ""}</option>)}</select>{errors.id_carrera && <span className="field-error">{errors.id_carrera}</span>}</div>
          <div className="field"><label htmlFor="plan-clave">Clave</label><input id="plan-clave" maxLength={30} onChange={(event) => setForm({ ...form, clave: event.target.value })} value={form.clave} />{errors.clave && <span className="field-error">{errors.clave}</span>}</div>
          <div className="field"><label htmlFor="plan-nombre">Nombre *</label><input id="plan-nombre" maxLength={200} onChange={(event) => setForm({ ...form, nombre: event.target.value })} required value={form.nombre} />{errors.nombre && <span className="field-error">{errors.nombre}</span>}</div>
          <div className="field"><label htmlFor="plan-version">Versión</label><input id="plan-version" maxLength={50} onChange={(event) => setForm({ ...form, version: event.target.value })} value={form.version} />{errors.version && <span className="field-error">{errors.version}</span>}</div>
          <div className="field"><label htmlFor="plan-desde">Vigente desde</label><input id="plan-desde" onChange={(event) => setForm({ ...form, vigente_desde: event.target.value })} type="date" value={form.vigente_desde} />{errors.vigente_desde && <span className="field-error">{errors.vigente_desde}</span>}</div>
          <div className="field"><label htmlFor="plan-hasta">Vigente hasta</label><input id="plan-hasta" onChange={(event) => setForm({ ...form, vigente_hasta: event.target.value })} type="date" value={form.vigente_hasta} />{errors.vigente_hasta && <span className="field-error">{errors.vigente_hasta}</span>}</div>
          <div className="field"><label htmlFor="plan-estatus">Estatus</label><select id="plan-estatus" onChange={(event) => setForm({ ...form, estatus: event.target.value })} value={form.estatus}><option value="1">ACTIVO</option><option value="0">INACTIVO</option></select></div>
        </div><div className="form-actions" style={{ marginTop: "1rem" }}><button className="button button-primary" disabled={isSaving} type="submit">{isSaving ? "Guardando…" : "Guardar"}</button>{editingId !== null && <button className="button button-secondary" onClick={resetForm} type="button">Cancelar edición</button>}</div></form>
      </div></section>
      <section className="card" style={{ marginTop: "1rem" }}><div className="card-body">
        <div className="toolbar"><input aria-label="Buscar planes" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar plan o carrera" value={search} /><select aria-label="Filtrar por estatus" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="todos">Todos los estatus</option><option value="1">ACTIVO</option><option value="0">INACTIVO</option></select><button className="button button-secondary" onClick={exportCsv} type="button">Exportar CSV ({visible.length})</button></div>
        <div className="table-wrap"><table><thead><tr><th>Carrera</th><th>Clave</th><th>Nombre</th><th>Versión</th><th>Vigencia</th><th>Estatus</th><th>Acciones</th></tr></thead><tbody>
          {visible.map((plan) => <tr key={plan.id_plan}><td>{plan.carrera.nombre}{plan.carrera.clave ? ` (${plan.carrera.clave})` : ""}</td><td>{plan.clave ?? ""}</td><td>{plan.nombre}</td><td>{plan.version ?? ""}</td><td>{plan.vigente_desde}{plan.vigente_hasta ? ` – ${plan.vigente_hasta}` : ""}</td><td><span className={`badge ${plan.estatus ? "badge-success" : ""}`}>{plan.estatus ? "ACTIVO" : "INACTIVO"}</span></td><td><div className="row-actions"><button className="button button-secondary button-small" onClick={() => edit(plan)} type="button">Editar</button><button className="button button-danger button-small" onClick={() => void remove(plan)} type="button">Eliminar</button></div></td></tr>)}
          {visible.length === 0 && <tr><td className="empty-state" colSpan={7}>No hay planes que coincidan con la búsqueda.</td></tr>}
        </tbody></table></div>
      </div></section>
    </>
  );
}
