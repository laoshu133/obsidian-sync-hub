import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { normalizeVaultPath } from "@sync-hub/protocol";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { exchange } from "@/lib/sync";
import { assertVaultAccess, listVaultFiles } from "@/lib/vault";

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
    if ((await listVaultFiles(id)).some((file) => file.path === path)) throw new Error("File already exists");
    const result = await exchange(id, {
      vault: id,
      deviceId: "web",
      cursor: 0,
      events: [{ eventId: randomUUID(), deviceId: "web", sequence: Date.now() % 2147483647, operation: "delete", path }],
    });
    if (result.accepted.length !== 1) throw new Error("Could not create note");
    return NextResponse.json({ path });
  } catch (error) { return apiError(error); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const path = normalizeVaultPath(new URL(request.url).searchParams.get("path") ?? "");
    const result = await exchange(id, {
      vault: id,
      deviceId: "web",
      cursor: 0,
      events: [{ eventId: randomUUID(), deviceId: "web", sequence: Date.now() % 2147483647, operation: "delete", path }],
    });
    if (result.accepted.length !== 1) throw new Error("Could not delete file");
    return NextResponse.json({ deleted: true });
  } catch (error) { return apiError(error); }
}
