export type GrupoInput = {
  grupo: string;
  semestre: number;
  id_carrera: number;
  id_modalidad: number;
  id_turno: number;
  estatus: boolean;
};

export function validateGrupoInput(value: unknown): {
  data?: GrupoInput;
  errors: Record<string, string>;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }
  const payload = value as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const grupo = typeof payload.grupo === "string" ? payload.grupo.trim() : "";
  const semestre = Number(payload.semestre);
  const id_carrera = Number(payload.id_carrera);
  const id_modalidad = Number(payload.id_modalidad);
  const id_turno = Number(payload.id_turno);
  const rawStatus = payload.estatus ?? true;
  const estatus =
    rawStatus === true || rawStatus === 1 || rawStatus === "1"
      ? true
      : rawStatus === false || rawStatus === 0 || rawStatus === "0"
        ? false
        : null;

  if (!grupo) errors.grupo = "El grupo es obligatorio.";
  else if (grupo.length > 30) errors.grupo = "El grupo no debe exceder 30 caracteres.";
  if (!Number.isInteger(semestre) || semestre < 1 || semestre > 12) {
    errors.semestre = "El semestre debe estar entre 1 y 12.";
  }
  for (const [field, id] of [
    ["id_carrera", id_carrera],
    ["id_modalidad", id_modalidad],
    ["id_turno", id_turno],
  ] as const) {
    if (!Number.isSafeInteger(id) || id < 1) {
      errors[field] = "Selecciona una opción válida.";
    }
  }
  if (estatus === null) errors.estatus = "Estatus inválido.";
  if (Object.keys(errors).length) return { errors };
  if (estatus === null) return { errors: { estatus: "Estatus inválido." } };
  return {
    data: { grupo, semestre, id_carrera, id_modalidad, id_turno, estatus },
    errors,
  };
}
