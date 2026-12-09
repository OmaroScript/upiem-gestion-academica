export type PlazaDocenteInput = {
  cve_cateogria: string;
  nombre: string;
  hrs_base: string;
  hrs_min_frente_grupo_base: string;
  hrs_max_frente_grupo_base: string;
  hrs_min_descarga: string;
  hrs_max_descarga: string;
};

const hourFields = [
  ["hrs_base", "Horas base"],
  ["hrs_min_frente_grupo_base", "Horas mínimas frente a grupo"],
  ["hrs_max_frente_grupo_base", "Horas máximas frente a grupo"],
  ["hrs_min_descarga", "Horas mínimas de descarga"],
  ["hrs_max_descarga", "Horas máximas de descarga"],
] as const;

function parseHours(value: unknown, key: string, label: string, errors: Record<string, string>) {
  if ((typeof value !== "string" && typeof value !== "number") || String(value).trim() === "") {
    errors[key] = `El campo "${label}" es obligatorio y debe ser numérico.`;
    return null;
  }
  const raw = String(value).trim().replace(",", ".");
  if (!/^-?\d+(?:\.\d+)?$/.test(raw)) {
    errors[key] = `El campo "${label}" debe ser numérico con formato válido.`;
    return null;
  }
  const negative = raw.startsWith("-");
  const [whole, fraction = ""] = (negative ? raw.slice(1) : raw).split(".");
  let cents =
    BigInt(whole) * BigInt(100) +
    BigInt(fraction.padEnd(2, "0").slice(0, 2) || "0");
  if (fraction.length > 2 && Number(fraction[2]) >= 5) cents += BigInt(1);
  if (cents > BigInt(99999)) {
    errors[key] = `El campo "${label}" no puede exceder 999.99.`;
    return null;
  }
  const formatted = `${cents / BigInt(100)}.${(cents % BigInt(100)).toString().padStart(2, "0")}`;
  return negative && cents > BigInt(0) ? `-${formatted}` : formatted;
}

export function validatePlazaDocenteInput(value: unknown): {
  data?: PlazaDocenteInput;
  errors: Record<string, string>;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }
  const payload = value as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const cve_cateogria = typeof payload.cve_cateogria === "string" ? payload.cve_cateogria.trim().toUpperCase() : "";
  const nombre = typeof payload.nombre === "string" ? payload.nombre.trim().toUpperCase() : "";
  const hours = Object.fromEntries(
    hourFields.map(([key, label]) => [key, parseHours(payload[key], key, label, errors)]),
  ) as Record<(typeof hourFields)[number][0], string | null>;

  if (!cve_cateogria) errors.cve_cateogria = "La clave de categoría es obligatoria.";
  else if (cve_cateogria.length > 6) errors.cve_cateogria = "La clave de categoría no puede exceder 6 caracteres.";
  if (!nombre) errors.nombre = "El nombre es obligatorio.";
  else if (nombre.length > 150) errors.nombre = "El nombre no puede exceder 150 caracteres.";

  if (hourFields.every(([key]) => hours[key] !== null)) {
    const cents = (key: (typeof hourFields)[number][0]) => BigInt(Math.round(Number(hours[key]) * 100));
    const base = cents("hrs_base");
    const minGroup = cents("hrs_min_frente_grupo_base");
    const maxGroup = cents("hrs_max_frente_grupo_base");
    const minRelease = cents("hrs_min_descarga");
    const maxRelease = cents("hrs_max_descarga");
    if (base < BigInt(1)) errors.hrs_base = "Las horas base deben ser mayores que 0.00.";
    if (base > BigInt(4000)) errors.hrs_base = "Las horas base no pueden exceder 40.00.";
    if (minGroup > maxGroup) errors.hrs_min_frente_grupo_base = "Las horas mínimas frente a grupo no pueden ser mayores que las máximas.";
    if (minRelease > maxRelease) errors.hrs_min_descarga = "Las horas mínimas de descarga no pueden ser mayores que las máximas.";
    if (minGroup > base || maxGroup > base) errors.hrs_max_frente_grupo_base = "Las horas frente a grupo no pueden exceder las horas base.";
    if (minRelease > base || maxRelease > base) errors.hrs_max_descarga = "Las horas de descarga no pueden exceder las horas base.";
    if (minGroup + maxRelease !== base) {
      errors.hrs_max_descarga = "Las horas mínimas frente a grupo más las horas máximas de descarga deben ser iguales a las horas base.";
    }
    if (maxGroup + minRelease !== base) {
      errors.hrs_min_descarga = "Las horas máximas frente a grupo más las horas mínimas de descarga deben ser iguales a las horas base.";
    }
  }

  if (Object.keys(errors).length) return { errors };
  return {
    data: {
      cve_cateogria,
      nombre,
      hrs_base: hours.hrs_base!,
      hrs_min_frente_grupo_base: hours.hrs_min_frente_grupo_base!,
      hrs_max_frente_grupo_base: hours.hrs_max_frente_grupo_base!,
      hrs_min_descarga: hours.hrs_min_descarga!,
      hrs_max_descarga: hours.hrs_max_descarga!,
    },
    errors,
  };
}
