"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  parseStructureCsvPreview,
  serializeStructureCsv,
  type StructureCsvPreview,
} from "@/lib/structure-csv-preview";
import { xlsxWorksheetToCsv } from "@/lib/xlsx-to-csv";

type AdminSession = {
  user: { id: string; email: string };
};

type Version = {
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
const statusNames = {
  draft: "Borrador",
  active: "Vigente",
  archived: "Archivada",
};

function isAdminSession(value: unknown): value is AdminSession {
  if (typeof value !== "object" || value === null) return false;
  const user = (value as Record<string, unknown>).user;
  return typeof user === "object" && user !== null &&
    typeof (user as Record<string, unknown>).id === "string" &&
    typeof (user as Record<string, unknown>).email === "string";
}

function isVersionList(value: unknown): value is { versions: Version[] } {
  return typeof value === "object" && value !== null &&
    Array.isArray((value as Record<string, unknown>).versions);
}

function apiError(value: unknown, fallback: string) {
  return typeof value === "object" && value !== null &&
    typeof (value as Record<string, unknown>).error === "string"
    ? (value as { error: string }).error
    : fallback;
}

export default function AdminStructuresPage() {
  const router = useRouter();
  const [session, setSession] = useState<AdminSession | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [cycleName, setCycleName] = useState("");
  const [label, setLabel] = useState("Entrega inicial");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<StructureCsvPreview | null>(null);
  const [csv, setCsv] = useState("");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadVersions = useCallback(async () => {
    const response = await fetch("/api/admin/structures", { cache: "no-store" });
    const result: unknown = await response.json();
    if (response.status === 401) {
      router.replace("/login");
      return;
    }
    if (!response.ok || !isVersionList(result)) {
      throw new Error(apiError(result, "No se pudieron consultar las versiones."));
    }
    setVersions(result.versions);
  }, [router]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          router.replace("/login");
          return;
        }
        const value: unknown = await response.json();
        if (active && isAdminSession(value)) {
          setSession(value);
          await loadVersions();
        } else if (active) {
          router.replace("/login");
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "No se pudo cargar la administración.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadVersions, router]);

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFile(null);
    setPreview(null);
    setCsv("");
    setError("");
    setMessage("");
    if (!selected) return;
    if (selected.size > MAX_FILE_BYTES) {
      setError("El archivo excede el límite de 10 MB.");
      return;
    }
    const extension = selected.name.split(".").pop()?.toLowerCase();
    if (extension !== "csv" && extension !== "xlsx") {
      setError("Selecciona un archivo CSV o XLSX. XLS antiguo no es compatible.");
      return;
    }
    setWorking(true);
    try {
      const contents = extension === "xlsx"
        ? await xlsxWorksheetToCsv(await selected.arrayBuffer())
        : await selected.text();
      const result = parseStructureCsvPreview(contents);
      setFile(selected);
      setPreview(result);
      setCsv(serializeStructureCsv(result));
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : "No se pudo leer el archivo.");
    } finally {
      setWorking(false);
    }
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !preview) {
      setError("Selecciona un archivo CSV o XLSX para continuar.");
      return;
    }
    setWorking(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      form.set("cycle_name", cycleName);
      form.set("label", label);
      form.set("source_filename", file.name);
      form.set("csv", csv);
      form.set("file", file);
      const response = await fetch("/api/admin/structures", {
        method: "POST",
        body: form,
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(apiError(result, "No se pudo guardar el borrador."));
      }
      setMessage("El borrador se guardó junto con el archivo original privado.");
      setFile(null);
      setPreview(null);
      setCsv("");
      await loadVersions();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo guardar el borrador.");
    } finally {
      setWorking(false);
    }
  }

  async function publish(version: Version) {
    const action = version.status === "active" ? "reactivar" : "publicar";
    if (!window.confirm(`¿Deseas ${action} "${version.label}" para el ciclo ${version.structure_cycles.name}? La versión vigente actual quedará archivada.`)) {
      return;
    }
    setWorking(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/structures/${version.id}/publish`, { method: "POST" });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(apiError(result, "No se pudo publicar la versión."));
      setMessage(`La versión "${version.label}" quedó vigente.`);
      await loadVersions();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "No se pudo publicar la versión.");
    } finally {
      setWorking(false);
    }
  }

  async function signOut() {
    setWorking(true);
    const response = await fetch("/api/auth/session", { method: "DELETE" });
    if (!response.ok) {
      const result: unknown = await response.json().catch(() => null);
      setError(apiError(result, "No se pudo cerrar la sesión remota."));
      setWorking(false);
      return;
    }
    router.replace("/login");
  }

  if (loading) return <div className="alert" role="status">Validando acceso administrativo…</div>;
  if (!session) return error ? <div className="alert" role="alert">{error}</div> : null;

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Estructuras por ciclo</h1>
          <p className="muted">Sesión administrativa: {session.user.email}</p>
        </div>
        <button className="button button-secondary" disabled={working} onClick={() => void signOut()} type="button">Cerrar sesión</button>
      </div>

      {error && <div className="alert" role="alert">{error}</div>}
      {message && <div className="alert" role="status">{message}</div>}

      <section className="card">
        <div className="card-body">
          <h2>Cargar entrega como borrador</h2>
          <p className="muted">El archivo original se guarda en Storage privado. En XLSX se procesa la primera hoja; para el archivo SIIEE.xlsx del ciclo actual se usa “Estructura 27-2”. Sus filas quedan como una versión inmutable al publicarse.</p>
          <form className="form-grid" onSubmit={(event) => void saveDraft(event)}>
            <label className="field">
              <span>Ciclo</span>
              <input maxLength={80} onChange={(event) => setCycleName(event.target.value)} placeholder="2027-1" required value={cycleName} />
            </label>
            <label className="field">
              <span>Entrega</span>
              <input maxLength={120} onChange={(event) => setLabel(event.target.value)} required value={label} />
            </label>
            <label className="field">
              <span>Archivo completo (.xlsx o .csv)</span>
              <input accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={(event) => void selectFile(event)} required={!file} type="file" />
            </label>
            {working && <div className="alert" role="status">Procesando…</div>}
            {preview && (
              <div className="alert" role="status">
                {file?.name}: {preview.total_records.toLocaleString("es")} registros, {preview.header_issues.length} encabezados pendientes, {preview.errors.length} observaciones de formato y {preview.total_conflicts} posibles traslapes.
                {(preview.header_issues.length > 0 || preview.errors.length > 0) && (
                  <p>Corrige el archivo en la pantalla de revisión antes de guardarlo.</p>
                )}
              </div>
            )}
            <button
              className="button button-primary"
              disabled={working || !preview || preview.header_issues.length > 0 || preview.errors.length > 0}
              type="submit"
            >Guardar borrador en Supabase</button>
          </form>
        </div>
      </section>

      <section className="card" style={{ marginTop: "1rem" }}>
        <div className="card-body">
          <h2>Historial de versiones</h2>
          <p className="muted">Publicar o reactivar una versión archiva atómicamente la vigente del mismo ciclo.</p>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Ciclo</th><th>Entrega</th><th>Estado</th><th>Archivo</th><th>Creada</th><th>Acciones</th></tr></thead>
              <tbody>
                {versions.map((version) => (
                  <tr key={version.id}>
                    <td>{version.structure_cycles.name}</td>
                    <td>{version.label}</td>
                    <td>{statusNames[version.status]}</td>
                    <td>{version.source_filename}</td>
                    <td>{new Date(version.created_at).toLocaleString("es")}</td>
                    <td>
                      <div className="row-actions">
                        <a className="button button-secondary button-small" href={`/api/admin/structures/${version.id}/file`}>Descargar original</a>
                        <button
                          className="button button-primary button-small"
                          disabled={working || version.status === "active"}
                          onClick={() => void publish(version)}
                          type="button"
                        >{version.status === "archived" ? "Reactivar" : "Publicar"}</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!versions.length && <tr><td className="empty-state" colSpan={6}>Todavía no hay versiones cargadas.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
