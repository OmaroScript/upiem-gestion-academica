import Link from "next/link";

const modules = [
  {
    code: "01",
    category: "VERSIONES SEMESTRALES",
    title: "Estructuras por ciclo",
    description: "Carga entregas, conserva versiones anteriores y publica la estructura vigente.",
    href: "/admin/estructuras",
  },
  {
    code: "02",
    category: "DATOS ACADÉMICOS",
    title: "Catálogos",
    description: "Consulta y administra los datos base que organizan la operación académica.",
    href: "/catalogos",
  },
  {
    code: "03",
    category: "REVISIÓN DE ARCHIVOS",
    title: "Revisión de estructura",
    description: "Valida archivos CSV y XLSX, encuentra observaciones y prepara los datos.",
    href: "/herramientas/revision-estructura",
  },
  {
    code: "04",
    category: "PLANEACIÓN",
    title: "Simulador de horarios",
    description: "Explora propuestas de horario con datos de demostración y preferencias.",
    href: "/herramientas/simulador-horarios",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="home-welcome">
        <div className="home-welcome-copy">
          <span>PLATAFORMA DE GESTIÓN ACADÉMICA</span>
          <h1>Tu estructura, en orden.</h1>
          <p>Un espacio para organizar la información académica, revisar entregas y mantener el historial de cada ciclo.</p>
        </div>
      </section>
      <div className="page-heading">
        <div>
          <h1>Panel de trabajo</h1>
          <p className="muted">Selecciona un módulo para comenzar.</p>
        </div>
      </div>
      <section className="module-grid" aria-label="Módulos disponibles">
        {modules.map((module) => (
          <Link className="module-card" href={module.href} key={module.href}>
            <span className="module-code">{module.code} <span aria-hidden="true">↗</span></span>
            <span className="module-category">{module.category}</span>
            <strong>{module.title}</strong>
            <span className="muted">{module.description}</span>
          </Link>
        ))}
      </section>
    </>
  );
}
