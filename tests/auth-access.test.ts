import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server.js";
import { proxy } from "../src/proxy.ts";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "../src/lib/supabase-auth.ts";

test("exige autenticación en páginas y APIs sin permitir acceso directo", async (t) => {
  const previousEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_ADMIN_EMAILS: process.env.SUPABASE_ADMIN_EMAILS,
  };
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_fixture";
  process.env.SUPABASE_ADMIN_EMAILS = "admin@example.com";
  const user = { id: "admin-1", email: "admin@example.com", email_confirmed_at: "2026-12-03" };
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json(user));
  t.after(() => {
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  await t.test("login y endpoint de autenticación permanecen accesibles", async () => {
    for (const path of ["/login", "/api/auth/session"]) {
      const response = await proxy(new NextRequest(`http://localhost${path}`));
      assert.equal(response.headers.get("x-middleware-next"), "1");
    }
    assert.equal(fetchMock.mock.callCount(), 0);
  });

  await t.test("todas las páginas privadas redirigen sin sesión", async () => {
    for (const path of ["/", "/catalogos/aulas", "/admin/estructuras", "/herramientas/simulador-horarios"]) {
      const response = await proxy(new NextRequest(`http://localhost${path}`));
      assert.equal(response.status, 307);
      assert.equal(response.headers.get("location"), "http://localhost/login");
      assert.equal(response.headers.get("Cache-Control"), "no-store");
    }
  });

  await t.test("las APIs no redirigen ni entregan datos sin sesión", async () => {
    for (const path of ["/api/catalogos/aulas", "/api/admin/structures", "/api/auth/other"]) {
      const response = await proxy(new NextRequest(`http://localhost${path}`));
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { error: "Se requiere iniciar sesión." });
    }
  });

  await t.test("una cookie inventada no autoriza acceso", async () => {
    fetchMock.mock.mockImplementation(async () => new Response(null, { status: 401 }));
    const response = await proxy(new NextRequest("http://localhost/", {
      headers: { cookie: `${ACCESS_COOKIE}=fake` },
    }));
    assert.equal(response.status, 307);
    assert.equal(response.cookies.get(ACCESS_COOKIE)?.value, "");
  });

  await t.test("rechaza usuarios no autorizados aunque tengan token", async () => {
    fetchMock.mock.mockImplementation(async () => Response.json({ ...user, email: "other@example.com" }));
    const response = await proxy(new NextRequest("http://localhost/api/catalogos/aulas", {
      headers: { cookie: `${ACCESS_COOKIE}=valid-but-not-admin` },
    }));
    assert.equal(response.status, 401);
  });

  await t.test("permite páginas y APIs con sesión confirmada y autorizada", async () => {
    fetchMock.mock.mockImplementation(async () => Response.json(user));
    for (const path of ["/", "/api/catalogos/aulas"]) {
      const response = await proxy(new NextRequest(`http://localhost${path}`, {
        headers: { cookie: `${ACCESS_COOKIE}=valid` },
      }));
      assert.equal(response.headers.get("x-middleware-next"), "1");
      assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    }
  });

  await t.test("renueva y transmite el nuevo token a los endpoints protegidos", async () => {
    fetchMock.mock.mockImplementation(async () => Response.json({
      access_token: "renewed-access",
      refresh_token: "renewed-refresh",
      expires_in: 3600,
      user,
    }));
    const response = await proxy(new NextRequest("http://localhost/api/admin/structures", {
      headers: { cookie: `${REFRESH_COOKIE}=old-refresh` },
    }));
    assert.equal(response.headers.get("x-middleware-next"), "1");
    assert.equal(response.cookies.get(ACCESS_COOKIE)?.value, "renewed-access");
    assert.equal(response.cookies.get(REFRESH_COOKIE)?.value, "renewed-refresh");
    assert.match(response.headers.get("x-middleware-request-cookie") ?? "", /upiem_admin_access=renewed-access/);
    assert.equal(response.cookies.get(ACCESS_COOKIE)?.httpOnly, true);
    assert.equal(response.cookies.get(ACCESS_COOKIE)?.sameSite, "strict");
  });

  await t.test("impide modificaciones desde un origen distinto", async () => {
    const response = await proxy(new NextRequest("http://localhost/api/catalogos/aulas", {
      method: "POST",
      headers: { origin: "https://other.example", cookie: `${ACCESS_COOKIE}=valid` },
    }));
    assert.equal(response.status, 403);
    fetchMock.mock.mockImplementation(async () => Response.json(user));
    const allowed = await proxy(new NextRequest("http://localhost/api/catalogos/aulas", {
      method: "POST",
      headers: { origin: "http://localhost", cookie: `${ACCESS_COOKIE}=valid` },
    }));
    assert.equal(allowed.headers.get("x-middleware-next"), "1");
  });

  await t.test("ante fallo del proveedor bloquea el acceso sin borrar la sesión", async () => {
    fetchMock.mock.mockImplementation(async () => new Response(null, { status: 503 }));
    for (const cookie of [`${ACCESS_COOKIE}=valid`, `${REFRESH_COOKIE}=valid`]) {
      const response = await proxy(new NextRequest("http://localhost/", { headers: { cookie } }));
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("set-cookie"), null);
      assert.equal(response.headers.get("x-middleware-next"), null);
    }
  });
});
