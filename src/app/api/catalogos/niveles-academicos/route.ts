import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateNivelAcademicoInput } from "@/lib/niveles-academicos";

export const runtime = "nodejs";

export async function GET() {
  const niveles = await getPrismaClient().catNivelAcademico.findMany({
    orderBy: { id_nivel_academico: "asc" },
  });
  return NextResponse.json({ data: niveles });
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

  const validation = validateNivelAcademicoInput(body);
  if (!validation.data) {
    return NextResponse.json(
      { ok: false, msg: "Revisa los campos.", errors: validation.errors },
      { status: 400 },
    );
  }

  try {
    const nivel = await getPrismaClient().catNivelAcademico.create({
      data: validation.data,
    });
    return NextResponse.json(
      {
        ok: true,
        msg: "Nivel académico registrado correctamente.",
        data: nivel,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        {
          ok: false,
          msg: "Ya existe un nivel académico con ese nombre.",
          errors: { nombre: "Ya existe un nivel académico con ese nombre." },
        },
        { status: 409 },
      );
    }
    throw error;
  }
}
