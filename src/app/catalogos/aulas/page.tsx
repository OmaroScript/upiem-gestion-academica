import AulasManager from "./AulasManager";
import { getPrismaClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AulasPage() {
  const prisma = getPrismaClient();
  const [aulas, tipos] = await Promise.all([
    prisma.catAula.findMany({
      include: { tipoAula: { select: { nombre: true } } },
      orderBy: { id_aula: "asc" },
    }),
    prisma.catTipoAula.findMany({
      where: { estatus: true },
      orderBy: { nombre: "asc" },
      select: { id_tipo_aula: true, nombre: true },
    }),
  ]);

  return (
    <AulasManager
      initialAulas={aulas}
      tipos={tipos}
    />
  );
}
