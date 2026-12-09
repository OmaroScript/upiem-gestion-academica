import { getPrismaClient } from "@/lib/prisma";
import NivelesAcademicosManager from "./NivelesAcademicosManager";

export const dynamic = "force-dynamic";

export default async function NivelesAcademicosPage() {
  const niveles = await getPrismaClient().catNivelAcademico.findMany({
    orderBy: { id_nivel_academico: "asc" },
  });
  return <NivelesAcademicosManager initialNiveles={niveles} />;
}
