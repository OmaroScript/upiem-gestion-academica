import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateZonaPagadoraInput } from "@/lib/zonas-pagadoras";

export const runtime = "nodejs";

async function descriptionExists(description: string, exceptId?: number) {
  const rows = await getPrismaClient().$queryRaw<{ id_zp: number }[]>(
    exceptId === undefined
      ? Prisma.sql`SELECT id_zp FROM cat_zona_pagadora WHERE LOWER(descripcion) = LOWER(${description}) LIMIT 1`
      : Prisma.sql`SELECT id_zp FROM cat_zona_pagadora WHERE LOWER(descripcion) = LOWER(${description}) AND id_zp <> ${exceptId} LIMIT 1`,
  );
  return rows.length > 0;
}

export async function GET() {
  const data = await getPrismaClient().catZonaPagadora.findMany({
    orderBy: { id_zp: "asc" },
  });
  return NextResponse.json({ data });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
  }
  const validation = validateZonaPagadoraInput(body);
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos.", errors: validation.errors }, { status: 400 });
  }
  const data = validation.data;
  const prisma = getPrismaClient();
  const [idExists, nameExists] = await Promise.all([
    prisma.catZonaPagadora.findUnique({ where: { id_zp: data.id_zp }, select: { id_zp: true } }),
    descriptionExists(data.descripcion),
  ]);
  const errors: Record<string, string> = {};
  if (idExists) errors.id_zp = "Ya existe una zona pagadora con ese ID ZP.";
  if (nameExists) errors.descripcion = "Ya existe una zona pagadora con esa descripción.";
  if (Object.keys(errors).length) {
    return NextResponse.json({ ok: false, msg: "La zona pagadora ya existe.", errors }, { status: 409 });
  }
  try {
    await prisma.catZonaPagadora.create({ data });
    return NextResponse.json({ ok: true, msg: "Zona pagadora registrada correctamente." }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ ok: false, msg: "Ya existe una zona pagadora con ese ID ZP.", errors: { id_zp: "Este ID ZP ya está registrado." } }, { status: 409 });
    }
    throw error;
  }
}
