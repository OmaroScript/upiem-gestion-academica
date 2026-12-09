"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type TurnoOption = { id_turno: number; clave: string; nombre: string };
type Rango = {
  id_turno_rango: string;
  id_turno: number;
  turno: { clave: string; nombre: string };
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  estatus: boolean;
};
type RangoForm = {
  id_turno: string;
  dia_semana: string;
  hora_inicio: string;
  hora_fin: string;
  estatus: string;
};
type ApiResponse = {
  ok?: boolean;
  msg?: string;
  data?: Rango[];
  errors?: Record<string, string>;
};
const days = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const emptyForm: RangoForm = {
  id_turno: "",
  dia_semana: "",
  hora_inicio: "",
  hora_fin: "",
  estatus: "1",
};

export default function TurnoRangoManager({
  initialRangos,
  turnos,
}: {
  initialRangos: Rango[];
  turnos: TurnoOption[];
}) {
  const [rangos, setRangos] = useState(initialRangos);
  const [form, setForm] = useState<RangoForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return rangos.filter((range) => {
      const matchesSearch =
        !query ||
        `${range.turno.clave} ${range.turno.nombre} ${days[range.dia_semana]} ${range.hora_inicio} ${range.hora_fin}`
          .toLocaleLowerCase("es")
          .includes(query);
      const matchesStatus =
        statusFilter === "todos" || String(Number(range.estatus)) === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [rangos, search, statusFilter]);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setErrors({});
  }

  async function reload() {
    const response = await fetch("/api/catalogos/turno-rango", { cache: "no-store" });
    const result = (await response.json()) as ApiResponse;
    if (!response.ok) throw new Error(result.msg ?? "No se pudo actualizar la lista de rangos.");
    setRangos(result.data ?? []);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/catalogos/turno-rango/${editingId}` : "/api/catalogos/turno-rango",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            id_turno: Number(form.id_turno),
            dia_semana: Number(form.dia_semana),
            estatus: Number(form.estatus),
          }),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar el rango.");
        return;
      }
      await reload();
      resetForm();
      setMessage(result.msg ?? "Rango guardado correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al guardar.");
    } finally {
      setIsSaving(false);
    }
  }

  function edit(range: Rango) {
    setEditingId(range.id_turno_rango);
    setForm({
      id_turno: String(range.id_turno),
      dia_semana: String(range.dia_semana),
      hora_inicio: range.hora_inicio,
      hora_fin: range.hora_fin,
      estatus: range.estatus ? "1" : "0",
    });
    setErrors({});
    setMessage("");
    document.getElementById("turno-rango-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function remove(range: Rango) {
    if (!window.confirm(`¿Deseas eliminar el rango ${days[range.dia_semana]} ${range.hora_inicio}-${range.hora_fin}?`)) return;
    try {
      const response = await fetch(`/api/catalogos/turno-rango/${range.id_turno_rango}`, { method: "DELETE" });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) throw new Error(result.msg ?? "No se pudo eliminar el rango.");
      await reload();
      setMessage(result.msg ?? "Rango eliminado correctamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error al eliminar.");
    }
  }

  function exportCsv() {
    const rows = [
      ["Turno", "Día", "Hora inicio", "Hora fin", "Estatus"],
      ...visible.map((range) => [
        `${range.turno.clave} - ${range.turno.nombre}`,
        days[range.dia_semana],
        range.hora_inicio,
        range.hora_fin,
        range.estatus ? "ACTIVO" : "INACTIVO",
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-rangos-de-turno.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading">
        <div><h1>Rango de Turno</h1><p className="muted">Configura los horarios disponibles por turno y día.</p></div>
      </div>
      {message && <div className="alert" role="status">{message}</div>}
      <section className="card" id="turno-rango-form">
        <div className="card-body">
          <h2>{editingId ? "Editar rango" : "Nuevo rango"}</h2>
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="field"><label htmlFor="rango-turno">Turno *</label>
                <select id="rango-turno" onChange={(event) => setForm({ ...form, id_turno: event.target.value })} required value={form.id_turno}>
                  <option value="">Selecciona un turno</option>
                  {turnos.map((turno) => <option key={turno.id_turno} value={turno.id_turno}>{turno.clave} - {turno.nombre}</option>)}
                </select>
                {errors.id_turno && <span className="field-error">{errors.id_turno}</span>}
              </div>
              <div className="field"><label htmlFor="rango-dia">Día *</label>
                <select id="rango-dia" onChange={(event) => setForm({ ...form, dia_semana: event.target.value })} required value={form.dia_semana}>
                  <option value="">Selecciona un día</option>
                  {days.slice(1).map((day, index) => <option key={day} value={index + 1}>{day}</option>)}
                </select>
                {errors.dia_semana && <span className="field-error">{errors.dia_semana}</span>}
              </div>
              <div className="field"><label htmlFor="rango-inicio">Hora inicio *</label>
                <input id="rango-inicio" onChange={(event) => setForm({ ...form, hora_inicio: event.target.value })} required type="time" value={form.hora_inicio} />
                {errors.hora_inicio && <span className="field-error">{errors.hora_inicio}</span>}
              </div>
              <div className="field"><label htmlFor="rango-fin">Hora fin *</label>
                <input id="rango-fin" onChange={(event) => setForm({ ...form, hora_fin: event.target.value })} required type="time" value={form.hora_fin} />
                {errors.hora_fin && <span className="field-error">{errors.hora_fin}</span>}
              </div>
              <div className="field"><label htmlFor="rango-estatus">Estatus</label>
                <select id="rango-estatus" onChange={(event) => setForm({ ...form, estatus: event.target.value })} value={form.estatus}>
                  <option value="1">ACTIVO</option><option value="0">INACTIVO</option>
                </select>
              </div>
            </div>
            <div className="form-actions" style={{ marginTop: "1rem" }}>
              <button className="button button-primary" disabled={isSaving} type="submit">{isSaving ? "Guardando…" : "Guardar"}</button>
              {editingId !== null && <button className="button button-secondary" onClick={resetForm} type="button">Cancelar edición</button>}
            </div>
          </form>
        </div>
      </section>
      <section className="card" style={{ marginTop: "1rem" }}>
        <div className="card-body">
          <div className="toolbar">
            <input aria-label="Buscar rangos" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar turno, día u hora" value={search} />
            <select aria-label="Filtrar por estatus" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
              <option value="todos">Todos los estatus</option><option value="1">ACTIVO</option><option value="0">INACTIVO</option>
            </select>
            <button className="button button-secondary" onClick={exportCsv} type="button">Exportar CSV ({visible.length})</button>
          </div>
          <div className="table-wrap">
            <table><thead><tr><th>Turno</th><th>Día</th><th>Inicio</th><th>Fin</th><th>Estatus</th><th>Acciones</th></tr></thead>
              <tbody>
                {visible.map((range) => <tr key={range.id_turno_rango}>
                  <td>{range.turno.clave} - {range.turno.nombre}</td><td>{days[range.dia_semana]}</td><td>{range.hora_inicio}</td><td>{range.hora_fin}</td>
                  <td><span className={`badge ${range.estatus ? "badge-success" : ""}`}>{range.estatus ? "ACTIVO" : "INACTIVO"}</span></td>
                  <td><div className="row-actions"><button className="button button-secondary button-small" onClick={() => edit(range)} type="button">Editar</button><button className="button button-danger button-small" onClick={() => void remove(range)} type="button">Eliminar</button></div></td>
                </tr>)}
                {visible.length === 0 && <tr><td className="empty-state" colSpan={6}>No hay rangos que coincidan con la búsqueda.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
