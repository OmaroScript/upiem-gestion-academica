import AuthForm from "../auth/AuthForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Iniciar sesión | UPIEM",
};

export default function AdminLoginPage() {
  return <AuthForm />;
}
