import { getPrismaClient } from "@/lib/prisma";
import PlanesManager from "./PlanesManager";

export const dynamic = "force-dynamic";

export default async function PlanesPage() {
  const prisma = getPrismaClient();
  const [planes, carreras] = await Promise.all([
    prisma.catPlan.findMany({
      include: { carrera: { select: { clave: true, nombre: true } } },
      orderBy: { id_plan: "asc" },
    }),
    prisma.catCarrera.findMany({
      where: { estatus: 1 },
      orderBy: { nombre: "asc" },
      select: { id_carrera: true, clave: true, nombre: true },
    }),
  ]);
  return (
    <PlanesManager
      initialPlanes={planes.map((plan) => ({
        ...plan,
        vigente_desde: plan.vigente_desde?.toISOString().slice(0, 10) ?? "",
        vigente_hasta: plan.vigente_hasta?.toISOString().slice(0, 10) ?? "",
      }))}
      carreras={carreras}
    />
  );
}
