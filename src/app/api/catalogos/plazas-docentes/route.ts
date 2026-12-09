import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validatePlazaDocenteInput } from "@/lib/plazas-docentes";

export const runtime = "nodejs";

export async function GET() {
  const plazas = await getPrismaClient().catPlazaDocente.findMany({
    orderBy: [{ cve_cateogria: "asc" }, { nombre: "asc" }],
  });
  return NextResponse.json({
    data: plazas.map((plaza) => ({
      ...plaza,
      hrs_base: plaza.hrs_base.toString(),
      hrs_min_frente_grupo_base: plaza.hrs_min_frente_grupo_base.toString(),
      hrs_max_frente_grupo_base: plaza.hrs_max_frente_grupo_base.toString(),
      hrs_min_descarga: plaza.hrs_min_descarga.toString(),
      hrs_max_descarga: plaza.hrs_max_descarga.toString(),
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
  const validation = validatePlazaDocenteInput(body);
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos y las reglas de horas.", errors: validation.errors }, { status: 400 });
  }
  try {
    await getPrismaClient().catPlazaDocente.create({ data: validation.data });
    return NextResponse.json({ ok: true, msg: "La plaza docente se creó correctamente." }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ ok: false, msg: "No se pudo guardar la plaza por conflicto de integridad." }, { status: 409 });
    }
    throw error;
  }
}
