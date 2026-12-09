import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validatePlazaDocenteInput } from "@/lib/plazas-docentes";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

async function parseId(params: RouteContext["params"]) {
  const { id } = await params;
  const parsed = Number(id);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function hasAssociation(id: number) {
  const rows = await getPrismaClient().$queryRaw<{ linked: number }[]>(
    Prisma.sql`SELECT 1 AS linked FROM aso_plaza_docente WHERE id_plaza_docente = ${id} LIMIT 1`,
  );
  return rows.length > 0;
}

export async function PATCH(request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador de la plaza docente no es válido." }, { status: 400 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
  }
  const validation = validatePlazaDocenteInput(body);
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos y las reglas de horas.", errors: validation.errors }, { status: 400 });
  }
  try {
    await getPrismaClient().catPlazaDocente.update({
      where: { id_plaza_docente: id },
      data: validation.data,
    });
    return NextResponse.json({ ok: true, msg: "La plaza docente se actualizó correctamente." });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ ok: false, msg: "La plaza docente solicitada no existe." }, { status: 404 });
    }
    throw error;
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador de la plaza docente no es válido." }, { status: 400 });
  }
  if (await hasAssociation(id)) {
    return NextResponse.json({ ok: false, msg: "No se puede eliminar la plaza docente porque está asignada a uno o más docentes." }, { status: 409 });
  }
  try {
    await getPrismaClient().catPlazaDocente.delete({ where: { id_plaza_docente: id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json({ ok: false, msg: "La plaza docente solicitada no existe." }, { status: 404 });
      }
      if (error.code === "P2003") {
        return NextResponse.json({ ok: false, msg: "No se puede eliminar la plaza porque está referenciada." }, { status: 409 });
      }
    }
    throw error;
  }
  return NextResponse.json({ ok: true, msg: "La plaza docente se eliminó correctamente." });
}
