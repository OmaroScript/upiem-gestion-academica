import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateTurnoInput } from "@/lib/turnos";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

async function parseId(params: RouteContext["params"]) {
  const { id } = await params;
  const parsed = Number(id);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador del turno no es válido." }, { status: 400 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
  }
  const validation = validateTurnoInput(body);
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos.", errors: validation.errors }, { status: 400 });
  }

  try {
    const turno = await getPrismaClient().catTurno.update({
      where: { id_turno: id },
      data: validation.data,
    });
    return NextResponse.json({ ok: true, msg: "Turno actualizado correctamente.", data: turno });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json({ ok: false, msg: "El turno solicitado no existe." }, { status: 404 });
      }
      if (error.code === "P2002") {
        return NextResponse.json(
          { ok: false, msg: "Ya existe otro turno con esa clave.", errors: { clave: "Ya existe otro turno con esa clave." } },
          { status: 409 },
        );
      }
    }
    throw error;
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador del turno no es válido." }, { status: 400 });
  }
  try {
    const turno = await getPrismaClient().catTurno.update({
      where: { id_turno: id },
      data: { estatus: false },
    });
    return NextResponse.json({
      ok: true,
      msg: turno.estatus ? "Turno actualizado." : "Turno desactivado correctamente.",
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ ok: false, msg: "El turno solicitado no existe." }, { status: 404 });
    }
    throw error;
  }
}
