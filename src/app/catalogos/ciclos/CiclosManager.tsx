"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type Ciclo = {
  id_ciclo: number;
  nombre: string;
  fecha_inicio: string;
  fecha_fin: string;
  vigente: boolean;
  estatus: boolean;
};

type CicloForm = Omit<Ciclo, "id_ciclo">;

type ApiResponse = {
  ok?: boolean;
  code?: string;
  msg?: string;
  data?: Ciclo[];
  errors?: Record<string, string>;
};

const emptyForm: CicloForm = {
  nombre: "",
  fecha_inicio: "",
  fecha_fin: "",
  vigente: false,
  estatus: true,
};

export default function CiclosManager({
  initialCiclos,
}: {
  initialCiclos: Ciclo[];
}) {
  const [ciclos, setCiclos] = useState(initialCiclos);
  const [form, setForm] = useState<CicloForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visibleCiclos = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return ciclos.filter((ciclo) => {
      const matchesSearch = !query || ciclo.nombre.toLocaleLowerCase("es").includes(query);
      const matchesStatus =
        statusFilter === "todos" || String(Number(ciclo.estatus)) === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [ciclos, search, statusFilter]);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setErrors({});
  }

  async function reload() {
    const response = await fetch("/api/catalogos/ciclos", { cache: "no-store" });
    const result = (await response.json()) as ApiResponse;
    if (!response.ok) throw new Error(result.msg ?? "No se pudo actualizar la lista de ciclos.");
    setCiclos(result.data ?? []);
  }

  async function sendForm(forceSwitch: boolean) {
    const response = await fetch(
      editingId ? `/api/catalogos/ciclos/${editingId}` : "/api/catalogos/ciclos",
      {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, force_switch_vigente: forceSwitch }),
      },
    );
    return (await response.json()) as ApiResponse;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      let result = await sendForm(false);
      if (result.code === "VIGENTE_CONFLICT") {
        if (!window.confirm(`${result.msg}\n\n¿Deseas reemplazarlo?`)) {
          setMessage(result.msg ?? "Se conservó el ciclo vigente actual.");
          return;
        }
        result = await sendForm(true);
      }

      if (!result.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar el ciclo.");
        return;
      }
      await reload();
      resetForm();
      setMessage(result.msg ?? "Ciclo guardado correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ocurrió un error al guardar el ciclo.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function startEdit(ciclo: Ciclo) {
    setEditingId(ciclo.id_ciclo);
    setForm({
      nombre: ciclo.nombre,
      fecha_inicio: ciclo.fecha_inicio.slice(0, 10),
      fecha_fin: ciclo.fecha_fin.slice(0, 10),
      vigente: ciclo.vigente,
      estatus: ciclo.estatus,
    });
    setErrors({});
    setMessage("");
    document.getElementById("ciclo-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function deleteCiclo(ciclo: Ciclo) {
    if (ciclo.estatus) {
      setMessage("Desactiva el ciclo antes de eliminarlo.");
      return;
    }
    if (!window.confirm(`¿Deseas eliminar el ciclo ${ciclo.nombre}?`)) return;
    setMessage("");
    try {
      const response = await fetch(`/api/catalogos/ciclos/${ciclo.id_ciclo}`, {
        method: "DELETE",
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setMessage(result.msg ?? "No se pudo eliminar el ciclo.");
        return;
      }
      await reload();
      setMessage(result.msg ?? "Ciclo eliminado correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ocurrió un error al eliminar el ciclo.",
      );
    }
  }

  function exportCsv() {
    const rows = [
      ["Nombre", "Fecha inicio", "Fecha fin", "Vigente", "Estatus"],
      ...visibleCiclos.map((ciclo) => [
        ciclo.nombre,
        ciclo.fecha_inicio.slice(0, 10),
        ciclo.fecha_fin.slice(0, 10),
        ciclo.vigente ? "SÍ" : "NO",
        ciclo.estatus ? "ACTIVO" : "INACTIVO",
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-ciclos.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Catálogo de Ciclos</h1>
          <p className="muted">Administra periodos académicos y ciclo vigente.</p>
        </div>
      </div>

      {message && (
        <div className="alert" role="status">
          {message}
        </div>
      )}

      <section className="card" id="ciclo-form">
        <div className="card-body">
          <h2>{editingId ? "Editar ciclo" : "Nuevo ciclo"}</h2>
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="ciclo-nombre">Nombre *</label>
                <input
                  id="ciclo-nombre"
                  maxLength={10}
                  onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                  required
                  value={form.nombre}
                />
                {errors.nombre && (
                  <span className="field-error">{errors.nombre}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="ciclo-inicio">Fecha de inicio *</label>
                <input
                  id="ciclo-inicio"
                  onChange={(event) =>
                    setForm({ ...form, fecha_inicio: event.target.value })
                  }
                  required
                  type="date"
                  value={form.fecha_inicio}
                />
                {errors.fecha_inicio && (
                  <span className="field-error">{errors.fecha_inicio}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="ciclo-fin">Fecha de fin *</label>
                <input
                  id="ciclo-fin"
                  onChange={(event) =>
                    setForm({ ...form, fecha_fin: event.target.value })
                  }
                  required
                  type="date"
                  value={form.fecha_fin}
                />
                {errors.fecha_fin && (
                  <span className="field-error">{errors.fecha_fin}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="ciclo-vigente">Ciclo vigente</label>
                <select
                  id="ciclo-vigente"
                  onChange={(event) =>
                    setForm({ ...form, vigente: event.target.value === "1" })
                  }
                  value={form.vigente ? "1" : "0"}
                >
                  <option value="0">NO</option>
                  <option value="1">SÍ</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="ciclo-estatus">Estatus</label>
                <select
                  id="ciclo-estatus"
                  onChange={(event) =>
                    setForm({ ...form, estatus: event.target.value === "1" })
                  }
                  value={form.estatus ? "1" : "0"}
                >
                  <option value="1">ACTIVO</option>
                  <option value="0">INACTIVO</option>
                </select>
              </div>
            </div>
            {errors.form && <p className="field-error">{errors.form}</p>}
            <div className="form-actions" style={{ marginTop: "1rem" }}>
              <button className="button button-primary" disabled={isSaving} type="submit">
                {isSaving ? "Guardando…" : "Guardar"}
              </button>
              {editingId !== null && (
                <button
                  className="button button-secondary"
                  onClick={resetForm}
                  type="button"
                >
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
            <input
              aria-label="Buscar ciclos"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre"
              type="search"
              value={search}
            />
            <select
              aria-label="Filtrar por estatus"
              onChange={(event) => setStatusFilter(event.target.value)}
              value={statusFilter}
            >
              <option value="todos">Todos los estatus</option>
              <option value="1">ACTIVO</option>
              <option value="0">INACTIVO</option>
            </select>
            <button className="button button-secondary" onClick={exportCsv} type="button">
              Exportar CSV ({visibleCiclos.length})
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Inicio</th>
                  <th>Fin</th>
                  <th>Vigente</th>
                  <th>Estatus</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibleCiclos.map((ciclo) => (
                  <tr key={ciclo.id_ciclo}>
                    <td>{ciclo.nombre}</td>
                    <td>{ciclo.fecha_inicio.slice(0, 10)}</td>
                    <td>{ciclo.fecha_fin.slice(0, 10)}</td>
                    <td>{ciclo.vigente ? "SÍ" : "NO"}</td>
                    <td>
                      <span className={`badge ${ciclo.estatus ? "badge-success" : ""}`}>
                        {ciclo.estatus ? "ACTIVO" : "INACTIVO"}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="button button-secondary button-small"
                          onClick={() => startEdit(ciclo)}
                          type="button"
                        >
                          Editar
                        </button>
                        {!ciclo.estatus && (
                          <button
                            className="button button-danger button-small"
                            onClick={() => void deleteCiclo(ciclo)}
                            type="button"
                          >
                            Eliminar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleCiclos.length === 0 && (
                  <tr>
                    <td className="empty-state" colSpan={6}>
                      No hay ciclos que coincidan con la búsqueda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
