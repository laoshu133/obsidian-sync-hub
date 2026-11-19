import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { requireOwnedVaultId, listVaultTags } from "@/lib/vault";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const id = await requireOwnedVaultId((await params).id, user.username);
    return NextResponse.json(await listVaultTags(id));
  } catch (error) { return apiError(error); }
}
