export type PlanInput = {
  id_carrera: number;
  clave: string | null;
  nombre: string;
  version: string | null;
  vigente_desde: string | null;
  vigente_hasta: string | null;
  estatus: boolean;
};

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function validatePlanInput(value: unknown): {
  data?: PlanInput;
  errors: Record<string, string>;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }
  const payload = value as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const id_carrera = Number(payload.id_carrera);
  const clave = typeof payload.clave === "string" ? payload.clave.trim() : "";
  const nombre = typeof payload.nombre === "string" ? payload.nombre.trim() : "";
  const version = typeof payload.version === "string" ? payload.version.trim() : "";
  const vigente_desde =
    typeof payload.vigente_desde === "string" ? payload.vigente_desde.trim() : "";
  const vigente_hasta =
    typeof payload.vigente_hasta === "string" ? payload.vigente_hasta.trim() : "";
  const rawStatus = payload.estatus ?? true;
  const estatus =
    rawStatus === true || rawStatus === 1 || rawStatus === "1"
      ? true
      : rawStatus === false || rawStatus === 0 || rawStatus === "0"
        ? false
        : null;

  if (!Number.isSafeInteger(id_carrera) || id_carrera < 1) {
    errors.id_carrera = "Selecciona una carrera válida.";
  }
  if (!nombre) errors.nombre = "El nombre del plan es obligatorio.";
  else if (nombre.length > 200) errors.nombre = "El nombre no debe exceder 200 caracteres.";
  if (clave.length > 30) errors.clave = "La clave no debe exceder 30 caracteres.";
  if (version.length > 50) errors.version = "La versión no debe exceder 50 caracteres.";
  if (vigente_desde && !isDate(vigente_desde)) errors.vigente_desde = "La fecha inicial no es válida.";
  if (vigente_hasta && !isDate(vigente_hasta)) errors.vigente_hasta = "La fecha final no es válida.";
  if (
    vigente_desde &&
    vigente_hasta &&
    isDate(vigente_desde) &&
    isDate(vigente_hasta) &&
    vigente_desde > vigente_hasta
  ) {
    errors.vigente_hasta = "La fecha final debe ser igual o posterior a la fecha inicial.";
  }
  if (estatus === null) errors.estatus = "Estatus inválido.";
  if (Object.keys(errors).length) return { errors };
  if (estatus === null) return { errors: { estatus: "Estatus inválido." } };
  return {
    data: {
      id_carrera,
      clave: clave || null,
      nombre,
      version: version || null,
      vigente_desde: vigente_desde || null,
      vigente_hasta: vigente_hasta || null,
      estatus,
    },
    errors,
  };
}
