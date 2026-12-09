import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateCarreraInput } from "@/lib/carreras";

export const runtime = "nodejs";

export async function GET() {
  const carreras = await getPrismaClient().catCarrera.findMany({
    include: { nivelAcademico: { select: { nombre: true } } },
    orderBy: { nombre: "asc" },
  });
  return NextResponse.json({ data: carreras });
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
    const carrera = await prisma.catCarrera.create({ data: validation.data });
    return NextResponse.json(
      { ok: true, msg: "Carrera creada correctamente.", data: carrera },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return NextResponse.json(
        {
          ok: false,
          msg: "Nivel académico no válido.",
          errors: { id_nivel_academico: "Nivel académico no válido." },
        },
        { status: 400 },
      );
    }
    throw error;
  }
}
