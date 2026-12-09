import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const ciclos = await getPrismaClient().catCiclo.findMany({
    where: { estatus: true },
    orderBy: { id_ciclo: "desc" },
    select: { id_ciclo: true, nombre: true },
  });
  return NextResponse.json({ data: ciclos });
}
