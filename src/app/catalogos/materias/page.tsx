import { getPrismaClient } from "@/lib/prisma";
import MateriasManager from "./MateriasManager";

export const dynamic = "force-dynamic";

export default async function MateriasPage() {
  const prisma = getPrismaClient();
  const [materias, especialidades, tiposAula, academias] = await Promise.all([
    prisma.catMateria.findMany({
      include: {
        especialidad: { select: { especialidad: true, nombre: true } },
        tipoAula: { select: { nombre: true } },
        academia: { select: { nombre: true } },
      },
      orderBy: { id_materia: "asc" },
    }),
    prisma.catEspecialidadAsignatura.findMany({
      orderBy: { nombre: "asc" },
      select: { id_especialidad_asignatura: true, especialidad: true, nombre: true },
    }),
    prisma.catTipoAula.findMany({
      where: { estatus: true },
      orderBy: { nombre: "asc" },
      select: { id_tipo_aula: true, nombre: true },
    }),
    prisma.catAcademia.findMany({
      where: { estatus: true },
      orderBy: { nombre: "asc" },
      select: { id_academia: true, nombre: true },
    }),
  ]);
  return (
    <MateriasManager
      initialMaterias={materias.map((materia) => ({
        ...materia,
        creditos: materia.creditos?.toString() ?? "",
        horas_teoria: materia.horas_teoria?.toString() ?? "",
        horas_practica: materia.horas_practica?.toString() ?? "",
      }))}
      especialidades={especialidades.map((item) => ({
        id: item.id_especialidad_asignatura,
        label: `${item.especialidad} - ${item.nombre}`,
      }))}
      tiposAula={tiposAula.map((item) => ({ id: item.id_tipo_aula, label: item.nombre }))}
      academias={academias.map((item) => ({ id: item.id_academia, label: item.nombre }))}
    />
  );
}
