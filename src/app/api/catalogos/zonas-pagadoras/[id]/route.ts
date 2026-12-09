import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateZonaPagadoraInput } from "@/lib/zonas-pagadoras";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

async function parseId(params: RouteContext["params"]) {
  const { id } = await params;
  const parsed = Number(id);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function hasPlazaAssociation(id: number) {
  const rows = await getPrismaClient().$queryRaw<{ linked: number }[]>(
    Prisma.sql`SELECT 1 AS linked FROM aso_plaza_docente WHERE id_zp = ${id} LIMIT 1`,
  );
  return rows.length > 0;
}

export async function PATCH(request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador de la zona pagadora no es válido." }, { status: 400 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
  }
  const validation = validateZonaPagadoraInput(
    typeof body === "object" && body !== null && !Array.isArray(body)
      ? { ...body, id_zp: id }
      : body,
    true,
  );
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos.", errors: validation.errors }, { status: 400 });
  }
  const data = validation.data;
  const prisma = getPrismaClient();
  const existing = await prisma.catZonaPagadora.findUnique({ where: { id_zp: id }, select: { id_zp: true } });
  if (!existing) {
    return NextResponse.json({ ok: false, msg: "La zona pagadora solicitada no existe." }, { status: 404 });
  }
  if (await hasPlazaAssociation(id) && !data.estatus) {
    return NextResponse.json({
      ok: false,
      msg: "No se puede inactivar la zona pagadora porque ya está asignada a un docente.",
      errors: { estatus: "No se puede inactivar la zona pagadora porque ya está asignada a un docente." },
    }, { status: 409 });
  }
  if (await descriptionExists(data.descripcion, id)) {
    return NextResponse.json({
      ok: false,
      msg: "Ya existe otra zona pagadora con esa descripción.",
      errors: { descripcion: "Ya existe otra zona pagadora con esa descripción." },
    }, { status: 409 });
  }
  try {
    await prisma.catZonaPagadora.update({
      where: { id_zp: id },
      data: {
        ur: data.ur,
        descripcion: data.descripcion,
        subunidad: data.subunidad,
        programa: data.programa,
        estatus: data.estatus,
      },
    });
    return NextResponse.json({ ok: true, msg: "Zona pagadora actualizada correctamente." });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ ok: false, msg: "La zona pagadora solicitada no existe." }, { status: 404 });
    }
    throw error;
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador de la zona pagadora no es válido." }, { status: 400 });
  }
  if (await hasPlazaAssociation(id)) {
    return NextResponse.json({
      ok: false,
      msg: "No se puede eliminar la zona pagadora porque está relacionada con registros de plaza docente.",
    }, { status: 409 });
  }
  try {
    await getPrismaClient().catZonaPagadora.delete({ where: { id_zp: id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json({ ok: false, msg: "La zona pagadora solicitada no existe." }, { status: 404 });
      }
      if (error.code === "P2003") {
        return NextResponse.json({ ok: false, msg: "No se puede eliminar la zona pagadora porque tiene relaciones activas." }, { status: 409 });
      }
    }
    throw error;
  }
  return NextResponse.json({ ok: true, msg: "Zona pagadora eliminada correctamente." });
}

async function descriptionExists(description: string, exceptId: number) {
  const rows = await getPrismaClient().$queryRaw<{ id_zp: number }[]>(
    Prisma.sql`SELECT id_zp FROM cat_zona_pagadora WHERE LOWER(descripcion) = LOWER(${description}) AND id_zp <> ${exceptId} LIMIT 1`,
  );
  return rows.length > 0;
}
