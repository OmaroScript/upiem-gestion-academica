import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateTipoAulaInput } from "@/lib/tipos-aula";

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
      { ok: false, msg: "El identificador del tipo de aula no es válido." },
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

  const validation = validateTipoAulaInput(body);
  if (!validation.data) {
    return NextResponse.json(
      { ok: false, msg: "Revisa los campos.", errors: validation.errors },
      { status: 400 },
    );
  }

  const prisma = getPrismaClient();
  try {
    const tipo = await prisma.catTipoAula.update({
      where: { id_tipo_aula: id },
      data: validation.data,
    });
    return NextResponse.json({
      ok: true,
      msg: "Tipo de aula actualizado correctamente.",
      data: tipo,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json(
          { ok: false, msg: "El tipo de aula solicitado no existe." },
          { status: 404 },
        );
      }
      if (error.code === "P2002") {
        return NextResponse.json(
          {
            ok: false,
            msg: "Ya existe otro tipo de aula con ese nombre.",
            errors: { nombre: "Ya existe otro tipo de aula con ese nombre." },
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
      { ok: false, msg: "El identificador del tipo de aula no es válido." },
      { status: 400 },
    );
  }

  const prisma = getPrismaClient();
  const tipo = await prisma.catTipoAula.findUnique({
    where: { id_tipo_aula: id },
    select: { id_tipo_aula: true, nombre: true },
  });
  if (!tipo) {
    return NextResponse.json(
      { ok: false, msg: "El tipo de aula solicitado no existe." },
      { status: 404 },
    );
  }

  const usoCount = await prisma.catAula.count({
    where: { id_tipo_aula: id },
  });
  if (usoCount > 0) {
    return NextResponse.json(
      {
        ok: false,
        msg: `No se puede eliminar porque este tipo de aula está asignado a ${usoCount} aula(s).`,
        detalles: { aulas: usoCount },
      },
      { status: 409 },
    );
  }

  try {
    await prisma.catTipoAula.delete({ where: { id_tipo_aula: id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return NextResponse.json(
        {
          ok: false,
          msg: "No se puede eliminar porque este tipo de aula está en uso.",
        },
        { status: 409 },
      );
    }
    throw error;
  }

  return NextResponse.json({
    ok: true,
    msg: "Tipo de aula eliminado correctamente.",
  });
}
