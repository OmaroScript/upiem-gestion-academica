import { getPrismaClient } from "@/lib/prisma";
import PlazasDocentesManager from "./PlazasDocentesManager";

export const dynamic = "force-dynamic";

export default async function PlazasDocentesPage() {
  const plazas = await getPrismaClient().catPlazaDocente.findMany({
    orderBy: [{ cve_cateogria: "asc" }, { nombre: "asc" }],
  });
  return (
    <PlazasDocentesManager
      initialPlazas={plazas.map((plaza) => ({
        ...plaza,
        hrs_base: plaza.hrs_base.toString(),
        hrs_min_frente_grupo_base: plaza.hrs_min_frente_grupo_base.toString(),
        hrs_max_frente_grupo_base: plaza.hrs_max_frente_grupo_base.toString(),
        hrs_min_descarga: plaza.hrs_min_descarga.toString(),
        hrs_max_descarga: plaza.hrs_max_descarga.toString(),
      }))}
    />
  );
}
