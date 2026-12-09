import { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/prisma";
import {
  validateBasicCatalogInput,
  type BasicCatalog,
} from "@/lib/catalog-definitions";

function quoteIdentifier(identifier: string) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(identifier)) {
    throw new Error("Invalid internal catalog identifier.");
  }
  return `"${identifier}"`;
}

function isUniqueConstraintViolation(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  return (
    error.code === "P2002" ||
    (error.code === "P2010" && error.meta?.code === "23505")
  );
}

function duplicateResponse(catalog: BasicCatalog, field: string) {
  return {
    status: 409,
    body: {
      ok: false,
      msg: `Ya existe un registro de ${catalog.label} con ese valor.`,
      errors: { [field]: "Este valor ya está registrado." },
    },
  };
}

async function findDuplicate(
  catalog: BasicCatalog,
  data: Record<string, string | boolean>,
  excludeId?: number,
) {
  const prisma = getPrismaClient();
  for (const key of catalog.uniqueFields) {
    const value = data[key];
    if (value === undefined) continue;
    const where = excludeId === undefined
      ? Prisma.sql`WHERE LOWER(${Prisma.raw(quoteIdentifier(key))}) = LOWER(${value})`
      : Prisma.sql`WHERE LOWER(${Prisma.raw(quoteIdentifier(key))}) = LOWER(${value}) AND ${Prisma.raw(quoteIdentifier(catalog.primaryKey))} <> ${excludeId}`;
    const rows = await prisma.$queryRaw<{ id: number }[]>(
      Prisma.sql`SELECT ${Prisma.raw(quoteIdentifier(catalog.primaryKey))} AS id FROM ${Prisma.raw(quoteIdentifier(catalog.table))} ${where} LIMIT 1`,
    );
    if (rows.length) return key;
  }
  return null;
}

export async function listBasicCatalog(catalog: BasicCatalog) {
  const columns = catalog.fields.map((field) => quoteIdentifier(field.key));
  return getPrismaClient().$queryRaw<Record<string, unknown>[]>(
    Prisma.sql`SELECT ${Prisma.raw(`${quoteIdentifier(catalog.primaryKey)} AS "id", ${columns.join(", ")}`)} FROM ${Prisma.raw(quoteIdentifier(catalog.table))} ORDER BY ${Prisma.raw(quoteIdentifier(catalog.fields[0].key))}`,
  );
}

export async function createBasicCatalogRecord(catalog: BasicCatalog, payload: unknown) {
  const validation = validateBasicCatalogInput(catalog, payload);
  if (!validation.data) {
    return { status: 400, body: { ok: false, msg: "Revisa los campos.", errors: validation.errors } };
  }

  const duplicate = await findDuplicate(catalog, validation.data);
  if (duplicate) {
    return {
      status: 409,
      body: {
        ok: false,
        msg: `Ya existe un registro con ese valor de ${duplicate}.`,
        errors: { [duplicate]: "Este valor ya está registrado." },
      },
    };
  }

  const columns = Object.keys(validation.data);
  const values = columns.map((key) => validation.data![key]);
  try {
    await getPrismaClient().$executeRaw(
      Prisma.sql`INSERT INTO ${Prisma.raw(quoteIdentifier(catalog.table))} (${Prisma.raw(columns.map(quoteIdentifier).join(", "))}) VALUES (${Prisma.join(values)})`,
    );
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return duplicateResponse(catalog, duplicate ?? catalog.uniqueFields[0]);
    }
    throw error;
  }
  return { status: 201, body: { ok: true, msg: `${catalog.label} registrado correctamente.` } };
}

export async function updateBasicCatalogRecord(
  catalog: BasicCatalog,
  id: number,
  payload: unknown,
) {
  const validation = validateBasicCatalogInput(catalog, payload);
  if (!validation.data) {
    return { status: 400, body: { ok: false, msg: "Revisa los campos.", errors: validation.errors } };
  }

  const prisma = getPrismaClient();
  const existing = await prisma.$queryRaw<{ id: number }[]>(
    Prisma.sql`SELECT ${Prisma.raw(quoteIdentifier(catalog.primaryKey))} AS id FROM ${Prisma.raw(quoteIdentifier(catalog.table))} WHERE ${Prisma.raw(quoteIdentifier(catalog.primaryKey))} = ${id} LIMIT 1`,
  );
  if (!existing.length) {
    return { status: 404, body: { ok: false, msg: `${catalog.label} no encontrado.` } };
  }

  const duplicate = await findDuplicate(catalog, validation.data, id);
  if (duplicate) {
    return {
      status: 409,
      body: {
        ok: false,
        msg: `Ya existe otro registro con ese valor de ${duplicate}.`,
        errors: { [duplicate]: "Este valor ya está registrado." },
      },
    };
  }

  const assignments = Object.entries(validation.data).map(
    ([key, value]) => Prisma.sql`${Prisma.raw(quoteIdentifier(key))} = ${value}`,
  );
  try {
    await prisma.$executeRaw(
      Prisma.sql`UPDATE ${Prisma.raw(quoteIdentifier(catalog.table))} SET ${Prisma.join(assignments)} WHERE ${Prisma.raw(quoteIdentifier(catalog.primaryKey))} = ${id}`,
    );
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return duplicateResponse(catalog, duplicate ?? catalog.uniqueFields[0]);
    }
    throw error;
  }
  return { status: 200, body: { ok: true, msg: `${catalog.label} actualizado correctamente.` } };
}

export async function deactivateBasicCatalogRecord(catalog: BasicCatalog, id: number) {
  const prisma = getPrismaClient();
  const existing = await prisma.$queryRaw<{ estatus: boolean | number }[]>(
    Prisma.sql`SELECT ${Prisma.raw(quoteIdentifier("estatus"))} AS estatus FROM ${Prisma.raw(quoteIdentifier(catalog.table))} WHERE ${Prisma.raw(quoteIdentifier(catalog.primaryKey))} = ${id} LIMIT 1`,
  );
  if (!existing.length) {
    return { status: 404, body: { ok: false, msg: `${catalog.label} no encontrado.` } };
  }
  await prisma.$executeRaw(
    Prisma.sql`UPDATE ${Prisma.raw(quoteIdentifier(catalog.table))} SET ${Prisma.raw(quoteIdentifier("estatus"))} = false WHERE ${Prisma.raw(quoteIdentifier(catalog.primaryKey))} = ${id}`,
  );
  return { status: 200, body: { ok: true, msg: `${catalog.label} desactivado correctamente.` } };
}
