import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateAulaInput } from "@/lib/aulas";

export const runtime = "nodejs";

export async function GET() {
  const prisma = getPrismaClient();
  const aulas = await prisma.catAula.findMany({
    include: { tipoAula: { select: { nombre: true } } },
    orderBy: { id_aula: "asc" },
  });

  return NextResponse.json({ data: aulas });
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
    const aula = await prisma.catAula.create({
      data: validation.data,
    });
    return NextResponse.json(
      { ok: true, msg: "Aula registrada correctamente.", data: aula },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        {
          ok: false,
          msg: "Ya existe un aula con esa clave.",
          errors: { clave: "Ya existe un aula con esa clave." },
        },
        { status: 409 },
      );
    }
    throw error;
  }
}
