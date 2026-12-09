import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateTurnoInput } from "@/lib/turnos";

export const runtime = "nodejs";

export async function GET() {
  const turnos = await getPrismaClient().catTurno.findMany({
    orderBy: { id_turno: "asc" },
  });
  return NextResponse.json({ data: turnos });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." },
      { status: 400 },
    );
  }
  const validation = validateTurnoInput(body);
  if (!validation.data) {
    return NextResponse.json(
      { ok: false, msg: "Revisa los campos.", errors: validation.errors },
      { status: 400 },
    );
  }

  try {
    await getPrismaClient().$transaction(
      async (transaction) => {
        const [last] = await transaction.catTurno.findMany({
          orderBy: { id_turno: "desc" },
          take: 1,
          select: { id_turno: true },
        });
        await transaction.catTurno.create({
          data: { id_turno: (last?.id_turno ?? 0) + 1, ...validation.data! },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return NextResponse.json(
          {
            ok: false,
            msg: "Ya existe un turno con esa clave.",
            errors: { clave: "Ya existe un turno con esa clave." },
          },
          { status: 409 },
        );
      }
      if (error.code === "P2034") {
        return NextResponse.json(
          {
            ok: false,
            msg: "Otro turno se guardó al mismo tiempo. Actualiza la lista e inténtalo de nuevo.",
          },
          { status: 409 },
        );
      }
    }
    throw error;
  }
  return NextResponse.json(
    { ok: true, msg: "Turno registrado correctamente." },
    { status: 201 },
  );
}
