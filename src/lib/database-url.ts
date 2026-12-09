export function getDatabaseUrl(environment: NodeJS.ProcessEnv) {
  const configuredUrl = environment.DATABASE_URL?.trim();
  if (!configuredUrl) {
    throw new Error("Configura DATABASE_URL con la conexión PostgreSQL de Supabase.");
  }
  let url: URL;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new Error("DATABASE_URL debe ser una URL PostgreSQL válida.");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("DATABASE_URL debe usar PostgreSQL de Supabase, no MySQL.");
  }
  if (
    ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname) ||
    !url.hostname || !url.username || url.pathname.length <= 1
  ) {
    throw new Error("DATABASE_URL debe apuntar a Supabase con usuario y base de datos, no a una base local.");
  }
  return configuredUrl;
}
