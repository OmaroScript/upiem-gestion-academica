"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type NivelAcademico = {
  id_nivel_academico: number;
  nombre: string;
  estatus: boolean;
};

type ApiResponse = {
  ok?: boolean;
  msg?: string;
  errors?: Record<string, string>;
};

export default function NivelesAcademicosManager({
  initialNiveles,
}: {
  initialNiveles: NivelAcademico[];
}) {
  const [niveles, setNiveles] = useState(initialNiveles);
  const [nombre, setNombre] = useState("");
  const [estatus, setEstatus] = useState("1");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visibleNiveles = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return niveles.filter((nivel) => {
      const matchesSearch = !query || nivel.nombre.toLocaleLowerCase("es").includes(query);
      const matchesStatus =
        statusFilter === "todos" || String(Number(nivel.estatus)) === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [niveles, search, statusFilter]);

  function resetForm() {
    setNombre("");
    setEstatus("1");
    setEditingId(null);
    setErrors({});
  }

  async function reload() {
    const response = await fetch("/api/catalogos/niveles-academicos", {
      cache: "no-store",
    });
    if (!response.ok) throw new Error("No se pudo actualizar la lista de niveles.");
    const result = (await response.json()) as { data: NivelAcademico[] };
    setNiveles(result.data);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId
          ? `/api/catalogos/niveles-academicos/${editingId}`
          : "/api/catalogos/niveles-academicos",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre, estatus }),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar el nivel académico.");
        return;
      }

      await reload();
      resetForm();
      setMessage(result.msg ?? "Nivel académico guardado correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ocurrió un error al guardar el nivel.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function startEdit(nivel: NivelAcademico) {
    setEditingId(nivel.id_nivel_academico);
    setNombre(nivel.nombre);
    setEstatus(nivel.estatus ? "1" : "0");
    setErrors({});
    setMessage("");
    document.getElementById("nivel-academico-form")?.scrollIntoView({
      behavior: "smooth",
    });
  }

  async function deactivate(nivel: NivelAcademico) {
    if (!window.confirm(`¿Deseas desactivar el nivel académico ${nivel.nombre}?`)) {
      return;
    }
    setMessage("");
    try {
      const response = await fetch(
        `/api/catalogos/niveles-academicos/${nivel.id_nivel_academico}`,
        { method: "DELETE" },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setMessage(result.msg ?? "No se pudo desactivar el nivel académico.");
        return;
      }
      await reload();
      setMessage(result.msg ?? "Nivel académico desactivado correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Ocurrió un error al desactivar el nivel académico.",
      );
    }
  }

  function exportCsv() {
    const rows = [
      ["Nombre", "Estatus"],
      ...visibleNiveles.map((nivel) => [
        nivel.nombre,
        nivel.estatus ? "ACTIVO" : "INACTIVO",
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-niveles-academicos.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Catálogo de Nivel Académico</h1>
          <p className="muted">Administración de niveles académicos.</p>
        </div>
      </div>

      {message && (
        <div className="alert" role="status">
          {message}
        </div>
      )}

      <section className="card" id="nivel-academico-form">
        <div className="card-body">
          <h2>{editingId ? "Editar nivel académico" : "Nuevo nivel académico"}</h2>
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="nivel-academico-nombre">Nombre *</label>
                <input
                  autoComplete="off"
                  id="nivel-academico-nombre"
                  maxLength={50}
                  onChange={(event) => setNombre(event.target.value)}
                  required
                  value={nombre}
                />
                {errors.nombre && (
                  <span className="field-error">{errors.nombre}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="nivel-academico-estatus">Estatus</label>
                <select
                  id="nivel-academico-estatus"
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
              aria-label="Buscar niveles académicos"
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
              Exportar CSV ({visibleNiveles.length})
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
                {visibleNiveles.map((nivel) => (
                  <tr key={nivel.id_nivel_academico}>
                    <td>{nivel.nombre}</td>
                    <td>
                      <span
                        className={`badge ${nivel.estatus ? "badge-success" : ""}`}
                      >
                        {nivel.estatus ? "ACTIVO" : "INACTIVO"}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          aria-label={`Editar ${nivel.nombre}`}
                          className="button button-secondary button-small"
                          onClick={() => startEdit(nivel)}
                          type="button"
                        >
                          Editar
                        </button>
                        {nivel.estatus && (
                          <button
                            aria-label={`Desactivar ${nivel.nombre}`}
                            className="button button-danger button-small"
                            onClick={() => void deactivate(nivel)}
                            type="button"
                          >
                            Desactivar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleNiveles.length === 0 && (
                  <tr>
                    <td className="empty-state" colSpan={3}>
                      No hay niveles académicos que coincidan con la búsqueda.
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
