import { NextRequest, NextResponse } from "next/server.js";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  getAdminUser,
  refreshAdminSession,
} from "./lib/supabase-auth.ts";
import { clearSessionCookies, setSessionCookies } from "./lib/session-cookies.ts";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (pathname === "/login" || pathname === "/api/auth/session") {
    return NextResponse.next();
  }

  const isApi = pathname === "/api" || pathname.startsWith("/api/");
  if (
    isApi &&
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    request.headers.get("origin") !== request.nextUrl.origin
  ) {
    return NextResponse.json({ error: "Origen de solicitud no permitido." }, {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
    if (accessToken && await getAdminUser(accessToken)) {
      const response = NextResponse.next();
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }

    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
    if (refreshToken) {
      const session = await refreshAdminSession(refreshToken);
      if (session) {
        request.cookies.set(ACCESS_COOKIE, session.tokens.access_token);
        request.cookies.set(REFRESH_COOKIE, session.tokens.refresh_token);
        const headers = new Headers(request.headers);
        headers.set("cookie", request.cookies.toString());
        const response = NextResponse.next({ request: { headers } });
        response.headers.set("Cache-Control", "private, no-store");
        setSessionCookies(response, session.tokens);
        return response;
      }
    }

    const response = isApi
      ? NextResponse.json({ error: "Se requiere iniciar sesión." }, { status: 401 })
      : NextResponse.redirect(new URL("/login", request.url));
    response.headers.set("Cache-Control", "no-store");
    clearSessionCookies(response);
    return response;
  } catch {
    return NextResponse.json({ error: "No se pudo verificar la sesión. Intenta nuevamente." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
