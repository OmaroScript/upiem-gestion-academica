import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateTurnoRangoInput } from "@/lib/turnos";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

async function parseId(params: RouteContext["params"]) {
  const { id } = await params;
  const parsed = /^\d+$/.test(id) ? BigInt(id) : null;
  return parsed !== null && parsed > BigInt(0) ? parsed : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador del rango no es válido." }, { status: 400 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
  }
  const validation = validateTurnoRangoInput(body);
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos.", errors: validation.errors }, { status: 400 });
  }
  const prisma = getPrismaClient();
  const turno = await prisma.catTurno.findUnique({
    where: { id_turno: validation.data.id_turno },
    select: { estatus: true },
  });
  if (!turno || !turno.estatus) {
    return NextResponse.json({ ok: false, msg: "Selecciona un turno activo.", errors: { id_turno: "Selecciona un turno activo." } }, { status: 400 });
  }
  try {
    const row = await prisma.turnoRango.update({
      where: { id_turno_rango: id },
      data: {
        id_turno: validation.data.id_turno,
        dia_semana: validation.data.dia_semana,
        hora_inicio: new Date(`1970-01-01T${validation.data.hora_inicio}:00.000Z`),
        hora_fin: new Date(`1970-01-01T${validation.data.hora_fin}:00.000Z`),
        estatus: validation.data.estatus,
      },
    });
    return NextResponse.json({
      ok: true,
      msg: "Rango de turno actualizado correctamente.",
      data: {
        ...row,
        id_turno_rango: row.id_turno_rango.toString(),
        hora_inicio: row.hora_inicio.toISOString().slice(11, 16),
        hora_fin: row.hora_fin.toISOString().slice(11, 16),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ ok: false, msg: "El rango solicitado no existe." }, { status: 404 });
    }
    throw error;
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador del rango no es válido." }, { status: 400 });
  }
  try {
    await getPrismaClient().turnoRango.delete({ where: { id_turno_rango: id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json({ ok: false, msg: "El rango solicitado no existe." }, { status: 404 });
      }
      if (error.code === "P2003") {
        return NextResponse.json({ ok: false, msg: "No se puede eliminar el rango porque está referenciado." }, { status: 409 });
      }
    }
    throw error;
  }
  return NextResponse.json({ ok: true, msg: "Rango de turno eliminado correctamente." });
}
