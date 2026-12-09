import { getSupabaseAuthConfig } from "./supabase-config.ts";

export const ACCESS_COOKIE = "upiem_admin_access";
export const REFRESH_COOKIE = "upiem_admin_refresh";

export type SupabaseAuthUser = {
  id: string;
  email: string;
  email_confirmed_at?: string | null;
};

export type SupabaseAuthTokens = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
};

type AuthConfig = ReturnType<typeof getSupabaseAuthConfig>;

function getConfig() {
  return getSupabaseAuthConfig({
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_ADMIN_EMAILS: process.env.SUPABASE_ADMIN_EMAILS,
  });
}

function isAuthUser(value: unknown): value is SupabaseAuthUser {
  return typeof value === "object" &&
    value !== null &&
    typeof (value as Record<string, unknown>).id === "string" &&
    typeof (value as Record<string, unknown>).email === "string";
}

function isAuthTokens(value: unknown): value is SupabaseAuthTokens {
  return typeof value === "object" &&
    value !== null &&
    typeof (value as Record<string, unknown>).access_token === "string" &&
    typeof (value as Record<string, unknown>).refresh_token === "string" &&
    typeof (value as Record<string, unknown>).expires_in === "number";
}

async function authRequest(
  config: AuthConfig,
  path: string,
  init: RequestInit = {},
) {
  return fetch(`${config.url}/auth/v1/${path}`, {
    ...init,
    headers: {
      apikey: config.publishableKey,
      "Content-Type": "application/json",
      ...init.headers,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

export function isAuthorizedAdmin(
  user: SupabaseAuthUser,
  adminEmails: string[],
) {
  return Boolean(user.email_confirmed_at) &&
    adminEmails.includes(user.email.trim().toLocaleLowerCase("en-US"));
}

export async function signInAdmin(email: string, password: string) {
  const config = getConfig();
  const response = await authRequest(config, "token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email: email.trim(), password }),
  });
  if (!response.ok) return null;
  const payload: unknown = await response.json();
  if (
    typeof payload !== "object" ||
    payload === null ||
    !isAuthTokens(payload) ||
    !isAuthUser((payload as Record<string, unknown>).user)
  ) return null;
  const tokens = payload as SupabaseAuthTokens & { user: SupabaseAuthUser };
  if (!isAuthorizedAdmin(tokens.user, config.adminEmails)) return null;
  return { tokens, user: tokens.user };
}

export async function updateAdminPassword(accessToken: string, password: string) {
  const config = getConfig();
  const response = await authRequest(config, "user", {
    method: "PUT",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ password }),
  });
  if ([400, 401, 403].includes(response.status)) return false;
  if (!response.ok) throw new Error("No se pudo actualizar la contraseña en el servicio de autenticación.");
  return true;
}

export async function getAdminUser(accessToken: string) {
  const config = getConfig();
  const response = await authRequest(config, "user", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("No se pudo verificar la sesión con el servicio de autenticación.");
  const user: unknown = await response.json();
  return isAuthUser(user) && isAuthorizedAdmin(user, config.adminEmails)
    ? user
    : null;
}

export async function refreshAdminSession(refreshToken: string) {
  const config = getConfig();
  const response = await authRequest(config, "token?grant_type=refresh_token", {
    method: "POST",
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if ([400, 401, 403].includes(response.status)) return null;
  if (!response.ok) throw new Error("No se pudo renovar la sesión con el servicio de autenticación.");
  const payload: unknown = await response.json();
  if (
    typeof payload !== "object" ||
    payload === null ||
    !isAuthTokens(payload) ||
    !isAuthUser((payload as Record<string, unknown>).user)
  ) return null;
  const tokens = payload as SupabaseAuthTokens & { user: SupabaseAuthUser };
  if (!isAuthorizedAdmin(tokens.user, config.adminEmails)) return null;
  return { tokens, user: tokens.user };
}

export async function revokeAdminSession(accessToken: string) {
  const config = getConfig();
  const response = await authRequest(config, "logout?scope=local", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return response.ok;
}
