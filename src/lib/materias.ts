export type MateriaInput = {
  clave_estructura: string;
  id_especialidad_asignatura: number;
  id_tipo_aula: number;
  id_academia: number;
  clave_materia: string;
  titular_materia: boolean;
  nombre: string;
  creditos: string | null;
  horas_teoria: string | null;
  horas_practica: string | null;
  estatus: boolean;
};

function parseDecimal(value: unknown, field: string, errors: Record<string, string>) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" && typeof value !== "number") {
    errors[field] = "El valor debe ser numérico.";
    return null;
  }
  const raw = String(value).trim().replace(",", ".");
  if (!raw) return null;
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(raw)) {
    errors[field] = "Ingresa un número válido (máximo 999.99).";
    return null;
  }
  return Number(raw).toFixed(2);
}

function parseBoolean(value: unknown, fallback: boolean) {
  if (value === undefined || value === null || value === "") return fallback;
  if (value === true || value === 1 || value === "1" || value === "true" || value === "True" || value === "on" || value === "yes") return true;
  if (value === false || value === 0 || value === "0" || value === "false" || value === "False" || value === "off" || value === "no") return false;
  return null;
}

export function validateMateriaInput(value: unknown): {
  data?: MateriaInput;
  errors: Record<string, string>;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }
  const payload = value as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const clave_estructura = typeof payload.clave_estructura === "string" ? payload.clave_estructura.trim().toUpperCase() : "";
  const clave_materia = typeof payload.clave_materia === "string" ? payload.clave_materia.trim().toUpperCase() : "";
  const nombre = typeof payload.nombre === "string" ? payload.nombre.trim().toUpperCase() : "";
  const id_especialidad_asignatura = Number(payload.id_especialidad_asignatura);
  const id_tipo_aula = Number(payload.id_tipo_aula);
  const id_academia = Number(payload.id_academia);
  const titular_materia = parseBoolean(payload.titular_materia, true);
  const estatus = parseBoolean(payload.estatus, true);
  const creditos = parseDecimal(payload.creditos, "creditos", errors);
  const horas_teoria = parseDecimal(payload.horas_teoria, "horas_teoria", errors);
  const horas_practica = parseDecimal(payload.horas_practica, "horas_practica", errors);

  if (!clave_estructura) errors.clave_estructura = "La clave de estructura es obligatoria.";
  else if (clave_estructura.length > 30) errors.clave_estructura = "La clave de estructura no puede exceder 30 caracteres.";
  if (!Number.isSafeInteger(id_especialidad_asignatura) || id_especialidad_asignatura < 1) {
    errors.id_especialidad_asignatura = "La especialidad de asignatura es obligatoria y debe ser válida.";
  }
  if (!Number.isSafeInteger(id_tipo_aula) || id_tipo_aula < 1) {
    errors.id_tipo_aula = "El tipo de aula es obligatorio y debe ser válido.";
  }
  if (!Number.isSafeInteger(id_academia) || id_academia < 1) {
    errors.id_academia = "La academia es obligatoria y debe ser válida.";
  }
  if (!clave_materia) errors.clave_materia = "La clave de materia es obligatoria.";
  else if (clave_materia.length > 5) errors.clave_materia = "La clave de materia no puede exceder 5 caracteres.";
  if (!nombre) errors.nombre = "El nombre es obligatorio.";
  else if (nombre.length > 250) errors.nombre = "El nombre no puede exceder 250 caracteres.";
  if (titular_materia === null) errors.titular_materia = "El valor de titular de materia no es válido.";
  if (estatus === null) errors.estatus = "Estatus inválido.";
  if (Object.keys(errors).length) return { errors };
  if (titular_materia === null || estatus === null) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }
  return {
    data: {
      clave_estructura,
      id_especialidad_asignatura,
      id_tipo_aula,
      id_academia,
      clave_materia,
      titular_materia,
      nombre,
      creditos,
      horas_teoria,
      horas_practica,
      estatus,
    },
    errors,
  };
}
