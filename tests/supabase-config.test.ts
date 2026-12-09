import assert from "node:assert/strict";
import test from "node:test";
import { isAuthorizedAdmin } from "../src/lib/supabase-auth.ts";
import {
  getSupabaseAuthConfig,
  getSupabaseServerConfig,
} from "../src/lib/supabase-config.ts";

test("valida la configuración privada del servidor Supabase", () => {
  assert.deepEqual(getSupabaseServerConfig({
    SUPABASE_URL: " https://example.supabase.co/ ",
    SUPABASE_SECRET_KEY: "sb_secret_test_fixture",
  }), {
    url: "https://example.supabase.co",
    secretKey: "sb_secret_test_fixture",
  });
});

test("rechaza configuración incompleta, URL insegura y claves públicas", () => {
  assert.throws(() => getSupabaseServerConfig({}), /Configura/);
  for (const url of [
    "not a url",
    "http://example.supabase.co",
    "https://user:password@example.supabase.co",
    "https://example.supabase.co/rest/v1",
    "https://example.supabase.co?key=test",
  ]) {
    assert.throws(() => getSupabaseServerConfig({
      SUPABASE_URL: url,
      SUPABASE_SECRET_KEY: "sb_secret_test_fixture",
    }), /SUPABASE_URL/);
  }
  assert.throws(() => getSupabaseServerConfig({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SECRET_KEY: "sb_publishable_test_fixture",
  }), /clave secreta/);
});

test("valida la lista de administradores y la clave publicable de Auth", () => {
  assert.deepEqual(getSupabaseAuthConfig({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_fixture",
    SUPABASE_ADMIN_EMAILS: "Admin@example.com, other@example.com, admin@example.com",
  }), {
    url: "https://example.supabase.co",
    publishableKey: "sb_publishable_test_fixture",
    adminEmails: ["admin@example.com", "other@example.com"],
  });
  assert.throws(() => getSupabaseAuthConfig({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_secret_wrong_key_type",
    SUPABASE_ADMIN_EMAILS: "admin@example.com",
  }), /clave publicable/);
  assert.throws(() => getSupabaseAuthConfig({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_fixture",
    SUPABASE_ADMIN_EMAILS: "not-an-email",
  }), /correo no válido/);
});

test("solo autoriza correos de lista con correo confirmado", () => {
  const admins = ["admin@example.com"];
  assert.equal(isAuthorizedAdmin({
    id: "user-1",
    email: "ADMIN@example.com",
    email_confirmed_at: "2026-12-03T00:00:00.000Z",
  }, admins), true);
  assert.equal(isAuthorizedAdmin({
    id: "user-2",
    email: "admin@example.com",
    email_confirmed_at: null,
  }, admins), false);
  assert.equal(isAuthorizedAdmin({
    id: "user-3",
    email: "other@example.com",
    email_confirmed_at: "2026-12-03T00:00:00.000Z",
  }, admins), false);
});
