"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { C20Catalog } from "@/lib/c20-catalog";

type CatalogData = Pick<C20Catalog, "teachers" | "academy_presidents" | "department_heads" | "subjects_by_department">;
type Result = { cycles: string[]; catalog: { label: string; records: CatalogData } | null };
type Section = keyof CatalogData;

const sections: Record<Section, { label: string; columns: Array<{ key: string; label: string }> }> = {
  teachers: {
    label: "Profesores",
    columns: [
      { key: "employee_number", label: "N.º empleado" }, { key: "name", label: "Profesor" },
      { key: "rfc", label: "RFC" }, { key: "degree", label: "Grado" },
      { key: "hire_date", label: "Ingreso IPN" }, { key: "category", label: "Categoría" },
      { key: "appointment_hours", label: "Horas de nombramiento" },
    ],
  },
  academy_presidents: {
    label: "Presidencias de academia",
    columns: [
      { key: "academy", label: "Academia" }, { key: "name", label: "Nombre" },
      { key: "degree", label: "Grado" }, { key: "employee_number", label: "N.º empleado" },
    ],
  },
  department_heads: {
    label: "Jefaturas de departamento",
    columns: [
      { key: "department", label: "Departamento" }, { key: "name", label: "Nombre" },
      { key: "degree", label: "Grado" }, { key: "position", label: "Cargo" },
    ],
  },
  subjects_by_department: {
    label: "Materias por departamento",
    columns: [
      { key: "key", label: "Clave" }, { key: "subject", label: "Asignatura" },
      { key: "department", label: "Departamento" },
    ],
  },
};

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-MX");
}

function isResult(value: unknown): value is Result {
  if (typeof value !== "object" || value === null || !("cycles" in value) ||
    !Array.isArray(value.cycles) || !value.cycles.every((cycle) => typeof cycle === "string") ||
    !("catalog" in value)) return false;
  if (value.catalog === null) return true;
  const catalog = value.catalog;
  if (typeof catalog !== "object" || catalog === null || !("records" in catalog) ||
    !("label" in catalog) || typeof catalog.label !== "string") return false;
  const records = catalog.records;
  return typeof records === "object" && records !== null &&
    Object.keys(sections).every((key) => key in records && Array.isArray(Reflect.get(records, key)));
}

export default function ProfesoresPage() {
  const [cycles, setCycles] = useState<string[]>([]);
  const [cycle, setCycle] = useState("");
  const [catalog, setCatalog] = useState<Result["catalog"]>(null);
  const [section, setSection] = useState<Section>("teachers");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      setCatalog(null);
      try {
        const response = await fetch(`/api/admin/profesores${cycle ? `?cycle=${encodeURIComponent(cycle)}` : ""}`, {
          cache: "no-store", signal: controller.signal,
        });
        const result: unknown = await response.json();
        if (!response.ok || !isResult(result)) {
          throw new Error(typeof result === "object" && result !== null &&
            "error" in result && typeof result.error === "string" ? result.error : "No se pudo consultar el catálogo.");
        }
        if (controller.signal.aborted) return;
        setCycles(result.cycles);
        setCatalog(result.catalog);
        if (!cycle && result.cycles[0]) setCycle(result.cycles.includes("27-2") ? "27-2" : result.cycles[0]);
      } catch (loadError) {
        if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : "No se pudo consultar el catálogo.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [cycle]);

  const rows = catalog?.records[section] ?? [];
  const visible = rows.filter((row) => Object.values(row).some((value) => normalize(String(value ?? "")).includes(normalize(search.trim()))));
  const definition = sections[section];

  return (
    <>
      <div className="page-heading">
        <div><h1>Profesores y catálogo compartido</h1><p className="muted">Consulta las cuatro hojas del catálogo vigente por ciclo. Estos mismos datos se utilizan para generar C20.</p></div>
        <Link className="button button-secondary" href="/admin/c20-catalogos">Cargar o actualizar catálogo</Link>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      <section className="card">
        <div className="card-body">
          <div className="toolbar">
            <label className="field"><span>Ciclo</span><select disabled={!cycles.length} value={cycle} onChange={(event) => setCycle(event.target.value)}>
              {!cycles.length && <option value="">Sin catálogos vigentes</option>}
              {cycles.map((name) => <option key={name} value={name}>{name}</option>)}
            </select></label>
            <label className="field"><span>Información</span><select value={section} onChange={(event) => { setSection(event.target.value as Section); setSearch(""); }}>
              {Object.entries(sections).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
            </select></label>
            <label className="field"><span>Buscar</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre, clave o cualquier dato" /></label>
          </div>
          {loading ? <div role="status" aria-live="polite"><p className="muted">Consultando catálogo…</p><div className="loading-skeleton" style={{ height: "8rem" }} aria-hidden="true" /></div> :
            !catalog ? <div className="empty-state"><strong>No hay información vigente disponible.</strong><p>Carga y publica el catálogo compartido para consultar profesores y responsables.</p></div> :
              <>
                <h2>{definition.label}</h2>
                <p className="muted">{visible.length} de {rows.length} registros · {catalog.label}</p>
                <div className="table-wrap" tabIndex={0} role="region" aria-label={definition.label}>
                  <table><thead><tr>{definition.columns.map((column) => <th scope="col" key={column.key}>{column.label}</th>)}</tr></thead>
                    <tbody>{visible.map((row, index) => <tr key={index}>{definition.columns.map((column) => {
                      const value: unknown = Reflect.get(row, column.key);
                      return <td key={column.key}>{value === null || value === "" || value === undefined ? "—" : String(value)}</td>;
                    })}</tr>)}
                    {!visible.length && <tr><td className="empty-state" colSpan={definition.columns.length}>No hay registros que coincidan con tu búsqueda.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </>}
        </div>
      </section>
    </>
  );
}
