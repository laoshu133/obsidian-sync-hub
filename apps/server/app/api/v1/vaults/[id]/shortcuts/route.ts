import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { assertVaultAccess } from "@/lib/vault";
import { addShortcut, listShortcuts, removeShortcut } from "@/lib/vault-shortcuts";

function kindFrom(request: Request) {
  const kind = new URL(request.url).searchParams.get("kind");
  if (kind !== "bookmark" && kind !== "link") throw new Error("Invalid shortcut type");
  return kind;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    return NextResponse.json(await listShortcuts(id, kindFrom(request)));
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const { path, code } = await request.json();
    if (typeof path !== "string" || (code !== undefined && typeof code !== "string")) throw new Error("Choose a vault file");
    await addShortcut(id, kindFrom(request), path, code);
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const key = new URL(request.url).searchParams.get("key");
    if (!key) throw new Error("Choose a shortcut to remove");
    await removeShortcut(id, kindFrom(request), key);
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
