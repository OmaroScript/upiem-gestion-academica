import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  getAdminUser,
  refreshAdminSession,
  revokeAdminSession,
  signInAdmin,
  type SupabaseAuthUser,
} from "@/lib/supabase-auth";
import { clearSessionCookies, setSessionCookies } from "@/lib/session-cookies";

export const runtime = "nodejs";

function userResponse(user: SupabaseAuthUser) {
  const response = NextResponse.json({ user: { id: user.id, email: user.email } }, {
    headers: { "Cache-Control": "no-store" },
  });
  return response;
}

export async function POST(request: NextRequest) {
  try {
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
    const body: unknown = await request.json();
    if (
      typeof body !== "object" ||
      body === null ||
      typeof (body as Record<string, unknown>).email !== "string" ||
      typeof (body as Record<string, unknown>).password !== "string" ||
      (body as Record<string, string>).email.length > 254 ||
      (body as Record<string, string>).password.length > 1024
    ) {
      return NextResponse.json({ error: "Ingresa un correo y contraseña válidos." }, { status: 400 });
    }
    const { email, password } = body as { email: string; password: string };
    const session = await signInAdmin(email, password);
    if (!session) {
      return NextResponse.json(
        { error: "No se pudo iniciar sesión. Verifica las credenciales y que el correo esté autorizado como administrador." },
        { status: 401 },
      );
    }
    const response = userResponse(session.user);
    setSessionCookies(response, session.tokens);
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error de autenticación.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
    if (accessToken) {
      const user = await getAdminUser(accessToken);
      if (user) return userResponse(user);
    }
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
    if (refreshToken) {
      const session = await refreshAdminSession(refreshToken);
      if (session) {
        const response = userResponse(session.user);
        setSessionCookies(response, session.tokens);
        return response;
      }
    }
    const response = NextResponse.json({ error: "Sesión no autorizada." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
    clearSessionCookies(response);
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error de autenticación.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Origen de solicitud no permitido." }, { status: 403 });
  }
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const response = NextResponse.json({ ok: true }, {
    headers: { "Cache-Control": "no-store" },
  });
  clearSessionCookies(response);
  if (accessToken) {
    try {
      const revoked = await revokeAdminSession(accessToken);
      if (!revoked) {
        const failedResponse = NextResponse.json({ error: "Se cerró la sesión local, pero no se pudo revocar la sesión remota." }, {
          status: 503,
          headers: { "Cache-Control": "no-store" },
        });
        clearSessionCookies(failedResponse);
        return failedResponse;
      }
    } catch {
      const failedResponse = NextResponse.json({ error: "Se cerró la sesión local, pero no se pudo revocar la sesión remota." }, {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
      clearSessionCookies(failedResponse);
      return failedResponse;
    }
  }
  return response;
}
