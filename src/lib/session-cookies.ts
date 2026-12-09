import { NextResponse } from "next/server.js";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  type SupabaseAuthTokens,
} from "./supabase-auth.ts";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

export function setSessionCookies(response: NextResponse, tokens: SupabaseAuthTokens) {
  response.cookies.set(ACCESS_COOKIE, tokens.access_token, {
    ...cookieOptions,
    maxAge: Math.max(60, Math.min(tokens.expires_in, 3600)),
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refresh_token, {
    ...cookieOptions,
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function clearSessionCookies(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}
