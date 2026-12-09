"use client";

import { useCallback, useEffect, useState } from "react";

type GenerationOption = {
  structure_id: string;
  structure_label: string;
  catalog_id: string;
  catalog_label: string;
  cycle_id: string;
  cycle_name: string;
};

type OptionResponse = { options: GenerationOption[] };

function apiError(value: unknown, fallback: string) {
  return typeof value === "object" && value !== null &&
    typeof (value as Record<string, unknown>).error === "string"
    ? (value as { error: string }).error
    : fallback;
}

function isOptionResponse(value: unknown): value is OptionResponse {
  return typeof value === "object" && value !== null &&
    Array.isArray((value as Record<string, unknown>).options);
}

export default function C20GeneradorPage() {
  const [options, setOptions] = useState<GenerationOption[]>([]);
  const [selectedCycle, setSelectedCycle] = useState("");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadOptions = useCallback(async () => {
    const response = await fetch("/api/admin/c20-generate", { cache: "no-store" });
    const result: unknown = await response.json();
    if (!response.ok || !isOptionResponse(result)) {
      throw new Error(apiError(result, "No se pudieron consultar las versiones vigentes."));
    }
    setOptions(result.options);
    setSelectedCycle((current) =>
      result.options.some(({ cycle_id }) => cycle_id === current)
        ? current
        : result.options[0]?.cycle_id ?? "",
    );
  }, []);

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const response = await fetch("/api/admin/c20-generate", { cache: "no-store" });
        const result: unknown = await response.json();
        if (!response.ok || !isOptionResponse(result)) {
          throw new Error(apiError(result, "No se pudieron consultar las versiones vigentes."));
        }
        if (active) {
          setOptions(result.options);
          setSelectedCycle(result.options[0]?.cycle_id ?? "");
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el generador C20.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialize();
    return () => {
      active = false;
    };
  }, []);

  async function generate() {
    const selected = options.find(({ cycle_id }) => cycle_id === selectedCycle);
    if (!selected) {
      setError("No hay estructura y catálogo vigentes para el ciclo seleccionado.");
      return;
    }
    setWorking(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/c20-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          structure_id: selected.structure_id,
          catalog_id: selected.catalog_id,
        }),
      });
      if (!response.ok) {
        const result: unknown = await response.json();
        throw new Error(apiError(result, "No se pudieron generar los archivos C20."));
      }
      const generated = Number(response.headers.get("x-c20-generated") ?? 0);
      const truncated = Number(response.headers.get("x-c20-truncated") ?? 0);
      const warnings = (response.headers.get("x-c20-warnings") ?? "").split(",").map(Number);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `C20_${selected.cycle_name.replace(/[^A-Za-z0-9_-]/g, "_")}.zip`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      const warningNames = [
        "docentes sin ficha de catálogo",
        "docentes sin grado",
        "docentes sin fecha de ingreso",
        "docentes sin categoría",
        "docentes sin presidente de academia",
        "docentes sin jefe de departamento",
        "docentes con materia sin departamento",
      ];
      const warningSummary = warningNames
        .flatMap((name, index) => warnings[index] ? [`${warnings[index]} ${name}`] : [])
        .join("; ");
      const notes = [
        truncated > 0 ? `${truncated} materias excedentes quedaron fuera del límite de 18 por docente` : "",
        warningSummary ? `Revisa datos faltantes: ${warningSummary}` : "",
      ].filter(Boolean);
      setMessage(`Se descargó un ZIP con ${generated} archivos C20.${notes.length ? ` ${notes.join(". ")}.` : ""}`);
      await loadOptions();
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : "No se pudieron generar los archivos C20.");
    } finally {
      setWorking(false);
    }
  }

  const selected = options.find(({ cycle_id }) => cycle_id === selectedCycle);

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Generador C20</h1>
          <p className="muted">Genera un ZIP con un formato C20 por docente usando las versiones vigentes de la estructura académica y el catálogo compartido.</p>
        </div>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {message && <div className="alert" role="status">{message}</div>}

      <section className="card">
        <div className="card-body">
          <h2>Versiones para generar</h2>
          <p className="muted">Solo se pueden combinar estructura y catálogo publicados para el mismo ciclo. La generación no envía correos.</p>
          {loading ? (
            <p className="muted">Consultando versiones vigentes…</p>
          ) : options.length === 0 ? (
            <div className="empty-state">
              <strong>No hay versiones vigentes compatibles.</strong>
              <p>Publica una estructura y un catálogo C20 para el mismo ciclo antes de generar los formatos.</p>
            </div>
          ) : (
            <>
              <label className="field">
                <span>Ciclo</span>
                <select onChange={(event) => setSelectedCycle(event.target.value)} value={selectedCycle}>
                  {options.map((option) => (
                    <option key={option.cycle_id} value={option.cycle_id}>{option.cycle_name}</option>
                  ))}
                </select>
              </label>
              {selected && (
                <div className="muted" style={{ marginTop: "1rem" }}>
                  <strong>Estructura:</strong> {selected.structure_label}<br />
                  <strong>Catálogo:</strong> {selected.catalog_label}
                </div>
              )}
              <div className="form-actions">
                <button className="button button-primary" disabled={working || !selected} onClick={() => void generate()} type="button">
                  {working ? "Generando archivos…" : "Generar y descargar ZIP"}
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
