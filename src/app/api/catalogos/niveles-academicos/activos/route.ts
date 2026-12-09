import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const niveles = await getPrismaClient().catNivelAcademico.findMany({
    where: { estatus: true },
    orderBy: { nombre: "asc" },
    select: { id_nivel_academico: true, nombre: true },
  });
  return NextResponse.json({ data: niveles });
}
