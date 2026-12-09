import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateMateriaInput } from "@/lib/materias";

export const runtime = "nodejs";

export async function GET() {
  const materias = await getPrismaClient().catMateria.findMany({
    include: {
      especialidad: { select: { especialidad: true, nombre: true } },
      tipoAula: { select: { nombre: true } },
      academia: { select: { nombre: true } },
    },
    orderBy: { id_materia: "asc" },
  });
  return NextResponse.json({
    data: materias.map((materia) => ({
      ...materia,
      creditos: materia.creditos?.toString() ?? "",
      horas_teoria: materia.horas_teoria?.toString() ?? "",
      horas_practica: materia.horas_practica?.toString() ?? "",
    })),
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
  }
  const validation = validateMateriaInput(body);
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos.", errors: validation.errors }, { status: 400 });
  }
  const data = validation.data;
  const prisma = getPrismaClient();
  const [specialty, roomType, academy] = await Promise.all([
    prisma.catEspecialidadAsignatura.findUnique({ where: { id_especialidad_asignatura: data.id_especialidad_asignatura }, select: { id_especialidad_asignatura: true } }),
    prisma.catTipoAula.findFirst({ where: { id_tipo_aula: data.id_tipo_aula, estatus: true }, select: { id_tipo_aula: true } }),
    prisma.catAcademia.findFirst({ where: { id_academia: data.id_academia, estatus: true }, select: { id_academia: true } }),
  ]);
  const errors: Record<string, string> = {};
  if (!specialty) errors.id_especialidad_asignatura = "La especialidad de asignatura seleccionada no existe.";
  if (!roomType) errors.id_tipo_aula = "El tipo de aula seleccionado no existe o está inactivo.";
  if (!academy) errors.id_academia = "La academia seleccionada no existe o está inactiva.";
  if (Object.keys(errors).length) {
    return NextResponse.json({ ok: false, msg: "Revisa las opciones seleccionadas.", errors }, { status: 400 });
  }

  try {
    await prisma.catMateria.create({
      data: {
        id_especialidad_asignatura: data.id_especialidad_asignatura,
        id_tipo_aula: data.id_tipo_aula,
        id_academia: data.id_academia,
        clave_estructura: data.clave_estructura,
        clave_materia: data.clave_materia,
        titular_materia: data.titular_materia,
        nombre: data.nombre,
        creditos: data.creditos,
        horas_teoria: data.horas_teoria,
        horas_practica: data.horas_practica,
        estatus: data.estatus,
      },
    });
    return NextResponse.json({ ok: true, msg: "Materia creada correctamente." }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ ok: false, msg: "La clave de estructura ya existe.", errors: { clave_estructura: "La clave de estructura ya existe." } }, { status: 409 });
    }
    throw error;
  }
}
