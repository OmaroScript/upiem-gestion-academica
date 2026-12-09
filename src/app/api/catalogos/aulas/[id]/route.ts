import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateAulaInput } from "@/lib/aulas";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function parseId(params: RouteContext["params"]) {
  const { id } = await params;
  const parsed = Number(id);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json(
      { ok: false, msg: "El identificador del aula no es válido." },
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

  const validation = validateAulaInput(body);
  if (!validation.data) {
    return NextResponse.json(
      { ok: false, msg: "Revisa los campos.", errors: validation.errors },
      { status: 400 },
    );
  }

  if (validation.data.id_tipo_aula !== null) {
    const prisma = getPrismaClient();
    const tipo = await prisma.catTipoAula.findUnique({
      where: { id_tipo_aula: validation.data.id_tipo_aula },
      select: { estatus: true },
    });
    if (!tipo || (validation.data.estatus === 1 && !tipo.estatus)) {
      return NextResponse.json(
        {
          ok: false,
          msg: "El tipo de aula seleccionado no existe o no está activo.",
          errors: { id_tipo_aula: "Selecciona un tipo de aula válido." },
        },
        { status: 400 },
      );
    }
  }

  const prisma = getPrismaClient();
  try {
    const aula = await prisma.catAula.update({
      where: { id_aula: id },
      data: validation.data,
    });
    return NextResponse.json({
      ok: true,
      msg: "Aula actualizada correctamente.",
      data: aula,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json(
          { ok: false, msg: "El aula solicitada no existe." },
          { status: 404 },
        );
      }
      if (error.code === "P2002") {
        return NextResponse.json(
          {
            ok: false,
            msg: "Ya existe un aula con esa clave.",
            errors: { clave: "Ya existe un aula con esa clave." },
          },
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
    return NextResponse.json(
      { ok: false, msg: "El identificador del aula no es válido." },
      { status: 400 },
    );
  }

  const prisma = getPrismaClient();
  const aula = await prisma.catAula.findUnique({
    where: { id_aula: id },
    select: { id_aula: true },
  });
  if (!aula) {
    return NextResponse.json(
      { ok: false, msg: "El aula solicitada no existe." },
      { status: 404 },
    );
  }

  const [grupoRows, horarioRows] = await Promise.all([
    prisma.$queryRaw<{ total: bigint }[]>`
      SELECT COUNT(1) AS total
      FROM grupo_oferta
      WHERE id_aula = ${id}
    `,
    prisma.$queryRaw<{ total: bigint }[]>`
      SELECT COUNT(1) AS total
      FROM horario_grupo
      WHERE id_aula = ${id}
    `,
  ]);
  const referencias = {
    "grupo_oferta.id_aula": Number(grupoRows[0]?.total ?? 0),
    "horario_grupo.id_aula": Number(horarioRows[0]?.total ?? 0),
  };
  const referenciasActivas = Object.fromEntries(
    Object.entries(referencias).filter(([, count]) => count > 0),
  );
  if (Object.keys(referenciasActivas).length > 0) {
    return NextResponse.json(
      {
        ok: false,
        msg: "No se puede dar de baja porque el aula está en uso.",
        detalles: referenciasActivas,
      },
      { status: 409 },
    );
  }

  await prisma.catAula.update({
    where: { id_aula: id },
    data: { estatus: 0 },
  });
  return NextResponse.json({
    ok: true,
    msg: "Aula dada de baja correctamente.",
  });
}
