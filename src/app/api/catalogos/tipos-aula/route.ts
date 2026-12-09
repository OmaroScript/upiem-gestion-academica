import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateTipoAulaInput } from "@/lib/tipos-aula";

export const runtime = "nodejs";

export async function GET() {
  const prisma = getPrismaClient();
  const tipos = await prisma.catTipoAula.findMany({
    orderBy: { nombre: "asc" },
  });

  return NextResponse.json({ data: tipos });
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

  const validation = validateTipoAulaInput(body);
  if (!validation.data) {
    return NextResponse.json(
      { ok: false, msg: "Revisa los campos.", errors: validation.errors },
      { status: 400 },
    );
  }

  const prisma = getPrismaClient();
  try {
    const tipo = await prisma.catTipoAula.create({ data: validation.data });
    return NextResponse.json(
      {
        ok: true,
        msg: "Tipo de aula registrado correctamente.",
        data: tipo,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        {
          ok: false,
          msg: "Ya existe un tipo de aula con ese nombre.",
          errors: { nombre: "Ya existe un tipo de aula con ese nombre." },
        },
        { status: 409 },
      );
    }
    throw error;
  }
}
