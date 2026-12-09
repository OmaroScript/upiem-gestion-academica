import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validatePlanInput } from "@/lib/planes";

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
    return NextResponse.json({ ok: false, msg: "El identificador del plan no es válido." }, { status: 400 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
  }
  const validation = validatePlanInput(body);
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos.", errors: validation.errors }, { status: 400 });
  }
  try {
    await getPrismaClient().catPlan.update({
      where: { id_plan: id },
      data: {
        ...validation.data,
        vigente_desde: validation.data.vigente_desde ? new Date(`${validation.data.vigente_desde}T00:00:00.000Z`) : null,
        vigente_hasta: validation.data.vigente_hasta ? new Date(`${validation.data.vigente_hasta}T00:00:00.000Z`) : null,
      },
    });
    return NextResponse.json({ ok: true, msg: "Plan actualizado correctamente." });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json({ ok: false, msg: "El plan solicitado no existe." }, { status: 404 });
      }
      if (error.code === "P2002") {
        return NextResponse.json({ ok: false, msg: "Ya existe un plan con ese nombre para la carrera seleccionada.", errors: { nombre: "El nombre ya existe para esta carrera." } }, { status: 409 });
      }
      if (error.code === "P2003") {
        return NextResponse.json({ ok: false, msg: "La carrera seleccionada no existe.", errors: { id_carrera: "Selecciona una carrera válida." } }, { status: 400 });
      }
    }
    throw error;
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador del plan no es válido." }, { status: 400 });
  }
  try {
    await getPrismaClient().catPlan.delete({ where: { id_plan: id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json({ ok: false, msg: "El plan solicitado no existe." }, { status: 404 });
      }
      if (error.code === "P2003") {
        return NextResponse.json({ ok: false, msg: "No se puede eliminar el plan porque está en uso." }, { status: 409 });
      }
    }
    throw error;
  }
  return NextResponse.json({ ok: true, msg: "Plan eliminado correctamente." });
}
