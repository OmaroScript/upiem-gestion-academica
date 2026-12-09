import { getPrismaClient } from "@/lib/prisma";
import TurnoRangoManager from "./TurnoRangoManager";

export const dynamic = "force-dynamic";

export default async function TurnoRangoPage() {
  const prisma = getPrismaClient();
  const [rangos, turnos] = await Promise.all([
    prisma.turnoRango.findMany({
      include: { turno: { select: { clave: true, nombre: true } } },
      orderBy: [{ id_turno: "asc" }, { dia_semana: "asc" }, { hora_inicio: "asc" }],
    }),
    prisma.catTurno.findMany({
      where: { estatus: true },
      orderBy: { nombre: "asc" },
      select: { id_turno: true, clave: true, nombre: true },
    }),
  ]);
  return (
    <TurnoRangoManager
      initialRangos={rangos.map((range) => ({
        ...range,
        id_turno_rango: range.id_turno_rango.toString(),
        hora_inicio: range.hora_inicio.toISOString().slice(11, 16),
        hora_fin: range.hora_fin.toISOString().slice(11, 16),
      }))}
      turnos={turnos}
    />
  );
}
