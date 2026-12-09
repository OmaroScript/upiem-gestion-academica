export type CatalogField = {
  key: string;
  label: string;
  type: "text" | "boolean" | "choice";
  required?: boolean;
  maxLength?: number;
  uppercase?: boolean;
  choices?: readonly string[];
};

export type BasicCatalog = {
  slug: string;
  label: string;
  table: string;
  primaryKey: string;
  fields: readonly CatalogField[];
  uniqueFields: readonly string[];
};

const status: CatalogField = {
  key: "estatus",
  label: "Estatus",
  type: "boolean",
  required: true,
};

export const basicCatalogs = [
  {
    slug: "modalidades",
    label: "Modalidades",
    table: "cat_modalidad",
    primaryKey: "id_modalidad",
    fields: [
      { key: "nombre", label: "Nombre", type: "text", required: true, maxLength: 50, uppercase: true },
      status,
    ],
    uniqueFields: ["nombre"],
  },
  {
    slug: "academias",
    label: "Academias",
    table: "cat_academias_licenciatura",
    primaryKey: "id_academia",
    fields: [
      { key: "nombre", label: "Nombre", type: "text", required: true, maxLength: 100, uppercase: true },
      status,
    ],
    uniqueFields: ["nombre"],
  },
  {
    slug: "especialidades",
    label: "Especialidades de asignatura",
    table: "cat_especialidad_asignatura",
    primaryKey: "id_especialidad_asignatura",
    fields: [
      { key: "especialidad", label: "Clave de especialidad", type: "text", required: true, maxLength: 1, uppercase: true },
      { key: "nombre", label: "Nombre", type: "text", required: true, maxLength: 50, uppercase: true },
      status,
    ],
    uniqueFields: ["nombre"],
  },
  {
    slug: "roles-docente",
    label: "Roles docentes",
    table: "cat_rol_docente",
    primaryKey: "id_rol_docente",
    fields: [
      { key: "nombre", label: "Nombre", type: "text", required: true, maxLength: 30, uppercase: true },
      status,
    ],
    uniqueFields: ["nombre"],
  },
  {
    slug: "tipos-docente",
    label: "Tipos de docente",
    table: "cat_tipo_docente",
    primaryKey: "id_tipo_docente",
    fields: [
      { key: "nombre", label: "Nombre", type: "text", required: true, maxLength: 30, uppercase: true },
      status,
    ],
    uniqueFields: ["nombre"],
  },
  {
    slug: "niveles-estudio",
    label: "Niveles máximos de estudios",
    table: "cat_nivel_max_estudios",
    primaryKey: "id_nivel_estudios",
    fields: [
      { key: "clave", label: "Clave", type: "text", required: true, maxLength: 1, uppercase: true },
      { key: "nombre", label: "Nombre", type: "text", required: true, maxLength: 45, uppercase: true },
      status,
    ],
    uniqueFields: ["clave"],
  },
] satisfies readonly BasicCatalog[];

export function getBasicCatalog(slug: string) {
  return basicCatalogs.find((catalog) => catalog.slug === slug);
}

export function validateBasicCatalogInput(
  catalog: BasicCatalog,
  value: unknown,
): { data?: Record<string, string | boolean>; errors: Record<string, string> } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { errors: { form: "Los datos enviados no son válidos." } };
  }

  const payload = value as Record<string, unknown>;
  const data: Record<string, string | boolean> = {};
  const errors: Record<string, string> = {};
  for (const field of catalog.fields) {
    const raw = payload[field.key];
    if (field.type === "boolean") {
      if (raw === true || raw === 1 || raw === "1") {
        data[field.key] = true;
      } else if (raw === false || raw === 0 || raw === "0") {
        data[field.key] = false;
      } else {
        errors[field.key] = "Estatus inválido.";
      }
      continue;
    }

    if (typeof raw !== "string") {
      if (!field.required && (raw === null || raw === undefined)) continue;
      errors[field.key] = `${field.label} es obligatorio.`;
      continue;
    }

    const normalized = field.uppercase ? raw.trim().toUpperCase() : raw.trim();
    if (field.required && !normalized) {
      errors[field.key] = `${field.label} es obligatorio.`;
    } else if (field.maxLength && normalized.length > field.maxLength) {
      errors[field.key] = `${field.label} no debe exceder ${field.maxLength} caracteres.`;
    } else if (field.type === "choice" && !field.choices?.includes(normalized)) {
      errors[field.key] = `${field.label} no es válido.`;
    } else {
      data[field.key] = normalized;
    }
  }

  return Object.keys(errors).length ? { errors } : { data, errors };
}
