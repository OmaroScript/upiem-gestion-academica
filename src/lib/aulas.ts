export type AulaInput = {
  clave: string;
  nombre: string;
  id_tipo_aula: number | null;
  capacidad: number | null;
  edificio: string | null;
  piso: string | null;
  estatus: 0 | 1;
};

export type AulaValidation = {
  data?: AulaInput;
  errors: Record<string, string>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateAulaInput(value: unknown): AulaValidation {
  if (!isRecord(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }

  const errors: Record<string, string> = {};
  const clave = typeof value.clave === "string" ? value.clave.trim().toUpperCase() : "";
  const nombre = typeof value.nombre === "string" ? value.nombre.trim() : "";
  const rawEdificio = value.edificio;
  const rawPiso = value.piso;
  const edificio =
    typeof rawEdificio === "string" ? rawEdificio.trim() || null : null;
  const piso = typeof rawPiso === "string" ? rawPiso.trim() || null : null;
  const rawStatus = value.estatus ?? 1;
  const statusValue =
    rawStatus === 0 || rawStatus === "0"
      ? 0
      : rawStatus === 1 || rawStatus === "1"
        ? 1
        : null;
  const estatus = statusValue ?? 1;

  if (!clave) errors.clave = "La clave es obligatoria.";
  if (clave.length > 30) errors.clave = "La clave no debe exceder 30 caracteres.";
  if (!nombre) errors.nombre = "El nombre es obligatorio.";
  if (nombre.length > 120) {
    errors.nombre = "El nombre no debe exceder 120 caracteres.";
  }
  if (statusValue === null) errors.estatus = "Estatus inválido.";
  if (rawEdificio != null && typeof rawEdificio !== "string") {
    errors.edificio = "El edificio debe ser texto.";
  }
  if (rawPiso != null && typeof rawPiso !== "string") {
    errors.piso = "El piso debe ser texto.";
  }
  if (edificio && edificio.length > 120) {
    errors.edificio = "El edificio no debe exceder 120 caracteres.";
  }
  if (piso && piso.length > 30) {
    errors.piso = "El piso no debe exceder 30 caracteres.";
  }

  let id_tipo_aula: number | null = null;
  const rawTypeId = value.id_tipo_aula;
  if (
    rawTypeId !== null &&
    rawTypeId !== undefined &&
    !(typeof rawTypeId === "string" && rawTypeId.trim() === "")
  ) {
    const typeId =
      typeof rawTypeId === "number"
        ? rawTypeId
        : typeof rawTypeId === "string" && /^\d+$/.test(rawTypeId.trim())
          ? Number(rawTypeId)
          : NaN;
    if (!Number.isSafeInteger(typeId) || typeId < 1) {
      errors.id_tipo_aula = "Tipo de aula inválido.";
    } else {
      id_tipo_aula = typeId;
    }
  }

  if (estatus === 1 && id_tipo_aula === null) {
    errors.id_tipo_aula = "Selecciona un tipo de aula para las aulas activas.";
  }

  let capacidad: number | null = null;
  const rawCapacity = value.capacidad;
  if (
    rawCapacity !== null &&
    rawCapacity !== undefined &&
    !(typeof rawCapacity === "string" && rawCapacity.trim() === "")
  ) {
    const parsedCapacity =
      typeof rawCapacity === "number"
        ? rawCapacity
        : typeof rawCapacity === "string" && /^\d+$/.test(rawCapacity.trim())
          ? Number(rawCapacity)
          : NaN;
    if (!Number.isSafeInteger(parsedCapacity) || parsedCapacity <= 0) {
      errors.capacidad = "La capacidad debe ser un entero mayor que cero.";
    } else {
      capacidad = parsedCapacity;
    }
  }

  if (Object.keys(errors).length > 0) return { errors };

  return {
    errors,
    data: { clave, nombre, id_tipo_aula, capacidad, edificio, piso, estatus },
  };
}
