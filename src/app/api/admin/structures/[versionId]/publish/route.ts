import { NextRequest, NextResponse } from "next/server";
import {
  adminApiError,
  requireAdmin,
  requireSameOrigin,
} from "@/lib/admin-api";
import { publishStructureVersion } from "@/lib/supabase-structure-repository";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ versionId: string }> },
) {
  try {
    const originDenied = requireSameOrigin(request);
    if (originDenied) return originDenied;
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const { versionId } = await context.params;
    await publishStructureVersion(versionId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return adminApiError(error);
  }
}
