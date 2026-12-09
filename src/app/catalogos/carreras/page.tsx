import { getPrismaClient } from "@/lib/prisma";
import CarrerasManager from "./CarrerasManager";

export const dynamic = "force-dynamic";

export default async function CarrerasPage() {
  const prisma = getPrismaClient();
  const [carreras, niveles] = await Promise.all([
    prisma.catCarrera.findMany({
      include: { nivelAcademico: { select: { nombre: true } } },
      orderBy: { nombre: "asc" },
    }),
    prisma.catNivelAcademico.findMany({
      orderBy: { nombre: "asc" },
    }),
  ]);
  return <CarrerasManager initialCarreras={carreras} niveles={niveles} />;
}
