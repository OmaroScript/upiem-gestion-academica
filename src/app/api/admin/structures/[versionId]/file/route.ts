import { NextRequest, NextResponse } from "next/server";
import {
  adminApiError,
  requireAdmin,
} from "@/lib/admin-api";
import { downloadStructureOriginal } from "@/lib/supabase-structure-repository";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ versionId: string }> },
) {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const { versionId } = await context.params;
    const { body, filename } = await downloadStructureOriginal(versionId);
    if (!body) {
      return NextResponse.json({ error: "El archivo original está vacío o no se pudo leer." }, { status: 502 });
    }
    const encodedFilename = encodeURIComponent(filename);
    const type = filename.toLowerCase().endsWith(".xlsx")
      ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "text/csv";
    return new NextResponse(body, {
      headers: {
        "Content-Type": type,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodedFilename}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return adminApiError(error);
  }
}
