"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type Plaza = {
  id_plaza_docente: number;
  cve_cateogria: string;
  nombre: string;
  hrs_base: string;
  hrs_min_frente_grupo_base: string;
  hrs_max_frente_grupo_base: string;
  hrs_min_descarga: string;
  hrs_max_descarga: string;
};
type FormData = Omit<Plaza, "id_plaza_docente">;
type ApiResponse = { ok?: boolean; msg?: string; data?: Plaza[]; errors?: Record<string, string> };
const emptyForm: FormData = {
  cve_cateogria: "",
  nombre: "",
  hrs_base: "",
  hrs_min_frente_grupo_base: "",
  hrs_max_frente_grupo_base: "",
  hrs_min_descarga: "",
  hrs_max_descarga: "",
};
const hoursFields: { key: keyof FormData; label: string }[] = [
  { key: "hrs_base", label: "Horas base" },
  { key: "hrs_min_frente_grupo_base", label: "Horas mínimas frente a grupo" },
  { key: "hrs_max_frente_grupo_base", label: "Horas máximas frente a grupo" },
  { key: "hrs_min_descarga", label: "Horas mínimas de descarga" },
  { key: "hrs_max_descarga", label: "Horas máximas de descarga" },
];

export default function PlazasDocentesManager({ initialPlazas }: { initialPlazas: Plaza[] }) {
  const [plazas, setPlazas] = useState(initialPlazas);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return plazas.filter((plaza) =>
      `${plaza.cve_cateogria} ${plaza.nombre} ${plaza.hrs_base} ${plaza.hrs_min_frente_grupo_base} ${plaza.hrs_max_frente_grupo_base} ${plaza.hrs_min_descarga} ${plaza.hrs_max_descarga}`
        .toLocaleLowerCase("es").includes(query),
    );
  }, [plazas, search]);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setErrors({});
  }

  async function reload() {
    const response = await fetch("/api/catalogos/plazas-docentes", { cache: "no-store" });
    const result = (await response.json()) as ApiResponse;
    if (!response.ok) throw new Error(result.msg ?? "No se pudo actualizar la lista de plazas.");
    setPlazas(result.data ?? []);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/catalogos/plazas-docentes/${editingId}` : "/api/catalogos/plazas-docentes",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar la plaza docente.");
        return;
      }
      await reload();
      resetForm();
      setMessage(result.msg ?? "Plaza docente guardada correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al guardar.");
    } finally {
      setIsSaving(false);
    }
  }

  function edit(plaza: Plaza) {
    setEditingId(plaza.id_plaza_docente);
    setForm({
      cve_cateogria: plaza.cve_cateogria,
      nombre: plaza.nombre,
      hrs_base: plaza.hrs_base,
      hrs_min_frente_grupo_base: plaza.hrs_min_frente_grupo_base,
      hrs_max_frente_grupo_base: plaza.hrs_max_frente_grupo_base,
      hrs_min_descarga: plaza.hrs_min_descarga,
      hrs_max_descarga: plaza.hrs_max_descarga,
    });
    setErrors({});
    setMessage("");
    document.getElementById("plaza-docente-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function remove(plaza: Plaza) {
    if (!window.confirm(`¿Eliminar la plaza ${plaza.cve_cateogria} - ${plaza.nombre}?`)) return;
    try {
      const response = await fetch(`/api/catalogos/plazas-docentes/${plaza.id_plaza_docente}`, { method: "DELETE" });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) throw new Error(result.msg ?? "No se pudo eliminar la plaza docente.");
      await reload();
      setMessage(result.msg ?? "Plaza docente eliminada correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al eliminar.");
    }
  }

  function exportCsv() {
    const rows = [
      ["Clave categoría", "Nombre", "Horas base", "Mínimo frente a grupo", "Máximo frente a grupo", "Mínimo descarga", "Máximo descarga"],
      ...visible.map((plaza) => [
        plaza.cve_cateogria,
        plaza.nombre,
        plaza.hrs_base,
        plaza.hrs_min_frente_grupo_base,
        plaza.hrs_max_frente_grupo_base,
        plaza.hrs_min_descarga,
        plaza.hrs_max_descarga,
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-plazas-docentes.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading"><div><h1>Plazas docentes</h1><p className="muted">Define categorías y límites de horas frente a grupo y descarga.</p></div></div>
      {message && <div className="alert" role="status">{message}</div>}
      <section className="card" id="plaza-docente-form"><div className="card-body">
        <h2>{editingId ? "Editar plaza docente" : "Nueva plaza docente"}</h2>
        <form onSubmit={save}><div className="form-grid">
          <div className="field"><label htmlFor="plaza-clave">Clave de categoría *</label><input id="plaza-clave" maxLength={6} onChange={(event) => setForm({ ...form, cve_cateogria: event.target.value })} required value={form.cve_cateogria} />{errors.cve_cateogria && <span className="field-error">{errors.cve_cateogria}</span>}</div>
          <div className="field"><label htmlFor="plaza-nombre">Nombre *</label><input id="plaza-nombre" maxLength={150} onChange={(event) => setForm({ ...form, nombre: event.target.value })} required value={form.nombre} />{errors.nombre && <span className="field-error">{errors.nombre}</span>}</div>
          {hoursFields.map((field) => <div className="field" key={field.key}><label htmlFor={`plaza-${field.key}`}>{field.label} *</label><input id={`plaza-${field.key}`} max="40" min="0" onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} required step="0.01" type="number" value={form[field.key]} />{errors[field.key] && <span className="field-error">{errors[field.key]}</span>}</div>)}
        </div><div className="form-actions" style={{ marginTop: "1rem" }}><button className="button button-primary" disabled={isSaving} type="submit">{isSaving ? "Guardando…" : "Guardar"}</button>{editingId !== null && <button className="button button-secondary" onClick={resetForm} type="button">Cancelar edición</button>}</div></form>
      </div></section>
      <section className="card" style={{ marginTop: "1rem" }}><div className="card-body">
        <div className="toolbar"><input aria-label="Buscar plazas" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar clave o nombre" value={search} /><button className="button button-secondary" onClick={exportCsv} type="button">Exportar CSV ({visible.length})</button></div>
        <div className="table-wrap"><table><thead><tr><th>Clave categoría</th><th>Nombre</th><th>Horas base</th><th>Mín. frente</th><th>Máx. frente</th><th>Mín. descarga</th><th>Máx. descarga</th><th>Acciones</th></tr></thead><tbody>
          {visible.map((plaza) => <tr key={plaza.id_plaza_docente}><td>{plaza.cve_cateogria}</td><td>{plaza.nombre}</td><td>{plaza.hrs_base}</td><td>{plaza.hrs_min_frente_grupo_base}</td><td>{plaza.hrs_max_frente_grupo_base}</td><td>{plaza.hrs_min_descarga}</td><td>{plaza.hrs_max_descarga}</td><td><div className="row-actions"><button className="button button-secondary button-small" onClick={() => edit(plaza)} type="button">Editar</button><button className="button button-danger button-small" onClick={() => void remove(plaza)} type="button">Eliminar</button></div></td></tr>)}
          {visible.length === 0 && <tr><td className="empty-state" colSpan={8}>No hay plazas que coincidan con la búsqueda.</td></tr>}
        </tbody></table></div>
      </div></section>
    </>
  );
}
