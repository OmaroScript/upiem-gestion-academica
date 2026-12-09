import { NextRequest, NextResponse } from "next/server";
import { adminApiError, requireAdmin } from "@/lib/admin-api";
import { getActiveC20Catalog, listC20CatalogVersions } from "@/lib/supabase-c20-catalog-repository";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const cycle = request.nextUrl.searchParams.get("cycle");
    if (cycle !== null && (!cycle.trim() || cycle.length > 80)) {
      return NextResponse.json({ error: "Indica un ciclo válido." }, { status: 400 });
    }
    const versions = await listC20CatalogVersions();
    const cycles = versions.filter(({ status }) => status === "active").map(({ structure_cycles }) => structure_cycles.name);
    const catalog = cycle ? await getActiveC20Catalog(cycle) : null;
    if (cycle && !catalog) {
      return NextResponse.json({ error: "No hay un catálogo vigente para este ciclo." }, { status: 404 });
    }
    if (catalog && !catalog.records) throw new Error("El catálogo vigente no contiene registros.");
    return NextResponse.json({
      cycles,
      catalog: catalog ? { label: catalog.label, records: catalog.records } : null,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return adminApiError(error);
  }
}
