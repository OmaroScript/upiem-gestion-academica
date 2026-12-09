export type TurnoInput = {
  clave: string;
  nombre: string;
  estatus: boolean;
};

export function validateTurnoInput(value: unknown): {
  data?: TurnoInput;
  errors: Record<string, string>;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }
  const payload = value as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const clave = typeof payload.clave === "string" ? payload.clave.trim().toUpperCase() : "";
  const nombre = typeof payload.nombre === "string" ? payload.nombre.trim().toUpperCase() : "";
  const rawStatus = payload.estatus ?? true;
  const estatus =
    rawStatus === true || rawStatus === 1 || rawStatus === "1"
      ? true
      : rawStatus === false || rawStatus === 0 || rawStatus === "0"
        ? false
        : null;

  if (!clave) errors.clave = "La clave es obligatoria.";
  if (clave.length !== 1) errors.clave = "La clave debe tener exactamente 1 carácter.";
  if (!["M", "V", "O", "X"].includes(clave)) {
    errors.clave = "La clave debe ser M, V, O o X.";
  }
  if (!nombre) errors.nombre = "El nombre es obligatorio.";
  if (nombre.length > 50) errors.nombre = "El nombre no debe exceder 50 caracteres.";
  if (estatus === null) errors.estatus = "Estatus inválido.";
  if (Object.keys(errors).length) return { errors };
  if (estatus === null) return { errors: { estatus: "Estatus inválido." } };
  return { data: { clave, nombre, estatus }, errors };
}

export type TurnoRangoInput = {
  id_turno: number;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  estatus: boolean;
};

export function validateTurnoRangoInput(value: unknown): {
  data?: TurnoRangoInput;
  errors: Record<string, string>;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }
  const payload = value as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const id_turno = Number(payload.id_turno);
  const dia_semana = Number(payload.dia_semana);
  const hora_inicio =
    typeof payload.hora_inicio === "string" ? payload.hora_inicio : "";
  const hora_fin = typeof payload.hora_fin === "string" ? payload.hora_fin : "";
  const rawStatus = payload.estatus ?? true;
  const estatus =
    rawStatus === true || rawStatus === 1 || rawStatus === "1"
      ? true
      : rawStatus === false || rawStatus === 0 || rawStatus === "0"
        ? false
        : null;
  const validTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

  if (!Number.isSafeInteger(id_turno) || id_turno < 1) {
    errors.id_turno = "Selecciona un turno válido.";
  }
  if (!Number.isInteger(dia_semana) || dia_semana < 1 || dia_semana > 7) {
    errors.dia_semana = "El día debe estar entre 1 y 7.";
  }
  if (!validTime(hora_inicio)) errors.hora_inicio = "La hora de inicio no es válida.";
  if (!validTime(hora_fin)) errors.hora_fin = "La hora de fin no es válida.";
  if (validTime(hora_inicio) && validTime(hora_fin) && hora_inicio >= hora_fin) {
    errors.hora_fin = "La hora de fin debe ser posterior al inicio.";
  }
  if (estatus === null) errors.estatus = "Estatus inválido.";
  if (Object.keys(errors).length) return { errors };
  if (estatus === null) return { errors: { estatus: "Estatus inválido." } };
  return {
    data: {
      id_turno,
      dia_semana,
      hora_inicio,
      hora_fin,
      estatus,
    },
    errors,
  };
}
