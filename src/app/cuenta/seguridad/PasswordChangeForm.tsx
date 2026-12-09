"use client";

import { FormEvent, useState } from "react";
import styles from "./password.module.css";

function responseError(value: unknown) {
  return typeof value === "object" && value !== null &&
    typeof (value as Record<string, unknown>).error === "string"
    ? (value as { error: string }).error
    : "No se pudo actualizar la contraseña.";
}

export default function PasswordChangeForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    setError("");
    setMessage("");
    if (newPassword !== confirmation) {
      setError("La confirmación no coincide con la nueva contraseña.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("La nueva contraseña debe ser diferente a la actual.");
      return;
    }

    setWorking(true);
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(responseError(result));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      setMessage("Tu contraseña se actualizó correctamente.");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "No se pudo actualizar la contraseña.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <div className={styles.field}>
        <label htmlFor="current-password">Contraseña actual</label>
        <input
          autoComplete="current-password"
          disabled={working}
          id="current-password"
          maxLength={1024}
          onChange={(event) => setCurrentPassword(event.target.value)}
          required
          type="password"
          value={currentPassword}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor="new-password">Nueva contraseña</label>
        <input
          autoComplete="new-password"
          disabled={working}
          id="new-password"
          maxLength={1024}
          minLength={12}
          onChange={(event) => setNewPassword(event.target.value)}
          required
          type="password"
          value={newPassword}
        />
        <span className={styles.hint}>Usa al menos 12 caracteres.</span>
      </div>
      <div className={styles.field}>
        <label htmlFor="confirm-password">Confirmar nueva contraseña</label>
        <input
          autoComplete="new-password"
          disabled={working}
          id="confirm-password"
          maxLength={1024}
          minLength={12}
          onChange={(event) => setConfirmation(event.target.value)}
          required
          type="password"
          value={confirmation}
        />
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.success} role="status">{message}</p>}
      <button className="button button-primary" disabled={working} type="submit">
        {working ? "Actualizando…" : "Cambiar contraseña"}
      </button>
    </form>
  );
}
