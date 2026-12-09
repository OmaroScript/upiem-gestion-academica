"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./auth.module.css";

export default function AuthForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null &&
          typeof (result as Record<string, unknown>).error === "string"
          ? (result as { error: string }).error
          : "No se pudo iniciar sesión.";
        setError(message);
        return;
      }
      if (
        typeof result !== "object" || result === null ||
        !("user" in result) || typeof result.user !== "object" || result.user === null ||
        !("email" in result.user) || typeof result.user.email !== "string"
      ) {
        setError("El servidor no devolvió una sesión válida. Intenta nuevamente.");
        return;
      }
      setPassword("");
      router.replace("/admin/estructuras");
      router.refresh();
    } catch {
      setError("No se pudo contactar al servidor de autenticación.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className={styles.shell} aria-label="Acceso a UPIEM">
      <aside className={styles.presentation}>
        <div className={styles.brand}><span className={styles.mark} aria-hidden="true">U</span> UPIEM Gestión Académica</div>
        <div className={styles.introduction}>
          <span className={styles.eyebrow}>GESTIÓN ACADÉMICA</span>
          <h2>Un nuevo ciclo.<br />Todo en su lugar.</h2>
          <p>Organiza tus entregas semestrales y conserva el historial de tu estructura académica en un solo espacio.</p>
        </div>
        <ul className={styles.features}>
          <li><span aria-hidden="true">01</span><div><strong>Entregas por semestre</strong><p>Archivos y versiones organizados por ciclo.</p></div></li>
          <li><span aria-hidden="true">02</span><div><strong>Historial sin perder información</strong><p>Publica una versión y conserva las anteriores.</p></div></li>
          <li><span aria-hidden="true">03</span><div><strong>Acceso administrativo</strong><p>Información disponible para cuentas autorizadas.</p></div></li>
        </ul>
      </aside>
      <div className={styles.panel}>
        <span className={styles.tag}>PORTAL ADMINISTRATIVO</span>
        <h1>Bienvenido de nuevo</h1>
        <p className={styles.subtitle}>Ingresa con tu cuenta autorizada para gestionar las estructuras.</p>
        <form className={styles.form} onSubmit={submit} aria-busy={submitting}>
          <div className={styles.field}>
            <label htmlFor="login-email">Correo electrónico</label>
            <input
              id="login-email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              disabled={submitting}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nombre@institucion.edu.mx"
              required
              type="email"
              value={email}
              aria-describedby={error ? "login-error" : undefined}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="login-password">Contraseña</label>
            <div className={styles.password}>
              <input
                id="login-password"
                autoComplete="current-password"
                maxLength={1024}
                disabled={submitting}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Ingresa tu contraseña"
                required
                type={showPassword ? "text" : "password"}
                value={password}
                aria-describedby={error ? "login-error" : undefined}
              />
              <button
                type="button"
                disabled={submitting}
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={showPassword}
                aria-controls="login-password"
                onClick={() => setShowPassword((visible) => !visible)}
              >{showPassword ? "Ocultar" : "Mostrar"}</button>
            </div>
          </div>
          {error && <div className={styles.error} id="login-error" role="alert">{error}</div>}
          <button className={styles.submit} disabled={submitting} type="submit">
            {submitting && <span className={styles.spinner} aria-hidden="true" />}
            <span role="status">{submitting ? "Validando acceso…" : "Iniciar sesión"}</span>
            {!submitting && <span aria-hidden="true">→</span>}
          </button>
        </form>
        <p className={styles.help}>¿Necesitas acceso o recuperar tu contraseña? Contacta al administrador de tu institución.</p>
      </div>
    </section>
  );
}
