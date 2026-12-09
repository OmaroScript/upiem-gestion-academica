import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { validateGrupoInput } from "@/lib/grupos";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

async function parseId(params: RouteContext["params"]) {
  const { id } = await params;
  const parsed = /^\d+$/.test(id) ? BigInt(id) : null;
  return parsed !== null && parsed > BigInt(0) ? parsed : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador del grupo no es válido." }, { status: 400 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
  }
  const validation = validateGrupoInput(body);
  if (!validation.data) {
    return NextResponse.json({ ok: false, msg: "Revisa los campos.", errors: validation.errors }, { status: 400 });
  }
  try {
    await getPrismaClient().catGrupo.update({
      where: { id_grupo: id },
      data: validation.data,
    });
    return NextResponse.json({ ok: true, msg: "Grupo actualizado correctamente." });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json({ ok: false, msg: "El grupo solicitado no existe." }, { status: 404 });
      }
      if (error.code === "P2002") {
        return NextResponse.json({ ok: false, msg: "El grupo ya existe.", errors: { grupo: "El grupo ya existe." } }, { status: 409 });
      }
      if (error.code === "P2003") {
        return NextResponse.json({ ok: false, msg: "La carrera, modalidad o turno seleccionado no existe." }, { status: 400 });
      }
    }
    throw error;
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const id = await parseId(context.params);
  if (id === null) {
    return NextResponse.json({ ok: false, msg: "El identificador del grupo no es válido." }, { status: 400 });
  }
  try {
    await getPrismaClient().catGrupo.update({
      where: { id_grupo: id },
      data: { estatus: false },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ ok: false, msg: "El grupo solicitado no existe." }, { status: 404 });
    }
    throw error;
  }
  return NextResponse.json({ ok: true, msg: "Grupo desactivado correctamente." });
}
