"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type Aula = {
  id_aula: number;
  id_tipo_aula: number | null;
  tipoAula: { nombre: string } | null;
  clave: string;
  nombre: string | null;
  capacidad: number | null;
  edificio: string | null;
  piso: string | null;
  estatus: number;
};

type TipoAula = {
  id_tipo_aula: number;
  nombre: string;
};

type ApiResponse = {
  ok?: boolean;
  msg?: string;
  data?: Aula[] | Aula;
  errors?: Record<string, string>;
  detalles?: Record<string, number>;
};

type FormFields = {
  clave: string;
  nombre: string;
  id_tipo_aula: string;
  capacidad: string;
  edificio: string;
  piso: string;
  estatus: string;
};

const emptyForm: FormFields = {
  clave: "",
  nombre: "",
  id_tipo_aula: "",
  capacidad: "",
  edificio: "",
  piso: "",
  estatus: "1",
};

export default function AulasManager({
  initialAulas,
  tipos,
}: {
  initialAulas: Aula[];
  tipos: TipoAula[];
}) {
  const [aulas, setAulas] = useState(initialAulas);
  const [form, setForm] = useState<FormFields>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visibleAulas = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return aulas.filter((aula) => {
      const matchesSearch =
        !query ||
        [
          aula.clave,
          aula.nombre ?? "",
          aula.tipoAula?.nombre ?? "",
          aula.capacidad?.toString() ?? "",
          aula.edificio ?? "",
          aula.piso ?? "",
        ].some((value) => value.toLocaleLowerCase("es").includes(query));
      const matchesStatus =
        statusFilter === "todos" || String(aula.estatus) === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [aulas, search, statusFilter]);

  function startCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setErrors({});
    setMessage("");
  }

  function startEdit(aula: Aula) {
    setEditingId(aula.id_aula);
    setForm({
      clave: aula.clave,
      nombre: aula.nombre ?? "",
      id_tipo_aula: aula.id_tipo_aula?.toString() ?? "",
      capacidad: aula.capacidad?.toString() ?? "",
      edificio: aula.edificio ?? "",
      piso: aula.piso ?? "",
      estatus: String(aula.estatus),
    });
    setErrors({});
    setMessage("");
    document.getElementById("aula-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function reloadAulas() {
    const response = await fetch("/api/catalogos/aulas", { cache: "no-store" });
    if (!response.ok) throw new Error("No se pudo actualizar la lista de aulas.");
    const result = (await response.json()) as { data: Aula[] };
    setAulas(result.data);
  }

  async function saveAula(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);

    try {
      const response = await fetch(
        editingId ? `/api/catalogos/aulas/${editingId}` : "/api/catalogos/aulas",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            id_tipo_aula: form.id_tipo_aula || null,
            capacidad: form.capacidad || null,
            estatus: Number(form.estatus),
          }),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar el aula.");
        return;
      }

      await reloadAulas();
      setForm(emptyForm);
      setEditingId(null);
      setMessage(result.msg ?? "Aula guardada correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ocurrió un error al guardar el aula.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function deactivateAula(aula: Aula) {
    if (
      !window.confirm(
        `¿Deseas dar de baja el aula ${aula.clave}? Se conservará como INACTIVA.`,
      )
    ) {
      return;
    }

    setMessage("");
    try {
      const response = await fetch(`/api/catalogos/aulas/${aula.id_aula}`, {
        method: "DELETE",
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        const details = Object.entries(result.detalles ?? {})
          .map(([source, count]) => `${source}: ${count}`)
          .join(" · ");
        setMessage([result.msg, details].filter(Boolean).join(" "));
        return;
      }
      await reloadAulas();
      setMessage(result.msg ?? "Aula dada de baja correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ocurrió un error al dar de baja el aula.",
      );
    }
  }

  function exportCsv() {
    const columns = ["Clave", "Nombre", "Tipo", "Capacidad", "Edificio", "Piso", "Estatus"];
    const rows = visibleAulas.map((aula) => [
      aula.clave,
      aula.nombre ?? "",
      aula.tipoAula?.nombre ?? "",
      aula.capacidad?.toString() ?? "",
      aula.edificio ?? "",
      aula.piso ?? "",
      aula.estatus === 1 ? "ACTIVO" : "INACTIVO",
    ]);
    const csv = [columns, ...rows]
      .map((row) => row.map(encodeCsvCell).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-aulas.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Catálogo de Aulas</h1>
          <p className="muted">Gestión con búsqueda, exportación y baja lógica.</p>
        </div>
        <button className="button button-primary" onClick={startCreate} type="button">
          + Nueva aula
        </button>
      </div>

      {message && (
        <div className="alert" role="status">
          {message}
        </div>
      )}

      <section className="card" id="aula-form" aria-label="Formulario de aula">
        <div className="card-body">
          <h2>{editingId ? "Editar aula" : "Nueva aula"}</h2>
          <form onSubmit={saveAula}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="clave">Clave *</label>
                <input
                  autoComplete="off"
                  id="clave"
                  maxLength={30}
                  onChange={(event) =>
                    setForm({ ...form, clave: event.target.value })
                  }
                  required
                  value={form.clave}
                />
                {errors.clave && <span className="field-error">{errors.clave}</span>}
              </div>
              <div className="field">
                <label htmlFor="nombre">Nombre *</label>
                <input
                  id="nombre"
                  maxLength={120}
                  onChange={(event) =>
                    setForm({ ...form, nombre: event.target.value })
                  }
                  required
                  value={form.nombre}
                />
                {errors.nombre && <span className="field-error">{errors.nombre}</span>}
              </div>
              <div className="field">
                <label htmlFor="tipo">Tipo de aula {form.estatus === "1" ? "*" : ""}</label>
                <select
                  id="tipo"
                  onChange={(event) =>
                    setForm({ ...form, id_tipo_aula: event.target.value })
                  }
                  required={form.estatus === "1"}
                  value={form.id_tipo_aula}
                >
                  <option value="">Selecciona un tipo</option>
                  {tipos.map((tipo) => (
                    <option key={tipo.id_tipo_aula} value={tipo.id_tipo_aula}>
                      {tipo.nombre}
                    </option>
                  ))}
                </select>
                {errors.id_tipo_aula && (
                  <span className="field-error">{errors.id_tipo_aula}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="capacidad">Capacidad</label>
                <input
                  id="capacidad"
                  min={1}
                  onChange={(event) =>
                    setForm({ ...form, capacidad: event.target.value })
                  }
                  step={1}
                  type="number"
                  value={form.capacidad}
                />
                {errors.capacidad && (
                  <span className="field-error">{errors.capacidad}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="edificio">Edificio</label>
                <input
                  id="edificio"
                  maxLength={120}
                  onChange={(event) =>
                    setForm({ ...form, edificio: event.target.value })
                  }
                  value={form.edificio}
                />
                {errors.edificio && (
                  <span className="field-error">{errors.edificio}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="piso">Piso</label>
                <input
                  id="piso"
                  maxLength={30}
                  onChange={(event) =>
                    setForm({ ...form, piso: event.target.value })
                  }
                  value={form.piso}
                />
                {errors.piso && <span className="field-error">{errors.piso}</span>}
              </div>
              <div className="field">
                <label htmlFor="estatus">Estatus</label>
                <select
                  id="estatus"
                  onChange={(event) =>
                    setForm({ ...form, estatus: event.target.value })
                  }
                  value={form.estatus}
                >
                  <option value="1">ACTIVO</option>
                  <option value="0">INACTIVO</option>
                </select>
                {errors.estatus && (
                  <span className="field-error">{errors.estatus}</span>
                )}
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
                  onClick={startCreate}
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
              aria-label="Buscar aulas"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar clave, nombre, tipo, edificio…"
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
              Exportar CSV ({visibleAulas.length})
            </button>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Clave</th>
                  <th>Nombre</th>
                  <th>Tipo</th>
                  <th>Capacidad</th>
                  <th>Edificio</th>
                  <th>Piso</th>
                  <th>Estatus</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibleAulas.map((aula) => (
                  <tr key={aula.id_aula}>
                    <td>{aula.clave}</td>
                    <td>{aula.nombre}</td>
                    <td>{aula.tipoAula?.nombre ?? ""}</td>
                    <td>{aula.capacidad ?? ""}</td>
                    <td>{aula.edificio ?? ""}</td>
                    <td>{aula.piso ?? ""}</td>
                    <td>
                      <span
                        className={`badge ${aula.estatus === 1 ? "badge-success" : ""}`}
                      >
                        {aula.estatus === 1 ? "ACTIVO" : "INACTIVO"}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          aria-label={`Editar ${aula.clave}`}
                          className="button button-secondary button-small"
                          onClick={() => startEdit(aula)}
                          type="button"
                        >
                          Editar
                        </button>
                        {aula.estatus === 1 && (
                          <button
                            aria-label={`Dar de baja ${aula.clave}`}
                            className="button button-danger button-small"
                            onClick={() => void deactivateAula(aula)}
                            type="button"
                          >
                            Dar de baja
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleAulas.length === 0 && (
                  <tr>
                    <td className="empty-state" colSpan={8}>
                      No hay aulas que coincidan con la búsqueda.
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
