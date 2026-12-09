"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type TipoAula = {
  id_tipo_aula: number;
  nombre: string;
  estatus: boolean;
};

type ApiResponse = {
  ok?: boolean;
  msg?: string;
  errors?: Record<string, string>;
  detalles?: Record<string, number>;
};

export default function TiposAulaManager({
  initialTipos,
}: {
  initialTipos: TipoAula[];
}) {
  const [tipos, setTipos] = useState(initialTipos);
  const [nombre, setNombre] = useState("");
  const [estatus, setEstatus] = useState("1");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visibleTipos = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return tipos.filter((tipo) => {
      const matchesSearch = !query || tipo.nombre.toLocaleLowerCase("es").includes(query);
      const matchesStatus =
        statusFilter === "todos" || String(Number(tipo.estatus)) === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [tipos, search, statusFilter]);

  function resetForm() {
    setNombre("");
    setEstatus("1");
    setEditingId(null);
    setErrors({});
  }

  async function reloadTipos() {
    const response = await fetch("/api/catalogos/tipos-aula", { cache: "no-store" });
    if (!response.ok) throw new Error("No se pudo actualizar la lista de tipos de aula.");
    const result = (await response.json()) as { data: TipoAula[] };
    setTipos(result.data);
  }

  async function saveTipo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);

    try {
      const response = await fetch(
        editingId
          ? `/api/catalogos/tipos-aula/${editingId}`
          : "/api/catalogos/tipos-aula",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre, estatus }),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar el tipo de aula.");
        return;
      }

      await reloadTipos();
      resetForm();
      setMessage(result.msg ?? "Tipo de aula guardado correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Ocurrió un error al guardar el tipo de aula.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function startEdit(tipo: TipoAula) {
    setEditingId(tipo.id_tipo_aula);
    setNombre(tipo.nombre);
    setEstatus(tipo.estatus ? "1" : "0");
    setErrors({});
    setMessage("");
    document.getElementById("tipo-aula-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function deleteTipo(tipo: TipoAula) {
    if (!window.confirm(`¿Deseas eliminar el tipo de aula ${tipo.nombre}?`)) return;

    setMessage("");
    try {
      const response = await fetch(`/api/catalogos/tipos-aula/${tipo.id_tipo_aula}`, {
        method: "DELETE",
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        const usage = result.detalles?.aulas;
        setMessage(
          usage
            ? `${result.msg ?? "No se puede eliminar."} Aulas vinculadas: ${usage}.`
            : result.msg ?? "No se pudo eliminar el tipo de aula.",
        );
        return;
      }
      await reloadTipos();
      setMessage(result.msg ?? "Tipo de aula eliminado correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Ocurrió un error al eliminar el tipo de aula.",
      );
    }
  }

  function exportCsv() {
    const rows = [
      ["Nombre", "Estatus"],
      ...visibleTipos.map((tipo) => [
        tipo.nombre,
        tipo.estatus ? "ACTIVO" : "INACTIVO",
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-tipos-de-aula.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Catálogo de Tipos de Aula</h1>
          <p className="muted">Administración de tipos de aula o espacio.</p>
        </div>
      </div>

      {message && (
        <div className="alert" role="status">
          {message}
        </div>
      )}

      <section className="card" id="tipo-aula-form">
        <div className="card-body">
          <h2>{editingId ? "Editar tipo de aula" : "Nuevo tipo de aula"}</h2>
          <form onSubmit={saveTipo}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="tipo-aula-nombre">Nombre *</label>
                <input
                  autoComplete="off"
                  id="tipo-aula-nombre"
                  maxLength={80}
                  onChange={(event) => setNombre(event.target.value)}
                  required
                  value={nombre}
                />
                {errors.nombre && (
                  <span className="field-error">{errors.nombre}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="tipo-aula-estatus">Estatus</label>
                <select
                  id="tipo-aula-estatus"
                  onChange={(event) => setEstatus(event.target.value)}
                  value={estatus}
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
              aria-label="Buscar tipos de aula"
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
              Exportar CSV ({visibleTipos.length})
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Estatus</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibleTipos.map((tipo) => (
                  <tr key={tipo.id_tipo_aula}>
                    <td>{tipo.nombre}</td>
                    <td>
                      <span
                        className={`badge ${tipo.estatus ? "badge-success" : ""}`}
                      >
                        {tipo.estatus ? "ACTIVO" : "INACTIVO"}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          aria-label={`Editar ${tipo.nombre}`}
                          className="button button-secondary button-small"
                          onClick={() => startEdit(tipo)}
                          type="button"
                        >
                          Editar
                        </button>
                        <button
                          aria-label={`Eliminar ${tipo.nombre}`}
                          className="button button-danger button-small"
                          onClick={() => void deleteTipo(tipo)}
                          type="button"
                        >
                          Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleTipos.length === 0 && (
                  <tr>
                    <td className="empty-state" colSpan={3}>
                      No hay tipos de aula que coincidan con la búsqueda.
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
