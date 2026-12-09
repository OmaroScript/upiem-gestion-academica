import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validatePlanInput } from "@/lib/planes";

export const runtime = "nodejs";

export async function GET() {
  const planes = await getPrismaClient().catPlan.findMany({
    include: { carrera: { select: { clave: true, nombre: true } } },
    orderBy: { id_plan: "asc" },
  });
  return NextResponse.json({
    data: planes.map((plan) => ({
      ...plan,
      vigente_desde: plan.vigente_desde?.toISOString().slice(0, 10) ?? "",
      vigente_hasta: plan.vigente_hasta?.toISOString().slice(0, 10) ?? "",
    })),
  });
}

export async function POST(request: Request) {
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
    await getPrismaClient().catPlan.create({
      data: {
        ...validation.data,
        vigente_desde: validation.data.vigente_desde ? new Date(`${validation.data.vigente_desde}T00:00:00.000Z`) : null,
        vigente_hasta: validation.data.vigente_hasta ? new Date(`${validation.data.vigente_hasta}T00:00:00.000Z`) : null,
      },
    });
    return NextResponse.json({ ok: true, msg: "Plan registrado correctamente." }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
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
