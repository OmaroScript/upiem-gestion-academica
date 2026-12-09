import { NextRequest, NextResponse } from "next/server.js";
import {
  ACCESS_COOKIE,
  getAdminUser,
  signInAdmin,
  updateAdminPassword,
} from "../../../../lib/supabase-auth.ts";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (
    request.headers.get("origin") !== request.nextUrl.origin ||
    !request.headers.get("content-type")?.toLocaleLowerCase("en-US").startsWith("application/json")
  ) {
    return NextResponse.json({ error: "Origen de solicitud no permitido." }, { status: 403 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 4096) {
    return NextResponse.json({ error: "La solicitud excede el tamaño permitido." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "La solicitud no contiene datos válidos." }, { status: 400 });
  }
  if (
    typeof body !== "object" || body === null ||
    typeof (body as Record<string, unknown>).currentPassword !== "string" ||
    typeof (body as Record<string, unknown>).newPassword !== "string"
  ) {
    return NextResponse.json({ error: "Completa la contraseña actual y la nueva contraseña." }, { status: 400 });
  }

  const { currentPassword, newPassword } = body as {
    currentPassword: string;
    newPassword: string;
  };
  if (
    currentPassword.length > 1024 ||
    newPassword.length < 12 ||
    newPassword.length > 1024
  ) {
    return NextResponse.json({
      error: "La nueva contraseña debe tener entre 12 y 1024 caracteres.",
    }, { status: 400 });
  }

  try {
    const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
    if (!accessToken) {
      return NextResponse.json({ error: "Se requiere una sesión activa." }, { status: 401 });
    }
    const user = await getAdminUser(accessToken);
    if (!user) {
      return NextResponse.json({ error: "La sesión no está autorizada." }, { status: 401 });
    }

    const verifiedSession = await signInAdmin(user.email, currentPassword);
    if (!verifiedSession || verifiedSession.user.id !== user.id) {
      return NextResponse.json({ error: "La contraseña actual no es correcta." }, { status: 401 });
    }

    const updated = await updateAdminPassword(accessToken, newPassword);
    if (!updated) {
      return NextResponse.json({ error: "No se pudo actualizar la contraseña. Verifica los requisitos e inténtalo nuevamente." }, { status: 400 });
    }
    return NextResponse.json({ ok: true }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "No se pudo actualizar la contraseña. Intenta nuevamente." }, { status: 503 });
  }
}
