import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateNivelAcademicoInput } from "@/lib/niveles-academicos";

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
      { ok: false, msg: "El identificador del nivel académico no es válido." },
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

  const validation = validateNivelAcademicoInput(body);
  if (!validation.data) {
    return NextResponse.json(
      { ok: false, msg: "Revisa los campos.", errors: validation.errors },
      { status: 400 },
    );
  }

  try {
    const nivel = await getPrismaClient().catNivelAcademico.update({
      where: { id_nivel_academico: id },
      data: validation.data,
    });
    return NextResponse.json({
      ok: true,
      msg: "Nivel académico actualizado correctamente.",
      data: nivel,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json(
          { ok: false, msg: "El nivel académico solicitado no existe." },
          { status: 404 },
        );
      }
      if (error.code === "P2002") {
        return NextResponse.json(
          {
            ok: false,
            msg: "Ya existe otro nivel académico con ese nombre.",
            errors: { nombre: "Ya existe otro nivel académico con ese nombre." },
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
      { ok: false, msg: "El identificador del nivel académico no es válido." },
      { status: 400 },
    );
  }

  try {
    await getPrismaClient().catNivelAcademico.update({
      where: { id_nivel_academico: id },
      data: { estatus: false },
    });
    return NextResponse.json({
      ok: true,
      msg: "Nivel académico desactivado correctamente.",
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json(
        { ok: false, msg: "El nivel académico solicitado no existe." },
        { status: 404 },
      );
    }
    throw error;
  }
}
