import { NextRequest, NextResponse } from "next/server";
import { adminApiError, requireAdmin, requireSameOrigin } from "@/lib/admin-api";
import { generateC20Archive, type C20CatalogData } from "@/lib/c20-generator";
import { getC20CatalogVersionById, listC20CatalogVersions } from "@/lib/supabase-c20-catalog-repository";
import { getStructureVersionForC20, listStructureVersions } from "@/lib/supabase-structure-repository";

export const runtime = "nodejs";
export const maxDuration = 300;

function isCatalog(value: unknown): value is C20CatalogData {
  if (typeof value !== "object" || value === null) return false;
  const records = value as Record<string, unknown>;
  return Array.isArray(records.teachers) &&
    Array.isArray(records.academy_presidents) &&
    Array.isArray(records.department_heads) &&
    Array.isArray(records.subjects_by_department);
}

export async function GET(request: NextRequest) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  try {
    const [structures, catalogs] = await Promise.all([
      listStructureVersions(),
      listC20CatalogVersions(),
    ]);
    const activeStructures = structures.filter(({ status }) => status === "active");
    const activeCatalogs = catalogs.filter(({ status }) => status === "active");
    const options = activeStructures.flatMap((structure) => {
      const catalog = activeCatalogs.find((candidate) => candidate.cycle_id === structure.cycle_id);
      if (!catalog) return [];
      return [{
        structure_id: structure.id,
        structure_label: structure.label,
        catalog_id: catalog.id,
        catalog_label: catalog.label,
        cycle_id: structure.cycle_id,
        cycle_name: structure.structure_cycles.name,
      }];
    });
    return NextResponse.json({ options }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return adminApiError(error);
  }
}

export async function POST(request: NextRequest) {
  const originDenied = requireSameOrigin(request);
  if (originDenied) return originDenied;
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  try {
    if (!request.headers.get("content-type")?.toLocaleLowerCase("en-US").startsWith("application/json")) {
      return NextResponse.json({ error: "La solicitud debe ser JSON." }, { status: 415 });
    }
    if (Number(request.headers.get("content-length") ?? 0) > 4_096) {
      return NextResponse.json({ error: "La solicitud excede el límite permitido." }, { status: 413 });
    }
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null) {
      return NextResponse.json({ error: "Indica la estructura y el catálogo vigentes." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    if (typeof input.structure_id !== "string" || typeof input.catalog_id !== "string") {
      return NextResponse.json({ error: "Indica la estructura y el catálogo vigentes." }, { status: 400 });
    }

    const [structure, catalog] = await Promise.all([
      getStructureVersionForC20(input.structure_id),
      getC20CatalogVersionById(input.catalog_id),
    ]);
    if (!structure || !catalog) {
      return NextResponse.json({ error: "No se encontró la versión seleccionada." }, { status: 404 });
    }
    if (structure.status !== "active" || catalog.status !== "active" || structure.cycle_id !== catalog.cycle_id) {
      return NextResponse.json({
        error: "La estructura y el catálogo deben estar vigentes para el mismo ciclo.",
      }, { status: 409 });
    }
    if (!isCatalog(catalog.records)) {
      throw new Error("La versión vigente del catálogo C20 tiene un formato de registros inválido.");
    }

    const result = await generateC20Archive(
      { source_headers: structure.source_headers, records: structure.records },
      catalog.records,
      structure.structure_cycles.name,
    );
    if (result.summary.files === 0) {
      return NextResponse.json({ error: "No se generaron archivos C20 para las versiones seleccionadas." }, { status: 422 });
    }
    const filename = `C20_${structure.structure_cycles.name.replace(/[^A-Za-z0-9_-]/g, "_")}.zip`;
    return new NextResponse(new Uint8Array(result.archive), {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-C20-Generated": String(result.summary.files),
        "X-C20-Truncated": String(result.summary.truncated_classes),
        "X-C20-Warnings": [
          result.summary.missing_teacher_record,
          result.summary.missing_degree,
          result.summary.missing_hire_date,
          result.summary.missing_category,
          result.summary.missing_academy_president,
          result.summary.missing_department_head,
          result.summary.missing_subject_department,
        ].join(","),
      },
    });
  } catch (error) {
    return adminApiError(error);
  }
}
