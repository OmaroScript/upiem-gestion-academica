import { getPrismaClient } from "@/lib/prisma";
import CiclosManager from "./CiclosManager";

export const dynamic = "force-dynamic";

export default async function CiclosPage() {
  const ciclos = await getPrismaClient().catCiclo.findMany({
    orderBy: { id_ciclo: "desc" },
  });
  return <CiclosManager initialCiclos={ciclos.map((ciclo) => ({
    ...ciclo,
    fecha_inicio: ciclo.fecha_inicio.toISOString().slice(0, 10),
    fecha_fin: ciclo.fecha_fin.toISOString().slice(0, 10),
  }))} />;
}
