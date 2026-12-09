export type TipoAulaInput = {
  nombre: string;
  estatus: boolean;
};

export function validateTipoAulaInput(value: unknown): {
  data?: TipoAulaInput;
  errors: Record<string, string>;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }

  const payload = value as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const nombre = typeof payload.nombre === "string" ? payload.nombre.trim().toUpperCase() : "";
  const rawStatus = payload.estatus ?? true;
  let estatus: boolean;

  if (rawStatus === true || rawStatus === 1 || rawStatus === "1") {
    estatus = true;
  } else if (rawStatus === false || rawStatus === 0 || rawStatus === "0") {
    estatus = false;
  } else {
    estatus = true;
    errors.estatus = "Estatus inválido.";
  }

  if (!nombre) errors.nombre = "El nombre es obligatorio.";
  if (nombre.length > 80) {
    errors.nombre = "El nombre no debe exceder 80 caracteres.";
  }

  if (Object.keys(errors).length > 0) return { errors };
  return { data: { nombre, estatus }, errors };
}
