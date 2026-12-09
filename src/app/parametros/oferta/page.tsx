import { getPrismaClient } from "@/lib/prisma";
import { formatOfertaParameterValue } from "@/lib/oferta-parameters";

export const dynamic = "force-dynamic";

export default async function OfertaParametersPage() {
  const prisma = getPrismaClient();
  const ciclo = await prisma.catCiclo.findFirst({
    where: { vigente: true, estatus: true },
    orderBy: { id_ciclo: "desc" },
  });
  const configuracion = ciclo
    ? await prisma.paramConfiguracionOferta.findFirst({
        where: {
          id_ciclo: ciclo.id_ciclo,
          vigente: true,
          activo: true,
        },
        orderBy: { id_param_configuracion: "desc" },
        include: {
          detalles: {
            orderBy: [
              { orden_visual: "asc" },
              { categoria: "asc" },
              { nombre_regla: "asc" },
            ],
          },
        },
      })
    : null;

  const details = configuracion?.detalles ?? [];
  const categories = Map.groupBy(details, (detail) => detail.categoria);

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Parámetros de oferta</h1>
          <p className="muted">
            Consulta de solo lectura de las reglas asociadas al ciclo vigente.
          </p>
        </div>
      </div>

      {!ciclo ? (
        <section className="card">
          <div className="card-body">
            <p>No hay un ciclo activo marcado como vigente.</p>
          </div>
        </section>
      ) : !configuracion ? (
        <section className="card">
          <div className="card-body">
            <h2>{ciclo.nombre}</h2>
            <p>No hay una configuración activa y vigente para este ciclo.</p>
          </div>
        </section>
      ) : (
        <>
          <section className="card">
            <div className="card-body">
              <p className="muted">Ciclo vigente</p>
              <h2>{ciclo.nombre} · {configuracion.nombre}</h2>
              {configuracion.descripcion && <p>{configuracion.descripcion}</p>}
              <p className="muted">
                {configuracion.detalles.length} parámetros · configuración de solo lectura
              </p>
            </div>
          </section>

          {details.length === 0 && (
            <section className="card" style={{ marginTop: "1rem" }}>
              <div className="card-body">
                <p>La configuración vigente no contiene parámetros.</p>
              </div>
            </section>
          )}

          {[...categories.entries()].map(([category, details]) => (
            <section className="card" key={category} style={{ marginTop: "1rem" }}>
              <div className="card-body">
                <h2>{category || "Sin categoría"}</h2>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Regla</th>
                        <th>Clave</th>
                        <th>Tipo</th>
                        <th>Valor</th>
                        <th>Estatus</th>
                        <th>Propiedades</th>
                        <th>Ayuda</th>
                      </tr>
                    </thead>
                    <tbody>
                      {details.map((detail) => (
                        <tr key={detail.id_param_detalle.toString()}>
                          <td>
                            <strong>{detail.nombre_regla}</strong>
                            {detail.descripcion_regla && (
                              <div className="muted">{detail.descripcion_regla}</div>
                            )}
                          </td>
                          <td><code>{detail.clave_regla}</code></td>
                          <td>{detail.tipo_valor}</td>
                          <td>{formatOfertaParameterValue({
                            tipo_valor: detail.tipo_valor,
                            valor_texto: detail.valor_texto,
                            valor_numero: detail.valor_numero?.toString() ?? null,
                            valor_booleano: detail.valor_booleano,
                            valor_json: detail.valor_json,
                          })}</td>
                          <td>
                            <span className={`badge ${detail.activo ? "badge-success" : ""}`}>
                              {detail.activo ? "ACTIVO" : "INACTIVO"}
                            </span>
                          </td>
                          <td>
                            {[
                              detail.obligatorio && "Obligatorio",
                              detail.editable && "Editable",
                              detail.visible_drag && "Visible en propuestas",
                            ].filter(Boolean).join(" · ") || "—"}
                          </td>
                          <td>{detail.ayuda_usuario ?? ""}</td>
                        </tr>
                      ))}
                      {details.length === 0 && (
                        <tr>
                          <td className="empty-state" colSpan={7}>
                            No hay parámetros en esta categoría.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          ))}
        </>
      )}
    </>
  );
}
