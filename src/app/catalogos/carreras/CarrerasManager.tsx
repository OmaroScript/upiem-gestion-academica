"use client";

import { FormEvent, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";

type NivelAcademico = {
  id_nivel_academico: number;
  nombre: string;
  estatus: boolean;
};

type Carrera = {
  id_carrera: number;
  clave: string | null;
  nombre: string;
  id_nivel_academico: number | null;
  nivelAcademico: { nombre: string } | null;
  estatus: number;
};

type ApiResponse = {
  ok?: boolean;
  msg?: string;
  errors?: Record<string, string>;
  detalles?: Record<string, number>;
};

export default function CarrerasManager({
  initialCarreras,
  niveles,
}: {
  initialCarreras: Carrera[];
  niveles: NivelAcademico[];
}) {
  const [carreras, setCarreras] = useState(initialCarreras);
  const [clave, setClave] = useState("");
  const [nombre, setNombre] = useState("");
  const [nivelId, setNivelId] = useState("");
  const [estatus, setEstatus] = useState("1");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visibleCarreras = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return carreras.filter((carrera) => {
      const matchesSearch =
        !query ||
        [carrera.clave ?? "", carrera.nombre, carrera.nivelAcademico?.nombre ?? ""].some(
          (value) => value.toLocaleLowerCase("es").includes(query),
        );
      const matchesStatus =
        statusFilter === "todos" || String(carrera.estatus) === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [carreras, search, statusFilter]);

  const selectedLevel = niveles.find(
    (nivel) => String(nivel.id_nivel_academico) === nivelId,
  );
  const editingCarrera = carreras.find((carrera) => carrera.id_carrera === editingId);
  const options = niveles.filter(
    (nivel) =>
      nivel.estatus ||
      nivel.id_nivel_academico === editingCarrera?.id_nivel_academico,
  );

  function resetForm() {
    setClave("");
    setNombre("");
    setNivelId("");
    setEstatus("1");
    setEditingId(null);
    setErrors({});
  }

  async function reload() {
    const response = await fetch("/api/catalogos/carreras", { cache: "no-store" });
    if (!response.ok) throw new Error("No se pudo actualizar la lista de carreras.");
    const result = (await response.json()) as { data: Carrera[] };
    setCarreras(result.data);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/catalogos/carreras/${editingId}` : "/api/catalogos/carreras",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clave,
            nombre,
            id_nivel_academico: nivelId || null,
            estatus,
          }),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar la carrera.");
        return;
      }
      await reload();
      resetForm();
      setMessage(result.msg ?? "Carrera guardada correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ocurrió un error al guardar la carrera.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function startEdit(carrera: Carrera) {
    setEditingId(carrera.id_carrera);
    setClave(carrera.clave ?? "");
    setNombre(carrera.nombre);
    setNivelId(carrera.id_nivel_academico?.toString() ?? "");
    setEstatus(String(carrera.estatus));
    setErrors({});
    setMessage("");
    document.getElementById("carrera-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function deactivate(carrera: Carrera) {
    if (
      !window.confirm(
        `¿Deseas dar de baja la carrera ${carrera.nombre}? Se conservará como INACTIVA.`,
      )
    ) {
      return;
    }

    setMessage("");
    try {
      const response = await fetch(`/api/catalogos/carreras/${carrera.id_carrera}`, {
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
      await reload();
      setMessage(result.msg ?? "Carrera dada de baja correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ocurrió un error al dar de baja la carrera.",
      );
    }
  }

  function exportCsv() {
    const rows = [
      ["Clave", "Nombre", "Nivel académico", "Estatus"],
      ...visibleCarreras.map((carrera) => [
        carrera.clave ?? "",
        carrera.nombre,
        carrera.nivelAcademico?.nombre ?? "",
        carrera.estatus === 1 ? "ACTIVO" : "INACTIVO",
      ]),
    ];
    const csv = rows.map((row) => row.map(encodeCsvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "catalogo-de-carreras.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Catálogo de Carreras</h1>
          <p className="muted">Gestión de carreras y su nivel académico.</p>
        </div>
      </div>

      {message && (
        <div className="alert" role="status">
          {message}
        </div>
      )}

      <section className="card" id="carrera-form">
        <div className="card-body">
          <h2>{editingId ? "Editar carrera" : "Nueva carrera"}</h2>
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="carrera-clave">Clave</label>
                <input
                  id="carrera-clave"
                  maxLength={20}
                  onChange={(event) => setClave(event.target.value)}
                  value={clave}
                />
                {errors.clave && (
                  <span className="field-error">{errors.clave}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="carrera-nombre">Nombre *</label>
                <input
                  id="carrera-nombre"
                  maxLength={200}
                  onChange={(event) => setNombre(event.target.value)}
                  required
                  value={nombre}
                />
                {errors.nombre && (
                  <span className="field-error">{errors.nombre}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="carrera-nivel">
                  Nivel académico {estatus === "1" ? "*" : ""}
                </label>
                <select
                  id="carrera-nivel"
                  onChange={(event) => setNivelId(event.target.value)}
                  required={estatus === "1"}
                  value={nivelId}
                >
                  <option value="">Selecciona un nivel</option>
                  {options.map((nivel) => (
                    <option
                      key={nivel.id_nivel_academico}
                      value={nivel.id_nivel_academico}
                    >
                      {nivel.nombre}
                    </option>
                  ))}
                </select>
                {errors.id_nivel_academico && (
                  <span className="field-error">{errors.id_nivel_academico}</span>
                )}
              </div>
              <div className="field">
                <label htmlFor="carrera-estatus">Estatus</label>
                <select
                  id="carrera-estatus"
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
          <p className="muted" style={{ marginBottom: 0, marginTop: "1rem" }}>
            La baja es lógica; la carrera se conserva como inactiva.
          </p>
          {selectedLevel && !selectedLevel.estatus && (
            <p className="muted">
              El nivel seleccionado está inactivo. Se conserva al editar esta carrera.
            </p>
          )}
        </div>
      </section>

      <section className="card" style={{ marginTop: "1rem" }}>
        <div className="card-body">
          <div className="toolbar">
            <input
              aria-label="Buscar carreras"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar clave, nombre o nivel"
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
              Exportar CSV ({visibleCarreras.length})
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Clave</th>
                  <th>Nombre</th>
                  <th>Nivel académico</th>
                  <th>Estatus</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibleCarreras.map((carrera) => (
                  <tr key={carrera.id_carrera}>
                    <td>{carrera.clave ?? ""}</td>
                    <td>{carrera.nombre}</td>
                    <td>{carrera.nivelAcademico?.nombre ?? ""}</td>
                    <td>
                      <span
                        className={`badge ${carrera.estatus === 1 ? "badge-success" : ""}`}
                      >
                        {carrera.estatus === 1 ? "ACTIVO" : "INACTIVO"}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          aria-label={`Editar ${carrera.nombre}`}
                          className="button button-secondary button-small"
                          onClick={() => startEdit(carrera)}
                          type="button"
                        >
                          Editar
                        </button>
                        {carrera.estatus === 1 && (
                          <button
                            aria-label={`Dar de baja ${carrera.nombre}`}
                            className="button button-danger button-small"
                            onClick={() => void deactivate(carrera)}
                            type="button"
                          >
                            Dar de baja
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleCarreras.length === 0 && (
                  <tr>
                    <td className="empty-state" colSpan={5}>
                      No hay carreras que coincidan con la búsqueda.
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
