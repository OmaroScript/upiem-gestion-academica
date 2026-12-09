"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { encodeCsvCell } from "@/lib/csv";
import type { BasicCatalog } from "@/lib/catalog-definitions";

type CatalogRow = Record<string, string | number | boolean | null> & {
  id: number;
};

type ApiResponse = {
  ok?: boolean;
  msg?: string;
  data?: CatalogRow[];
  errors?: Record<string, string>;
};

export default function BasicCatalogManager({
  catalog,
}: {
  catalog: BasicCatalog;
}) {
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [form, setForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      catalog.fields.map((field) => [
        field.key,
        field.type === "boolean" ? "1" : field.choices?.[0] ?? "",
      ]),
    ),
  );
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const resetForm = useCallback(() => {
    const initial: Record<string, string> = {};
    for (const field of catalog.fields) {
      initial[field.key] =
        field.type === "boolean" ? "1" : field.choices?.[0] ?? "";
    }
    setForm(initial);
    setEditingId(null);
    setErrors({});
  }, [catalog.fields]);

  const reload = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/catalogos/${catalog.slug}`, {
        cache: "no-store",
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) throw new Error(result.msg ?? "No se pudo cargar el catálogo.");
      setRows(result.data ?? []);
      setMessage("");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ocurrió un error al cargar el catálogo.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [catalog.slug]);

  useEffect(() => {
    let cancelled = false;
    async function loadCatalog() {
      try {
        const response = await fetch(`/api/catalogos/${catalog.slug}`, {
          cache: "no-store",
        });
        const result = (await response.json()) as ApiResponse;
        if (!response.ok) {
          throw new Error(result.msg ?? "No se pudo cargar el catálogo.");
        }
        if (!cancelled) setRows(result.data ?? []);
      } catch (error) {
        if (!cancelled) {
          setMessage(
            error instanceof Error
              ? error.message
              : "Ocurrió un error al cargar el catálogo.",
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadCatalog();
    return () => {
      cancelled = true;
    };
  }, [catalog.slug]);

  const visibleRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return rows.filter((row) => {
      const matchesSearch =
        !query ||
        catalog.fields.some((field) =>
          String(row[field.key] ?? "").toLocaleLowerCase("es").includes(query),
        );
      const matchesStatus =
        statusFilter === "todos" ||
        String(Number(Boolean(row.estatus))) === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [catalog.fields, rows, search, statusFilter]);

  function startEdit(row: CatalogRow) {
    const nextForm: Record<string, string> = {};
    for (const field of catalog.fields) {
      const value = row[field.key];
      nextForm[field.key] =
        field.type === "boolean" ? (value ? "1" : "0") : String(value ?? "");
    }
    setForm(nextForm);
    setEditingId(row.id);
    setErrors({});
    setMessage("");
    document.getElementById("basic-catalog-form")?.scrollIntoView({
      behavior: "smooth",
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId
          ? `/api/catalogos/${catalog.slug}/${editingId}`
          : `/api/catalogos/${catalog.slug}`,
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.msg ?? "No se pudo guardar el registro.");
        return;
      }

      await reload();
      resetForm();
      setMessage(result.msg ?? "Registro guardado correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ocurrió un error al guardar.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function deactivate(row: CatalogRow) {
    const nameField =
      catalog.fields.find((field) => field.key === "nombre") ?? catalog.fields[0];
    const name = String(row[nameField.key] ?? row.id);
    if (!window.confirm(`¿Deseas desactivar ${name}? Se conservará como inactivo.`)) {
      return;
    }

    setMessage("");
    try {
      const response = await fetch(
        `/api/catalogos/${catalog.slug}/${row.id}`,
        { method: "DELETE" },
      );
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) {
        setMessage(result.msg ?? "No se pudo desactivar el registro.");
        return;
      }
      await reload();
      setMessage(result.msg ?? "Registro desactivado correctamente.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ocurrió un error al desactivar.",
      );
    }
  }

  function exportCsv() {
    const columns = catalog.fields.map((field) => field.label);
    const values = visibleRows.map((row) =>
      catalog.fields.map((field) => {
        const value = row[field.key];
        if (field.type === "boolean") return value ? "ACTIVO" : "INACTIVO";
        return String(value ?? "");
      }),
    );
    const csv = [columns, ...values]
      .map((line) => line.map(encodeCsvCell).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `catalogo-${catalog.slug}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Catálogo de {catalog.label}</h1>
          <p className="muted">Consulta y administra los registros de este catálogo.</p>
        </div>
      </div>

      {message && (
        <div className="alert" role="status">
          {message}
        </div>
      )}

      <section className="card" id="basic-catalog-form">
        <div className="card-body">
          <h2>{editingId ? `Editar ${catalog.label}` : `Nuevo registro: ${catalog.label}`}</h2>
          <form onSubmit={save}>
            <div className="form-grid">
              {catalog.fields.map((field) => (
                <div className="field" key={field.key}>
                  <label htmlFor={`catalog-${field.key}`}>
                    {field.label}
                    {field.required ? " *" : ""}
                  </label>
                  {field.type === "boolean" ? (
                    <select
                      id={`catalog-${field.key}`}
                      onChange={(event) =>
                        setForm({ ...form, [field.key]: event.target.value })
                      }
                      value={form[field.key] ?? "1"}
                    >
                      <option value="1">ACTIVO</option>
                      <option value="0">INACTIVO</option>
                    </select>
                  ) : field.type === "choice" ? (
                    <select
                      id={`catalog-${field.key}`}
                      onChange={(event) =>
                        setForm({ ...form, [field.key]: event.target.value })
                      }
                      value={form[field.key] ?? ""}
                    >
                      <option value="">Selecciona una opción</option>
                      {field.choices?.map((choice) => (
                        <option key={choice} value={choice}>
                          {choice}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`catalog-${field.key}`}
                      maxLength={field.maxLength}
                      onChange={(event) =>
                        setForm({ ...form, [field.key]: event.target.value })
                      }
                      required={field.required}
                      value={form[field.key] ?? ""}
                    />
                  )}
                  {errors[field.key] && (
                    <span className="field-error">{errors[field.key]}</span>
                  )}
                </div>
              ))}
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
              aria-label={`Buscar ${catalog.label}`}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar"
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
              Exportar CSV ({visibleRows.length})
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {catalog.fields.map((field) => (
                    <th key={field.key}>{field.label}</th>
                  ))}
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {!isLoading &&
                  visibleRows.map((row) => (
                    <tr key={row.id}>
                      {catalog.fields.map((field) => (
                        <td key={field.key}>
                          {field.type === "boolean" ? (
                            <span
                              className={`badge ${row[field.key] ? "badge-success" : ""}`}
                            >
                              {row[field.key] ? "ACTIVO" : "INACTIVO"}
                            </span>
                          ) : (
                            String(row[field.key] ?? "")
                          )}
                        </td>
                      ))}
                      <td>
                        <div className="row-actions">
                          <button
                            className="button button-secondary button-small"
                            onClick={() => startEdit(row)}
                            type="button"
                          >
                            Editar
                          </button>
                          {row.estatus !== false && row.estatus !== 0 && (
                            <button
                              className="button button-danger button-small"
                              onClick={() => void deactivate(row)}
                              type="button"
                            >
                              Desactivar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                {isLoading && (
                  <tr>
                    <td className="empty-state" colSpan={catalog.fields.length + 1}>
                      Cargando catálogo…
                    </td>
                  </tr>
                )}
                {!isLoading && visibleRows.length === 0 && (
                  <tr>
                    <td className="empty-state" colSpan={catalog.fields.length + 1}>
                      No hay registros que coincidan con la búsqueda.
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
