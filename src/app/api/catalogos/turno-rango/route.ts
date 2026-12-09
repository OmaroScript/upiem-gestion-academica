import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateTurnoRangoInput } from "@/lib/turnos";

export const runtime = "nodejs";

export async function GET() {
  const rangos = await getPrismaClient().turnoRango.findMany({
    include: { turno: { select: { clave: true, nombre: true } } },
    orderBy: [{ id_turno: "asc" }, { dia_semana: "asc" }, { hora_inicio: "asc" }],
  });
  return NextResponse.json({
    data: rangos.map((range) => ({
      ...range,
      id_turno_rango: range.id_turno_rango.toString(),
      hora_inicio: range.hora_inicio.toISOString().slice(11, 16),
      hora_fin: range.hora_fin.toISOString().slice(11, 16),
    })),
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
  }
  const validation = validateTurnoRangoInput(body);
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos.", errors: validation.errors }, { status: 400 });
  }
  const prisma = getPrismaClient();
  const turno = await prisma.catTurno.findUnique({
    where: { id_turno: validation.data.id_turno },
    select: { estatus: true },
  });
  if (!turno || !turno.estatus) {
    return NextResponse.json(
      { ok: false, msg: "Selecciona un turno activo.", errors: { id_turno: "Selecciona un turno activo." } },
      { status: 400 },
    );
  }
  const range = validation.data;
  const row = await prisma.turnoRango.create({
    data: {
      id_turno: range.id_turno,
      dia_semana: range.dia_semana,
      hora_inicio: new Date(`1970-01-01T${range.hora_inicio}:00.000Z`),
      hora_fin: new Date(`1970-01-01T${range.hora_fin}:00.000Z`),
      estatus: range.estatus,
    },
  });
  return NextResponse.json(
    {
      ok: true,
      msg: "Rango de turno creado correctamente.",
      data: {
        ...row,
        id_turno_rango: row.id_turno_rango.toString(),
        hora_inicio: row.hora_inicio.toISOString().slice(11, 16),
        hora_fin: row.hora_fin.toISOString().slice(11, 16),
      },
    },
    { status: 201 },
  );
}
