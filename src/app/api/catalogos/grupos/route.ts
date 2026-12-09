import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateGrupoInput } from "@/lib/grupos";

export const runtime = "nodejs";

export async function GET() {
  const grupos = await getPrismaClient().catGrupo.findMany({
    include: {
      carrera: { select: { clave: true, nombre: true } },
      modalidad: { select: { nombre: true } },
      turno: { select: { clave: true, nombre: true } },
    },
    orderBy: [{ id_carrera: "asc" }, { semestre: "asc" }, { grupo: "asc" }],
  });
  return NextResponse.json({
    data: grupos.map((grupo) => ({ ...grupo, id_grupo: grupo.id_grupo.toString() })),
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
  }
  const validation = validateGrupoInput(body);
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos.", errors: validation.errors }, { status: 400 });
  }

  try {
    const grupo = await getPrismaClient().catGrupo.create({
      data: validation.data,
      select: { id_grupo: true },
    });
    return NextResponse.json(
      { ok: true, msg: "Grupo registrado correctamente.", data: { id_grupo: grupo.id_grupo.toString() } },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return NextResponse.json({ ok: false, msg: "El grupo ya existe.", errors: { grupo: "El grupo ya existe." } }, { status: 409 });
      }
      if (error.code === "P2003") {
        return NextResponse.json({ ok: false, msg: "La carrera, modalidad o turno seleccionado no existe." }, { status: 400 });
      }
    }
    throw error;
  }
}
