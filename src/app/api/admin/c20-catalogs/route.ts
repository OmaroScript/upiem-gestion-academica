import { NextRequest, NextResponse } from "next/server.js";
import { adminApiError, requireAdmin, requireSameOrigin } from "../../../../lib/admin-api.ts";
import {
  C20CatalogValidationError,
  createC20CatalogDraft,
  listC20CatalogVersions,
} from "../../../../lib/supabase-c20-catalog-repository.ts";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  try {
    return NextResponse.json({ versions: await listC20CatalogVersions() }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return adminApiError(error);
  }
}

export async function POST(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  if (!request.headers.get("content-type")?.toLocaleLowerCase("en-US").startsWith("multipart/form-data")) {
    return NextResponse.json({ error: "La solicitud debe ser multipart/form-data." }, { status: 415 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 11 * 1024 * 1024) {
    return NextResponse.json({ error: "La solicitud excede el límite de 11 MB." }, { status: 413 });
  }

  try {
    const form = await request.formData();
    const cycleName = form.get("cycle_name");
    const label = form.get("label");
    const file = form.get("file");
    if (
      typeof cycleName !== "string" ||
      typeof label !== "string" ||
      !(file instanceof File)
    ) {
      return NextResponse.json({ error: "Indica ciclo, etiqueta y archivo XLSX." }, { status: 400 });
    }
    const version = await createC20CatalogDraft({ cycleName, label, file });
    return NextResponse.json({ version }, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof C20CatalogValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return adminApiError(error);
  }
}
