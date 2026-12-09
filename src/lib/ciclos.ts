export type CicloInput = {
  nombre: string;
  fecha_inicio: string;
  fecha_fin: string;
  vigente: boolean;
  estatus: boolean;
};

export function validateCicloInput(value: unknown): {
  data?: CicloInput;
  errors: Record<string, string>;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }

  const payload = value as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const nombre = typeof payload.nombre === "string" ? payload.nombre.trim() : "";
  const fecha_inicio =
    typeof payload.fecha_inicio === "string" ? payload.fecha_inicio : "";
  const fecha_fin = typeof payload.fecha_fin === "string" ? payload.fecha_fin : "";
  const parseBoolean = (field: "vigente" | "estatus") => {
    const raw = payload[field];
    if (raw === true || raw === 1 || raw === "1") return true;
    if (raw === false || raw === 0 || raw === "0") return false;
    errors[field] = "Valor inválido.";
    return false;
  };
  const vigente = parseBoolean("vigente");
  const estatus = parseBoolean("estatus");
  const validDate = (date: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(`${date}T00:00:00.000Z`)) &&
    new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) === date;

  if (!nombre) errors.nombre = "El nombre es obligatorio.";
  if (nombre.length > 10) errors.nombre = "El nombre no debe exceder 10 caracteres.";
  if (!validDate(fecha_inicio)) errors.fecha_inicio = "La fecha de inicio no es válida.";
  if (!validDate(fecha_fin)) errors.fecha_fin = "La fecha de fin no es válida.";
  if (validDate(fecha_inicio) && validDate(fecha_fin) && fecha_inicio > fecha_fin) {
    errors.fecha_fin = "La fecha de fin debe ser igual o posterior al inicio.";
  }

  if (Object.keys(errors).length > 0) return { errors };
  return {
    data: { nombre, fecha_inicio, fecha_fin, vigente, estatus },
    errors,
  };
}
