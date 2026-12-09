import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateCicloInput } from "@/lib/ciclos";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function parseId(params: RouteContext["params"]) {
  const { id } = await params;
  const parsed = Number(id);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json(
      { ok: false, msg: "El identificador del ciclo no es válido." },
      { status: 400 },
    );
  }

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

  const forceSwitch =
    typeof body === "object" &&
    body !== null &&
    (body as Record<string, unknown>).force_switch_vigente === true;
  const prisma = getPrismaClient();

  try {
    await prisma.$transaction(async (transaction) => {
      const current = await transaction.catCiclo.findUnique({
        where: { id_ciclo: id },
        select: { id_ciclo: true },
      });
      if (!current) throw new Error("CICLO_NOT_FOUND");

      if (validation.data!.vigente) {
        const vigente = await transaction.catCiclo.findFirst({
          where: { vigente: true, id_ciclo: { not: id } },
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

      await transaction.catCiclo.update({
        where: { id_ciclo: id },
        data: {
          nombre: validation.data!.nombre,
          fecha_inicio: new Date(`${validation.data!.fecha_inicio}T00:00:00.000Z`),
          fecha_fin: new Date(`${validation.data!.fecha_fin}T00:00:00.000Z`),
          vigente: validation.data!.vigente,
          estatus: validation.data!.estatus,
        },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "CICLO_NOT_FOUND") {
      return NextResponse.json(
        { ok: false, msg: "El ciclo solicitado no existe." },
        { status: 404 },
      );
    }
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
          msg: "Ya existe otro ciclo con ese nombre.",
          errors: { nombre: "Ya existe otro ciclo con ese nombre." },
        },
        { status: 409 },
      );
    }
    throw error;
  }

  return NextResponse.json({ ok: true, msg: "Ciclo actualizado correctamente." });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json(
      { ok: false, msg: "El identificador del ciclo no es válido." },
      { status: 400 },
    );
  }

  const prisma = getPrismaClient();
  const ciclo = await prisma.catCiclo.findUnique({
    where: { id_ciclo: id },
    select: { estatus: true },
  });
  if (!ciclo) {
    return NextResponse.json(
      { ok: false, msg: "El ciclo solicitado no existe." },
      { status: 404 },
    );
  }
  if (ciclo.estatus) {
    return NextResponse.json(
      { ok: false, msg: "No se pueden eliminar ciclos activos." },
      { status: 409 },
    );
  }

  try {
    await prisma.catCiclo.delete({ where: { id_ciclo: id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return NextResponse.json(
        { ok: false, msg: "No se puede eliminar el ciclo porque está referenciado." },
        { status: 409 },
      );
    }
    throw error;
  }

  return NextResponse.json({ ok: true, msg: "Ciclo eliminado correctamente." });
}
