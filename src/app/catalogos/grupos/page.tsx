import { getPrismaClient } from "@/lib/prisma";
import GruposManager from "./GruposManager";

export const dynamic = "force-dynamic";

export default async function GruposPage() {
  const prisma = getPrismaClient();
  const [grupos, carreras, modalidades, turnos] = await Promise.all([
    prisma.catGrupo.findMany({
      include: {
        carrera: { select: { clave: true, nombre: true } },
        modalidad: { select: { nombre: true } },
        turno: { select: { clave: true, nombre: true } },
      },
      orderBy: [{ id_carrera: "asc" }, { semestre: "asc" }, { grupo: "asc" }],
    }),
    prisma.catCarrera.findMany({
      where: { estatus: 1 },
      orderBy: { nombre: "asc" },
      select: { id_carrera: true, clave: true, nombre: true },
    }),
    prisma.catModalidad.findMany({
      where: { estatus: true },
      orderBy: { nombre: "asc" },
      select: { id_modalidad: true, nombre: true },
    }),
    prisma.catTurno.findMany({
      where: { estatus: true },
      orderBy: { nombre: "asc" },
      select: { id_turno: true, clave: true, nombre: true },
    }),
  ]);
  return (
    <GruposManager
      initialGrupos={grupos.map((item) => ({ ...item, id_grupo: item.id_grupo.toString() }))}
      carreras={carreras.map((item) => ({
        id: item.id_carrera,
        label: item.clave ? `${item.nombre} (${item.clave})` : item.nombre,
      }))}
      modalidades={modalidades.map((item) => ({ id: item.id_modalidad, label: item.nombre }))}
      turnos={turnos.map((item) => ({ id: item.id_turno, label: `${item.clave} - ${item.nombre}` }))}
    />
  );
}
