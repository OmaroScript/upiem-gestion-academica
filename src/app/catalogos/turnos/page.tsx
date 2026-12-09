import { getPrismaClient } from "@/lib/prisma";
import TurnosManager from "./TurnosManager";

export const dynamic = "force-dynamic";

export default async function TurnosPage() {
  const turnos = await getPrismaClient().catTurno.findMany({
    orderBy: { id_turno: "asc" },
  });
  return <TurnosManager initialTurnos={turnos} />;
}
