import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { assertVaultAccess, searchVault } from "@/lib/vault";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    return NextResponse.json({ results: query ? await searchVault(id, query) : [] });
  } catch (error) { return apiError(error); }
}
