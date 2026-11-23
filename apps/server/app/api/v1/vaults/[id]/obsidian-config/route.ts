import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { loadObsidianConfigs } from "@/lib/obsidian-config";
import { requireOwnedVaultId } from "@/lib/vault";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const vaultId = await requireOwnedVaultId((await params).id, user.username);
    return NextResponse.json(await loadObsidianConfigs(vaultId));
  } catch (error) { return apiError(error); }
}
