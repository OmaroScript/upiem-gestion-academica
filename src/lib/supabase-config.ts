type SupabaseEnvironment = {
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_ADMIN_EMAILS?: string;
};

// Only call from server-side code. Never serialize the returned key to a client.
export function getSupabaseServerConfig(env: SupabaseEnvironment) {
  const url = env.SUPABASE_URL?.trim();
  const secretKey = env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !secretKey) {
    throw new Error("Configura SUPABASE_URL y SUPABASE_SECRET_KEY en el entorno del servidor.");
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("SUPABASE_URL debe ser una URL válida del proyecto.");
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error("SUPABASE_URL debe usar HTTPS, sin credenciales, rutas ni parámetros.");
  }
  if (!secretKey.startsWith("sb_secret_")) {
    throw new Error("SUPABASE_SECRET_KEY debe ser una clave secreta del servidor (sb_secret_), no una clave pública.");
  }
  return { url: parsed.origin, secretKey };
}

export function getSupabaseAuthConfig(env: SupabaseEnvironment) {
  const url = env.SUPABASE_URL?.trim();
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const adminEmails = env.SUPABASE_ADMIN_EMAILS
    ?.split(",")
    .map((email) => email.trim().toLocaleLowerCase("en-US"))
    .filter(Boolean) ?? [];
  if (!url || !publishableKey || !adminEmails.length) {
    throw new Error(
      "Configura SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY y SUPABASE_ADMIN_EMAILS en el entorno del servidor.",
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("SUPABASE_URL debe ser una URL válida del proyecto.");
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error("SUPABASE_URL debe usar HTTPS, sin credenciales, rutas ni parámetros.");
  }
  if (!publishableKey.startsWith("sb_publishable_")) {
    throw new Error("SUPABASE_PUBLISHABLE_KEY debe ser una clave publicable del proyecto.");
  }
  if (adminEmails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new Error("SUPABASE_ADMIN_EMAILS contiene un correo no válido.");
  }
  return {
    url: parsed.origin,
    publishableKey,
    adminEmails: [...new Set(adminEmails)],
  };
}
