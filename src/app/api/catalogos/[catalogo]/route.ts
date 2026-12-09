import { NextResponse } from "next/server";
import {
  createBasicCatalogRecord,
  listBasicCatalog,
} from "@/lib/catalogs";
import { getBasicCatalog } from "@/lib/catalog-definitions";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ catalogo: string }>;
};

async function getCatalog(context: RouteContext) {
  const { catalogo } = await context.params;
  return getBasicCatalog(catalogo);
}

export async function GET(_request: Request, context: RouteContext) {
  const catalog = await getCatalog(context);
  if (!catalog) {
    return NextResponse.json(
      { ok: false, msg: "El catálogo solicitado no existe." },
      { status: 404 },
    );
  }
  return NextResponse.json({ data: await listBasicCatalog(catalog) });
}

export async function POST(request: Request, context: RouteContext) {
  const catalog = await getCatalog(context);
  if (!catalog) {
    return NextResponse.json(
      { ok: false, msg: "El catálogo solicitado no existe." },
      { status: 404 },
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

  const result = await createBasicCatalogRecord(catalog, payload);
  return NextResponse.json(result.body, { status: result.status });
}
