export type CarreraInput = {
  clave: string | null;
  nombre: string;
  id_nivel_academico: number | null;
  estatus: 0 | 1;
};

export function validateCarreraInput(value: unknown): {
  data?: CarreraInput;
  errors: Record<string, string>;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }

  const payload = value as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const clave = typeof payload.clave === "string" ? payload.clave.trim() : "";
  const nombre = typeof payload.nombre === "string" ? payload.nombre.trim() : "";
  const rawStatus = payload.estatus ?? 1;
  const status =
    rawStatus === 0 || rawStatus === "0"
      ? 0
      : rawStatus === 1 || rawStatus === "1"
        ? 1
        : null;
  const estatus = status ?? 1;

  if (clave.length > 20) errors.clave = "La clave no debe exceder 20 caracteres.";
  if (!nombre) errors.nombre = "El nombre es obligatorio.";
  if (nombre.length > 200) {
    errors.nombre = "El nombre no debe exceder 200 caracteres.";
  }
  if (status === null) errors.estatus = "Estatus inválido.";

  let id_nivel_academico: number | null = null;
  const rawLevel = payload.id_nivel_academico;
  if (
    rawLevel !== null &&
    rawLevel !== undefined &&
    !(typeof rawLevel === "string" && rawLevel.trim() === "")
  ) {
    const levelId =
      typeof rawLevel === "number"
        ? rawLevel
        : typeof rawLevel === "string" && /^\d+$/.test(rawLevel.trim())
          ? Number(rawLevel)
          : NaN;
    if (!Number.isSafeInteger(levelId) || levelId < 1) {
      errors.id_nivel_academico = "Nivel académico no válido.";
    } else {
      id_nivel_academico = levelId;
    }
  }

  if (estatus === 1 && id_nivel_academico === null) {
    errors.id_nivel_academico =
      "Selecciona un nivel académico (obligatorio cuando está ACTIVO).";
  }

  if (Object.keys(errors).length > 0) return { errors };
  return {
    data: {
      clave: clave || null,
      nombre,
      id_nivel_academico,
      estatus,
    },
    errors,
  };
}
