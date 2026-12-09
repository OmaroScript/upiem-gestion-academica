import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server.js";
import { POST } from "../src/app/api/auth/password/route.ts";
import { ACCESS_COOKIE } from "../src/lib/supabase-auth.ts";

const user = {
  id: "admin-1",
  email: "admin@example.com",
  email_confirmed_at: "2026-12-04T00:00:00.000Z",
};

function passwordRequest(body: unknown, options: { origin?: string; cookie?: string } = {}) {
  return new NextRequest("http://localhost/api/auth/password", {
    method: "POST",
    headers: {
      origin: options.origin ?? "http://localhost",
      "content-type": "application/json",
      ...(options.cookie ? { cookie: options.cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

test("cambia la contraseña tras autenticar sesión y verificar la contraseña actual", async (t) => {
  const previousEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_ADMIN_EMAILS: process.env.SUPABASE_ADMIN_EMAILS,
  };
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_fixture";
  process.env.SUPABASE_ADMIN_EMAILS = "admin@example.com";
  t.after(() => {
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  await t.test("actualiza la contraseña sin devolverla ni exponer tokens", async (t) => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    t.mock.method(globalThis, "fetch", async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith("/auth/v1/user") && init?.method !== "PUT") {
        return Response.json(user);
      }
      if (url.includes("/auth/v1/token?grant_type=password")) {
        assert.deepEqual(JSON.parse(String(init?.body)), {
          email: user.email,
          password: "current-password",
        });
        return Response.json({
          access_token: "reauthenticated-token",
          refresh_token: "reauthenticated-refresh",
          expires_in: 3600,
          user,
        });
      }
      if (url.endsWith("/auth/v1/user") && init?.method === "PUT") {
        assert.equal(new Headers(init.headers).get("authorization"), "Bearer current-session-token");
        assert.deepEqual(JSON.parse(String(init.body)), { password: "a-new-password-long-enough" });
        return Response.json(user);
      }
      throw new Error(`Unexpected authentication request: ${url}`);
    });

    const response = await POST(passwordRequest({
      currentPassword: "current-password",
      newPassword: "a-new-password-long-enough",
    }, { cookie: `${ACCESS_COOKIE}=current-session-token` }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(calls.length, 3);
  });

  await t.test("no actualiza cuando la contraseña actual es incorrecta", async (t) => {
    let updated = false;
    t.mock.method(globalThis, "fetch", async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) return Response.json(user);
      if (url.includes("/auth/v1/token?grant_type=password")) {
        return new Response(null, { status: 400 });
      }
      if (url.endsWith("/auth/v1/user")) updated = true;
      return Response.json({});
    });
    const response = await POST(passwordRequest({
      currentPassword: "wrong-password",
      newPassword: "a-new-password-long-enough",
    }, { cookie: `${ACCESS_COOKIE}=current-session-token` }));
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "La contraseña actual no es correcta." });
    assert.equal(updated, false);
  });

  await t.test("rechaza contraseñas nuevas demasiado cortas antes de contactar Auth", async (t) => {
    const fetchMock = t.mock.method(globalThis, "fetch", async () => {
      throw new Error("Auth should not be called for invalid input");
    });
    const response = await POST(passwordRequest({
      currentPassword: "current-password",
      newPassword: "short",
    }, { cookie: `${ACCESS_COOKIE}=current-session-token` }));
    assert.equal(response.status, 400);
    assert.equal(fetchMock.mock.callCount(), 0);
  });

  await t.test("rechaza solicitudes cross-origin y sesiones ausentes", async (t) => {
    const fetchMock = t.mock.method(globalThis, "fetch", async () => {
      throw new Error("Auth should not be called for rejected requests");
    });
    const crossOrigin = await POST(passwordRequest({
      currentPassword: "current-password",
      newPassword: "a-new-password-long-enough",
    }, { origin: "https://other.example", cookie: `${ACCESS_COOKIE}=token` }));
    assert.equal(crossOrigin.status, 403);

    const noSession = await POST(passwordRequest({
      currentPassword: "current-password",
      newPassword: "a-new-password-long-enough",
    }));
    assert.equal(noSession.status, 401);
    assert.equal(fetchMock.mock.callCount(), 0);
  });

  await t.test("rechaza si la identidad reautenticada no coincide con la sesión", async (t) => {
    let updateAttempted = false;
    t.mock.method(globalThis, "fetch", async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user") && init?.method !== "PUT") {
        return Response.json(user);
      }
      if (url.includes("/auth/v1/token?grant_type=password")) {
        return Response.json({
          access_token: "other-token",
          refresh_token: "other-refresh",
          expires_in: 3600,
          user: { ...user, id: "other-user" },
        });
      }
      updateAttempted = true;
      return Response.json({});
    });
    const response = await POST(passwordRequest({
      currentPassword: "current-password",
      newPassword: "a-new-password-long-enough",
    }, { cookie: `${ACCESS_COOKIE}=current-session-token` }));
    assert.equal(response.status, 401);
    assert.equal(updateAttempted, false);
  });
});
