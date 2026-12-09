import { NextRequest, NextResponse } from "next/server.js";
import { adminApiError, requireAdmin, requireSameOrigin } from "../../../../../../lib/admin-api.ts";
import { publishC20CatalogVersion } from "../../../../../../lib/supabase-c20-catalog-repository.ts";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ versionId: string }> },
) {
  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  try {
    const { versionId } = await context.params;
    await publishC20CatalogVersion(versionId);
    return NextResponse.json({ ok: true }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("identificador")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return adminApiError(error);
  }
}
