import { NextResponse } from "next/server";
import {
  deactivateBasicCatalogRecord,
  updateBasicCatalogRecord,
} from "@/lib/catalogs";
import { getBasicCatalog } from "@/lib/catalog-definitions";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ catalogo: string; id: string }>;
};

async function getCatalogAndId(context: RouteContext) {
  const { catalogo, id } = await context.params;
  const parsedId = Number(id);
  return {
    catalog: getBasicCatalog(catalogo),
    id:
      Number.isSafeInteger(parsedId) && parsedId > 0
        ? parsedId
        : null,
  };
}

export async function PATCH(request: Request, context: RouteContext) {
  const { catalog, id } = await getCatalogAndId(context);
  if (!catalog) {
    return NextResponse.json(
      { ok: false, msg: "El catálogo solicitado no existe." },
      { status: 404 },
    );
  }
  if (id === null) {
    return NextResponse.json(
      { ok: false, msg: "El identificador no es válido." },
      { status: 400 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, msg: "El cuerpo de la solicitud debe ser JSON válido." },
      { status: 400 },
    );
  }

  const result = await updateBasicCatalogRecord(catalog, id, payload);
  return NextResponse.json(result.body, { status: result.status });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { catalog, id } = await getCatalogAndId(context);
  if (!catalog) {
    return NextResponse.json(
      { ok: false, msg: "El catálogo solicitado no existe." },
      { status: 404 },
    );
  }
  if (id === null) {
    return NextResponse.json(
      { ok: false, msg: "El identificador no es válido." },
      { status: 400 },
    );
  }

  const result = await deactivateBasicCatalogRecord(catalog, id);
  return NextResponse.json(result.body, { status: result.status });
}
