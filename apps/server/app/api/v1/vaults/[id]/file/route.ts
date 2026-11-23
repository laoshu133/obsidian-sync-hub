import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { requireOwnedVaultId, readVaultFile } from "@/lib/vault";
import { normalizeVaultPath } from "@sync-hub/protocol";
import { saveWebText, WebEditConflict } from "@/lib/edit";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const user = await requireUser();
    const vaultId = await requireOwnedVaultId((await context.params).id, user.username);
    const path = new URL(request.url).searchParams.get("path") ?? "";
    const file = await readVaultFile(vaultId, path);
    const knownVersion = new URL(request.url).searchParams.get("version");
    if (knownVersion && knownVersion === file.version) return new NextResponse(null, { status: 304 });
    return NextResponse.json(file);
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireUser();
    const vaultId = await requireOwnedVaultId((await context.params).id, user.username);
    const { path, content, baseVersion } = await request.json();
    if (typeof path !== "string" || typeof content !== "string") throw new Error("Path and content are required");
    if (baseVersion !== undefined && typeof baseVersion !== "string") throw new Error("Invalid base version");
    const normalized = normalizeVaultPath(path);
    if (!/\.md$/i.test(normalized)) throw new Error("Editable notes must use the .md extension");
    return NextResponse.json(await saveWebText(vaultId, normalized, content, { baseVersion }));
  } catch (error) {
    if (error instanceof WebEditConflict) {
      return NextResponse.json({ content: error.content, version: error.version }, { status: 409 });
    }
    return apiError(error);
  }
}
