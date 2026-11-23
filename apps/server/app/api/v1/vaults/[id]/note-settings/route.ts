import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { requireOwnedVaultId } from "@/lib/vault";
import { loadVaultNoteSettings, parseVaultNoteSettings, saveVaultNoteSettings } from "@/lib/web/vault-note-settings";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const vaultId = await requireOwnedVaultId((await params).id, user.username);
    return NextResponse.json(await loadVaultNoteSettings(vaultId));
  } catch (error) { return apiError(error); }
}

export async function PUT(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const vaultId = await requireOwnedVaultId((await params).id, user.username);
    const settings = parseVaultNoteSettings(await request.json());
    return NextResponse.json(await saveVaultNoteSettings(vaultId, settings));
  } catch (error) { return apiError(error); }
}
