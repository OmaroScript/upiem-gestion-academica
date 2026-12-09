"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from "react";
import { parseC20CatalogWorkbook, type C20Catalog } from "@/lib/c20-catalog";

type CatalogVersion = {
  id: string;
  cycle_id: string;
  label: string;
  status: "draft" | "active" | "archived";
  source_filename: string;
  created_at: string;
  published_at: string | null;
  structure_cycles: { name: string };
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const statusNames = { draft: "Borrador", active: "Vigente", archived: "Archivado" };

function apiError(value: unknown, fallback: string) {
  return typeof value === "object" && value !== null &&
    typeof (value as Record<string, unknown>).error === "string"
    ? (value as { error: string }).error
    : fallback;
}

function isVersionList(value: unknown): value is { versions: CatalogVersion[] } {
  return typeof value === "object" && value !== null &&
    Array.isArray((value as Record<string, unknown>).versions);
}

function fileBuffer(file: File) {
  return file.arrayBuffer();
}

export default function C20CatalogosPage() {
  const [versions, setVersions] = useState<CatalogVersion[]>([]);
  const [cycleName, setCycleName] = useState("27-2");
  const [label, setLabel] = useState("Catálogo inicial C20");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<C20Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadVersions = useCallback(async () => {
    const response = await fetch("/api/admin/c20-catalogs", { cache: "no-store" });
    const result: unknown = await response.json();
    if (!response.ok || !isVersionList(result)) {
      throw new Error(apiError(result, "No se pudieron consultar los catálogos C20."));
    }
    setVersions(result.versions);
  }, []);

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const response = await fetch("/api/admin/c20-catalogs", { cache: "no-store" });
        const result: unknown = await response.json();
        if (!response.ok || !isVersionList(result)) {
          throw new Error(apiError(result, "No se pudieron consultar los catálogos C20."));
        }
        if (active) setVersions(result.versions);
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el catálogo C20.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialize();
    return () => {
      active = false;
    };
  }, [loadVersions]);

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFile(null);
    setPreview(null);
    setError("");
    setMessage("");
    if (!selected) return;
    if (selected.size > MAX_FILE_BYTES) {
      setError("El archivo excede el límite de 10 MB.");
      return;
    }
    if (!selected.name.toLowerCase().endsWith(".xlsx")) {
      setError("Selecciona el archivo de catálogo compartido en formato XLSX.");
      return;
    }
    setWorking(true);
    try {
      const catalog = await parseC20CatalogWorkbook(await fileBuffer(selected));
      setFile(selected);
      setPreview(catalog);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "No se pudo validar el catálogo C20.");
    } finally {
      setWorking(false);
    }
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !preview) {
      setError("Selecciona y valida el catálogo XLSX antes de guardarlo.");
      return;
    }
    setWorking(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      form.set("cycle_name", cycleName);
      form.set("label", label);
      form.set("file", file);
      const response = await fetch("/api/admin/c20-catalogs", { method: "POST", body: form });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(apiError(result, "No se pudo guardar el catálogo C20."));
      setMessage("El catálogo C20 se guardó como borrador junto con su archivo original privado.");
      setFile(null);
      setPreview(null);
      await loadVersions();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo guardar el catálogo C20.");
    } finally {
      setWorking(false);
    }
  }

  async function publish(version: CatalogVersion) {
    if (!window.confirm(`¿Publicar el catálogo "${version.label}" para el ciclo ${version.structure_cycles.name}? El catálogo vigente de ese ciclo quedará archivado.`)) {
      return;
    }
    setWorking(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/c20-catalogs/${version.id}/publish`, { method: "POST" });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(apiError(result, "No se pudo publicar el catálogo C20."));
      setMessage(`El catálogo "${version.label}" quedó vigente para ${version.structure_cycles.name}.`);
      await loadVersions();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "No se pudo publicar el catálogo C20.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Catálogo compartido C20</h1>
          <p className="muted">Administra por ciclo los docentes, responsables de academia, jefaturas y materias requeridos por C20.</p>
        </div>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {message && <div className="alert" role="status">{message}</div>}

      <section className="card">
        <div className="card-body">
          <h2>Cargar catálogo como borrador</h2>
          <p className="muted">Se validan las cuatro hojas oficiales del libro. El archivo original y los datos estructurados se guardan en privado para reutilizarlos desde los módulos académicos y C20.</p>
          <form className="form-grid" onSubmit={(event) => void saveDraft(event)}>
            <label className="field">
              <span>Ciclo</span>
              <input maxLength={80} onChange={(event) => setCycleName(event.target.value)} required value={cycleName} />
            </label>
            <label className="field">
              <span>Etiqueta</span>
              <input maxLength={120} onChange={(event) => setLabel(event.target.value)} required value={label} />
            </label>
            <label className="field">
              <span>Catálogo compartido (.xlsx)</span>
              <input accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => void selectFile(event)} required={!file} type="file" />
            </label>
            {working && <div className="alert" role="status">Procesando catálogo…</div>}
            {preview && (
              <div className="alert" role="status">
                {file?.name}: {preview.teachers.length} docentes, {preview.academy_presidents.length} presidencias, {preview.department_heads.length} jefaturas y {preview.subjects_by_department.length} materias por departamento.
              </div>
            )}
            <button className="button button-primary" disabled={working || !preview} type="submit">
              Guardar borrador en Supabase
            </button>
          </form>
        </div>
      </section>

      <section className="card">
        <div className="card-body">
          <h2>Versiones del catálogo</h2>
          <p className="muted">Cada ciclo conserva sus versiones; publicar una nueva archiva la vigente anterior.</p>
          {loading ? <div className="empty-state" role="status">Cargando versiones…</div> : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Ciclo</th><th>Catálogo</th><th>Estado</th><th>Archivo</th><th>Creado</th><th>Acciones</th></tr>
                </thead>
                <tbody>
                  {versions.map((version) => (
                    <tr key={version.id}>
                      <td>{version.structure_cycles.name}</td>
                      <td>{version.label}</td>
                      <td><span className={`badge${version.status === "active" ? " badge-success" : ""}`}>{statusNames[version.status]}</span></td>
                      <td>{version.source_filename}</td>
                      <td>{new Date(version.created_at).toLocaleString("es")}</td>
                      <td>
                        <button
                          className="button button-primary button-small"
                          disabled={working || version.status === "active"}
                          onClick={() => void publish(version)}
                          type="button"
                        >{version.status === "archived" ? "Reactivar" : "Publicar"}</button>
                      </td>
                    </tr>
                  ))}
                  {!versions.length && <tr><td className="empty-state" colSpan={6}>Todavía no hay catálogos C20 cargados.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
