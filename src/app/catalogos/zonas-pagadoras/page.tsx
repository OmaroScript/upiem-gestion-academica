import { getPrismaClient } from "@/lib/prisma";
import ZonasPagadorasManager from "./ZonasPagadorasManager";

export const dynamic = "force-dynamic";

export default async function ZonasPagadorasPage() {
  const zonas = await getPrismaClient().catZonaPagadora.findMany({
    orderBy: { id_zp: "asc" },
  });
  return <ZonasPagadorasManager initialZonas={zonas} />;
}
