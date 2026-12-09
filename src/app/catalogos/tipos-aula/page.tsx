import { getPrismaClient } from "@/lib/prisma";
import TiposAulaManager from "./TiposAulaManager";

export const dynamic = "force-dynamic";

export default async function TiposAulaPage() {
  const tipos = await getPrismaClient().catTipoAula.findMany({
    orderBy: { nombre: "asc" },
  });

  return <TiposAulaManager initialTipos={tipos} />;
}
