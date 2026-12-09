"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type Turno = {
  id_turno: number;
  clave: string;
  nombre: string;
  estatus: boolean;
};

type TurnoForm = Omit<Turno, "id_turno">;
type ApiResponse = {
  ok?: boolean;
  msg?: string;
  data?: Turno[];
  errors?: Record<string, string>;
};

const emptyForm: TurnoForm = { clave: "", nombre: "", estatus: true };

export default function TurnosManager({
  initialTurnos,
}: {
  initialTurnos: Turno[];
}) {
  const [turnos, setTurnos] = useState(initialTurnos);
  const [form, setForm] = useState<TurnoForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return turnos.filter((turno) => {
      const matchesSearch =
        !query ||
        `${turno.clave} ${turno.nombre}`.toLocaleLowerCase("es").includes(query);
      const matchesStatus =
        statusFilter === "todos" || String(Number(turno.estatus)) === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [turnos, search, statusFilter]);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setErrors({});
  }

  async function reload() {
    const response = await fetch("/api/catalogos/turnos", { cache: "no-store" });
    const result = (await response.json()) as ApiResponse;
    if (!response.ok) throw new Error(result.msg ?? "No se pudo actualizar la lista de turnos.");
    setTurnos(result.data ?? []);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/catalogos/turnos/${editingId}` : "/api/catalogos/turnos",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, estatus: form.estatus ? "1" : "0" }),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar el turno.");
        return;
      }
      await reload();
      resetForm();
      setMessage(result.msg ?? "Turno guardado correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al guardar.");
    } finally {
      setIsSaving(false);
    }
  }

  function edit(turno: Turno) {
    setEditingId(turno.id_turno);
    setForm({ clave: turno.clave, nombre: turno.nombre, estatus: turno.estatus });
    setErrors({});
    setMessage("");
    document.getElementById("turno-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function deactivate(turno: Turno) {
    if (!window.confirm(`¿Deseas desactivar el turno ${turno.clave} - ${turno.nombre}?`)) {
      return;
    }
    try {
      const response = await fetch(`/api/catalogos/turnos/${turno.id_turno}`, {
        method: "DELETE",
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) throw new Error(result.msg ?? "No se pudo desactivar el turno.");
      await reload();
      setMessage(result.msg ?? "Turno desactivado correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error.");
    }
  }

  function exportCsv() {
    const rows = [
      ["Clave", "Nombre", "Estatus"],
      ...visible.map((turno) => [
        turno.clave,
        turno.nombre,
        turno.estatus ? "ACTIVO" : "INACTIVO",
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-turnos.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Catálogo de Turnos</h1>
          <p className="muted">Administra turnos escolares (M, V, O o X).</p>
        </div>
      </div>
      {message && <div className="alert" role="status">{message}</div>}
      <section className="card" id="turno-form">
        <div className="card-body">
          <h2>{editingId ? "Editar turno" : "Nuevo turno"}</h2>
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="turno-clave">Clave *</label>
                <select
                  id="turno-clave"
                  onChange={(event) => setForm({ ...form, clave: event.target.value })}
                  required
                  value={form.clave}
                >
                  <option value="">Selecciona</option>
                  {["M", "V", "O", "X"].map((key) => (
                    <option key={key} value={key}>{key}</option>
                  ))}
                </select>
                {errors.clave && <span className="field-error">{errors.clave}</span>}
              </div>
              <div className="field">
                <label htmlFor="turno-nombre">Nombre *</label>
                <input
                  id="turno-nombre"
                  maxLength={50}
                  onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                  required
                  value={form.nombre}
                />
                {errors.nombre && <span className="field-error">{errors.nombre}</span>}
              </div>
              <div className="field">
                <label htmlFor="turno-estatus">Estatus</label>
                <select
                  id="turno-estatus"
                  onChange={(event) => setForm({ ...form, estatus: event.target.value === "1" })}
                  value={form.estatus ? "1" : "0"}
                >
                  <option value="1">ACTIVO</option>
                  <option value="0">INACTIVO</option>
                </select>
              </div>
            </div>
            <div className="form-actions" style={{ marginTop: "1rem" }}>
              <button className="button button-primary" disabled={isSaving} type="submit">
                {isSaving ? "Guardando…" : "Guardar"}
              </button>
              {editingId !== null && (
                <button className="button button-secondary" onClick={resetForm} type="button">
                  Cancelar edición
                </button>
              )}
            </div>
          </form>
        </div>
      </section>
      <section className="card" style={{ marginTop: "1rem" }}>
        <div className="card-body">
          <div className="toolbar">
            <input aria-label="Buscar turnos" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar clave o nombre" value={search} />
            <select aria-label="Filtrar por estatus" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
              <option value="todos">Todos los estatus</option><option value="1">ACTIVO</option><option value="0">INACTIVO</option>
            </select>
            <button className="button button-secondary" onClick={exportCsv} type="button">Exportar CSV ({visible.length})</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Clave</th><th>Nombre</th><th>Estatus</th><th>Acciones</th></tr></thead>
              <tbody>
                {visible.map((turno) => (
                  <tr key={turno.id_turno}>
                    <td>{turno.clave}</td><td>{turno.nombre}</td>
                    <td><span className={`badge ${turno.estatus ? "badge-success" : ""}`}>{turno.estatus ? "ACTIVO" : "INACTIVO"}</span></td>
                    <td><div className="row-actions">
                      <button className="button button-secondary button-small" onClick={() => edit(turno)} type="button">Editar</button>
                      {turno.estatus && <button className="button button-danger button-small" onClick={() => void deactivate(turno)} type="button">Desactivar</button>}
                    </div></td>
                  </tr>
                ))}
                {visible.length === 0 && <tr><td className="empty-state" colSpan={4}>No hay turnos que coincidan con la búsqueda.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
