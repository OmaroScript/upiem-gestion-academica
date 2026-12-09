import type { Metadata } from "next";
import PasswordChangeForm from "./PasswordChangeForm";

export const metadata: Metadata = {
  title: "Cambiar contraseña | UPIEM",
};

export default function SecurityPage() {
  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Seguridad de la cuenta</h1>
          <p className="muted">Actualiza tu contraseña de acceso.</p>
        </div>
      </div>
      <PasswordChangeForm />
    </section>
  );
}
