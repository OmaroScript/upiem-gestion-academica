import Link from "next/link";
import { basicCatalogs } from "@/lib/catalog-definitions";

export default function CatalogosPage() {
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Catálogos</h1>
          <p className="muted">Módulos que se están migrando a Next.js.</p>
        </div>
      </div>
      <section className="module-grid" aria-label="Catálogos">
        <Link className="module-card" href="/catalogos/profesores">
          <strong>Profesores y catálogo compartido</strong>
          <span className="muted">Consulta profesores, presidencias de academia, jefaturas y materias por departamento.</span>
        </Link>
        <Link className="module-card" href="/herramientas/simulador-horarios">
          <strong>Simulador local</strong>
          <span className="muted">Administra datos de demostración, preferencias y propuestas de horario.</span>
        </Link>
        <Link className="module-card" href="/parametros/oferta">
          <strong>Parámetros de oferta</strong>
          <span className="muted">Consulta las reglas vigentes de generación de oferta.</span>
        </Link>
        <Link className="module-card" href="/catalogos/zonas-pagadoras">
          <strong>Zonas pagadoras</strong>
          <span className="muted">Administra zonas y sus códigos de unidad.</span>
        </Link>
        <Link className="module-card" href="/catalogos/plazas-docentes">
          <strong>Plazas docentes</strong>
          <span className="muted">Define categorías y rangos de horas de plaza.</span>
        </Link>
        <Link className="module-card" href="/catalogos/materias">
          <strong>Materias de licenciatura</strong>
          <span className="muted">Administra las materias y sus catálogos asociados.</span>
        </Link>
        <Link className="module-card" href="/catalogos/grupos">
          <strong>Grupos</strong>
          <span className="muted">Administra grupos por carrera, modalidad y turno.</span>
        </Link>
        <Link className="module-card" href="/catalogos/planes">
          <strong>Planes de estudio</strong>
          <span className="muted">Asocia planes y vigencias con carreras.</span>
        </Link>
        <Link className="module-card" href="/catalogos/turnos">
          <strong>Turnos</strong>
          <span className="muted">Administra los turnos escolares.</span>
        </Link>
        <Link className="module-card" href="/catalogos/turno-rango">
          <strong>Rango de turno</strong>
          <span className="muted">Define horarios disponibles para cada turno.</span>
        </Link>
        <Link className="module-card" href="/catalogos/ciclos">
          <strong>Ciclos</strong>
          <span className="muted">
            Administra periodos, vigencia y estatus de los ciclos académicos.
          </span>
        </Link>
        <Link className="module-card" href="/catalogos/niveles-academicos">
          <strong>Nivel académico</strong>
          <span className="muted">
            Administra los niveles usados por las carreras.
          </span>
        </Link>
        <Link className="module-card" href="/catalogos/carreras">
          <strong>Carreras</strong>
          <span className="muted">
            Gestiona carreras y asócialas con su nivel académico.
          </span>
        </Link>
        {basicCatalogs.map((catalog) => (
          <Link
            className="module-card"
            href={`/catalogos/${catalog.slug}`}
            key={catalog.slug}
          >
            <strong>{catalog.label}</strong>
            <span className="muted">Consulta y administra este catálogo.</span>
          </Link>
        ))}
        <Link className="module-card" href="/catalogos/tipos-aula">
          <strong>Tipos de aula</strong>
          <span className="muted">
            Administra los tipos de espacio disponibles para las aulas.
          </span>
        </Link>
        <Link className="module-card" href="/catalogos/aulas">
          <strong>Aulas</strong>
          <span className="muted">
            Gestión de aulas con búsqueda, edición y baja lógica.
          </span>
        </Link>
      </section>
    </>
  );
}
