import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateCarreraInput } from "@/lib/carreras";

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
      { ok: false, msg: "El identificador de la carrera no es válido." },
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

  const validation = validateCarreraInput(body);
  if (!validation.data) {
    return NextResponse.json(
      { ok: false, msg: "Validación incorrecta.", errors: validation.errors },
      { status: 400 },
    );
  }

  const prisma = getPrismaClient();
  if (validation.data.id_nivel_academico !== null) {
    const nivel = await prisma.catNivelAcademico.findUnique({
      where: { id_nivel_academico: validation.data.id_nivel_academico },
      select: { id_nivel_academico: true },
    });
    if (!nivel) {
      return NextResponse.json(
        {
          ok: false,
          msg: "Validación incorrecta.",
          errors: { id_nivel_academico: "Nivel académico no válido." },
        },
        { status: 400 },
      );
    }
  }

  try {
    const carrera = await prisma.catCarrera.update({
      where: { id_carrera: id },
      data: validation.data,
    });
    return NextResponse.json({
      ok: true,
      msg: "Carrera actualizada correctamente.",
      data: carrera,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json(
          { ok: false, msg: "La carrera solicitada no existe." },
          { status: 404 },
        );
      }
      if (error.code === "P2003") {
        return NextResponse.json(
          {
            ok: false,
            msg: "Nivel académico no válido.",
            errors: { id_nivel_academico: "Nivel académico no válido." },
          },
          { status: 400 },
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
      { ok: false, msg: "El identificador de la carrera no es válido." },
      { status: 400 },
    );
  }

  const prisma = getPrismaClient();
  try {
    const existing = await prisma.catCarrera.findUnique({
      where: { id_carrera: id },
      select: { estatus: true },
    });
    if (!existing) {
      return NextResponse.json(
        { ok: false, msg: "La carrera solicitada no existe." },
        { status: 404 },
      );
    }
    if (existing.estatus === 0) {
      return NextResponse.json({
        ok: true,
        msg: "La carrera ya estaba inactiva.",
      });
    }

    const carrera = await prisma.catCarrera.update({
      where: { id_carrera: id },
      data: { estatus: 0 },
      select: { estatus: true },
    });
    return NextResponse.json({
      ok: true,
      msg:
        carrera.estatus === 0
          ? "Carrera dada de baja (estatus=INACTIVO)."
          : "Carrera dada de baja.",
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json(
        { ok: false, msg: "La carrera solicitada no existe." },
        { status: 404 },
      );
    }
    throw error;
  }
}
