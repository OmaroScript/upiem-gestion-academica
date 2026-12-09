import { NextRequest, NextResponse } from "next/server";
import {
  adminApiError,
  requireAdmin,
  requireSameOrigin,
} from "@/lib/admin-api";
import {
  createStructureDraft,
  listStructureVersions,
} from "@/lib/supabase-structure-repository";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const versions = await listStructureVersions();
    return NextResponse.json({ versions }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return adminApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const originDenied = requireSameOrigin(request);
    if (originDenied) return originDenied;
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (contentLength > 21 * 1024 * 1024) {
      return NextResponse.json({ error: "La carga excede el límite permitido de 21 MB." }, { status: 413 });
    }
    const form = await request.formData();
    const cycleName = form.get("cycle_name");
    const label = form.get("label");
    const sourceFilename = form.get("source_filename");
    const csv = form.get("csv");
    const file = form.get("file");
    if (
      typeof cycleName !== "string" ||
      typeof label !== "string" ||
      typeof sourceFilename !== "string" ||
      typeof csv !== "string" ||
      typeof File === "undefined" ||
      !(file instanceof File)
    ) {
      return NextResponse.json({ error: "Faltan datos del ciclo, versión o archivo." }, { status: 400 });
    }
    const version = await createStructureDraft({
      cycleName,
      label,
      sourceFilename,
      csv,
      file,
    });
    return NextResponse.json({ version }, { status: 201 });
  } catch (error) {
    return adminApiError(error);
  }
}
