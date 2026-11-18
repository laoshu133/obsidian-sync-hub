import { NextResponse } from "next/server";
import { normalizeVaultPath } from "@sync-hub/protocol";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { createWebEvent, saveWebText } from "@/lib/edit";
import { commitVaultEvents } from "@/lib/sync";
import { assertVaultAccess, listActiveFiles, listVaultFiles } from "@/lib/vault";
import { loadVaultEvents } from "@/lib/vault-history";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    return NextResponse.json(await listVaultFiles(id));
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const body = await request.json();
    const path = normalizeVaultPath(String(body.path ?? ""));
    if (!/\.md$/i.test(path)) throw new Error("New notes must use the .md extension");
    if (body.content !== undefined && typeof body.content !== "string") throw new Error("Invalid note content");
    await saveWebText(id, path, body.content ?? "", { create: true });
    return NextResponse.json({ path });
  } catch (error) { return apiError(error); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const path = normalizeVaultPath(new URL(request.url).searchParams.get("path") ?? "");
    await commitVaultEvents(id, async (tx) => listActiveFiles(await loadVaultEvents(tx, id))
      .filter((file) => file.path === path || file.path.startsWith(`${path}/`))
      .map((file) => createWebEvent("delete", file.path)));
    return NextResponse.json({ deleted: true });
  } catch (error) { return apiError(error); }
}
