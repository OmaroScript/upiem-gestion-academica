export type ZonaPagadoraInput = {
  id_zp: number;
  ur: string | null;
  descripcion: string;
  subunidad: string;
  programa: string;
  estatus: boolean;
};

export function validateZonaPagadoraInput(value: unknown, isUpdate = false): {
  data?: ZonaPagadoraInput;
  errors: Record<string, string>;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }
  const payload = value as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const id_zp = Number(payload.id_zp);
  const ur = typeof payload.ur === "string" ? payload.ur.trim().toUpperCase() : "";
  const descripcion = typeof payload.descripcion === "string" ? payload.descripcion.trim().toUpperCase() : "";
  const subunidad = typeof payload.subunidad === "string" ? payload.subunidad.trim().toUpperCase() : "";
  const programa = typeof payload.programa === "string" ? payload.programa.trim().toUpperCase() : "";
  const rawStatus = payload.estatus;
  const estatus =
    rawStatus === true || rawStatus === 1 || rawStatus === "1"
      ? true
      : rawStatus === false || rawStatus === 0 || rawStatus === "0"
        ? false
        : null;

  if (!isUpdate && (!Number.isSafeInteger(id_zp) || id_zp < 1)) errors.id_zp = "El ID ZP es obligatorio y debe ser numérico.";
  if (ur.length > 7) errors.ur = "La UR no puede exceder 7 caracteres.";
  if (!descripcion) errors.descripcion = "La descripción es obligatoria.";
  else if (descripcion.length > 150) errors.descripcion = "La descripción no puede exceder 150 caracteres.";
  if (!subunidad) errors.subunidad = "La subunidad es obligatoria.";
  else if (subunidad.length > 2) errors.subunidad = "La subunidad no puede exceder 2 caracteres.";
  if (!programa) errors.programa = "El programa es obligatorio.";
  else if (programa.length > 2) errors.programa = "El programa no puede exceder 2 caracteres.";
  if (estatus === null) errors.estatus = "El estatus es obligatorio.";
  if (Object.keys(errors).length) return { errors };
  if (estatus === null) return { errors: { estatus: "El estatus es obligatorio." } };
  return {
    data: { id_zp, ur: ur || null, descripcion, subunidad, programa, estatus },
    errors,
  };
}
