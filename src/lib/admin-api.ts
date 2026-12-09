import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, getAdminUser } from "./supabase-auth";

export async function requireAdmin(request: NextRequest) {
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "Se requiere una sesión administrativa." }, { status: 401 });
  }
  const user = await getAdminUser(token);
  if (!user) {
    return NextResponse.json({ error: "La sesión no está autorizada." }, { status: 401 });
  }
  return null;
}

export function requireSameOrigin(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Origen de solicitud no permitido." }, { status: 403 });
  }
  return null;
}

export function adminApiError(error: unknown) {
  const message = error instanceof Error ? error.message : "Error al procesar la solicitud administrativa.";
  return NextResponse.json({ error: message }, { status: 500 });
}
