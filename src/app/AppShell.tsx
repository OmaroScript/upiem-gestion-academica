"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const navigation = [
  {
    label: "General",
    links: [
      { label: "Inicio", href: "/", mark: "01" },
      { label: "Estructuras por ciclo", href: "/admin/estructuras", mark: "02" },
      { label: "Catálogo compartido C20", href: "/admin/c20-catalogos", mark: "C2" },
      { label: "Generador C20", href: "/admin/c20-generador", mark: "C3" },
      { label: "Catálogos", href: "/catalogos", mark: "03" },
      { label: "Parámetros de oferta", href: "/parametros/oferta", mark: "04" },
    ],
  },
  {
    label: "Herramientas",
    links: [
      { label: "Revisión de estructura", href: "/herramientas/revision-estructura", mark: "05" },
      { label: "Simulador de horarios", href: "/herramientas/simulador-horarios", mark: "06" },
    ],
  },
  {
    label: "Catálogos académicos",
    links: [
      { label: "Profesores", href: "/catalogos/profesores", mark: "PR" },
      { label: "Ciclos", href: "/catalogos/ciclos", mark: "CI" },
      { label: "Carreras", href: "/catalogos/carreras", mark: "CA" },
      { label: "Niveles académicos", href: "/catalogos/niveles-academicos", mark: "NA" },
      { label: "Grupos", href: "/catalogos/grupos", mark: "GR" },
      { label: "Planes de estudio", href: "/catalogos/planes", mark: "PL" },
      { label: "Materias", href: "/catalogos/materias", mark: "MA" },
      { label: "Aulas", href: "/catalogos/aulas", mark: "AU" },
      { label: "Tipos de aula", href: "/catalogos/tipos-aula", mark: "TA" },
      { label: "Turnos", href: "/catalogos/turnos", mark: "TU" },
      { label: "Rangos de turno", href: "/catalogos/turno-rango", mark: "RT" },
      { label: "Plazas docentes", href: "/catalogos/plazas-docentes", mark: "PD" },
      { label: "Zonas pagadoras", href: "/catalogos/zonas-pagadoras", mark: "ZP" },
    ],
  },
];

const pageNames = navigation.flatMap((group) => group.links)
  .concat([{ label: "Seguridad de la cuenta", href: "/cuenta/seguridad", mark: "SC" }]);

function matchesPath(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export default function AppShell({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  if (pathname === "/login") {
    return <main className="login-container">{children}</main>;
  }

  const activeHref = pageNames
    .map(({ href }) => href)
    .filter((href) => matchesPath(pathname, href))
    .sort((left, right) => right.length - left.length)[0];
  const pageName = pageNames.find(({ href }) => href === activeHref)?.label ?? "UPIEM";

  async function signOut() {
    setSigningOut(true);
    setSignOutError("");
    try {
      const response = await fetch("/api/auth/session", { method: "DELETE" });
      if (!response.ok) {
        setSignOutError("No se pudo cerrar la sesión. Intenta nuevamente.");
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setSignOutError("No se pudo contactar al servicio para cerrar la sesión.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className={`app-frame${menuOpen ? " menu-open" : ""}`}>
      {menuOpen && (
        <button
          aria-label="Cerrar navegación"
          className="sidebar-backdrop"
          onClick={() => setMenuOpen(false)}
          type="button"
        />
      )}
      <aside className="sidebar" aria-label="Menú de la aplicación">
        <Link className="sidebar-brand" href="/" onClick={() => setMenuOpen(false)}>
          <span className="sidebar-brand-mark" aria-hidden="true">U</span>
          <span className="sidebar-brand-copy">
            <strong>UPIEM</strong>
            <small>GESTIÓN ACADÉMICA</small>
          </span>
        </Link>

        <nav className="sidebar-nav" aria-label="Navegación principal">
          {navigation.map((group) => (
            <section className="nav-group" key={group.label}>
              <h2>{group.label}</h2>
              {group.links.map((link) => (
                <Link
                  aria-current={activeHref === link.href ? "page" : undefined}
                  className="sidebar-link"
                  href={link.href}
                  key={link.href}
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="sidebar-link-mark" aria-hidden="true">{link.mark}</span>
                  <span>{link.label}</span>
                </Link>
              ))}
            </section>
          ))}
        </nav>

        <div className="sidebar-footer">
          <Link
            aria-current={activeHref === "/cuenta/seguridad" ? "page" : undefined}
            className="sidebar-link"
            href="/cuenta/seguridad"
            onClick={() => setMenuOpen(false)}
          >
            <span className="sidebar-link-mark" aria-hidden="true">SC</span>
            <span>Seguridad de cuenta</span>
          </Link>
          {signOutError && <p className="sidebar-error" role="alert">{signOutError}</p>}
          <button className="signout-button" disabled={signingOut} onClick={() => void signOut()} type="button">
            <span aria-hidden="true">↗</span>
            {signingOut ? "Cerrando sesión…" : "Cerrar sesión"}
          </button>
          <p className="sidebar-caption">UPIEM · Gestión académica</p>
        </div>
      </aside>

      <div className="app-content">
        <header className="topbar">
          <button
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
            className="menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            <span aria-hidden="true">{menuOpen ? "×" : "☰"}</span>
          </button>
          <div className="topbar-heading">
            <span className="topbar-overline">PORTAL UPIEM <span aria-hidden="true">/</span> ESTRUCTURA</span>
            <strong>{pageName}</strong>
          </div>
          <div className="topbar-status"><span aria-hidden="true" /> Espacio de trabajo</div>
        </header>
        <main className="app-main">
          <div className="app-main-inner">{children}</div>
        </main>
      </div>
    </div>
  );
}
