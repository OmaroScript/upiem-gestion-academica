import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateCicloInput } from "@/lib/ciclos";

export const runtime = "nodejs";

export async function GET() {
  const ciclos = await getPrismaClient().catCiclo.findMany({
    orderBy: { id_ciclo: "desc" },
  });
  return NextResponse.json({ data: ciclos });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." },
      { status: 400 },
    );
  }

  const validation = validateCicloInput(body);
  if (!validation.data) {
    return NextResponse.json(
      { ok: false, msg: "No se pudo guardar. Revisa los campos.", errors: validation.errors },
      { status: 400 },
    );
  }

  const forceSwitch = typeof body === "object" && body !== null
    ? (body as Record<string, unknown>).force_switch_vigente === true
    : false;
  const prisma = getPrismaClient();
  try {
    await prisma.$transaction(async (transaction) => {
      if (validation.data!.vigente) {
        const vigente = await transaction.catCiclo.findFirst({
          where: { vigente: true },
          select: { id_ciclo: true, nombre: true },
        });
        if (vigente && !forceSwitch) {
          throw new Error(`VIGENTE_CONFLICT:${vigente.nombre}`);
        }
        if (vigente && forceSwitch) {
          await transaction.catCiclo.update({
            where: { id_ciclo: vigente.id_ciclo },
            data: { vigente: false },
          });
        }
      }

      await transaction.catCiclo.create({ data: validation.data! });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("VIGENTE_CONFLICT:")
    ) {
      return NextResponse.json(
        {
          ok: false,
          code: "VIGENTE_CONFLICT",
          msg: `El vigente actual es ${error.message.slice("VIGENTE_CONFLICT:".length)}. ¿Reemplazarlo?`,
        },
        { status: 409 },
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        {
          ok: false,
          msg: "Ya existe un ciclo con ese nombre.",
          errors: { nombre: "Ya existe un ciclo con ese nombre." },
        },
        { status: 409 },
      );
    }
    throw error;
  }

  return NextResponse.json(
    { ok: true, msg: "Ciclo creado correctamente." },
    { status: 201 },
  );
}
