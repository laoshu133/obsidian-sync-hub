import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { LoroDoc } from "loro-crdt";
import { encodeBase64, normalizeVaultPath } from "@sync-hub/protocol";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { exchange } from "@/lib/sync";
import { assertVaultAccess, readVaultAttachment, readVaultFile } from "@/lib/vault";

let sequence = 0;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const { operation, path: rawPath, target: rawTarget } = await request.json();
    const path = normalizeVaultPath(String(rawPath ?? ""));
    if (operation === "copy") {
      const target = normalizeVaultPath(String(rawTarget ?? ""));
      const existing = await readVaultFile(id, path).catch(() => null);
      const doc = new LoroDoc();
      if (existing) doc.getText("content").insert(0, existing.content);
      const event = { eventId: randomUUID(), deviceId: "web", sequence: ++sequence, operation: "upsert" as const, path: target, kind: existing ? "text" as const : "binary" as const, payload: existing ? encodeBase64(doc.export({ mode: "update" })) : (await readVaultAttachment(id, path)).hash };
      await exchange(id, { vault: id, deviceId: "web", cursor: 0, events: [event] });
    } else if (operation === "rename") {
      const target = normalizeVaultPath(String(rawTarget ?? ""));
      await exchange(id, { vault: id, deviceId: "web", cursor: 0, events: [{ eventId: randomUUID(), deviceId: "web", sequence: ++sequence, operation: "rename", path: target, oldPath: path }] });
    } else throw new Error("Unsupported file operation");
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
