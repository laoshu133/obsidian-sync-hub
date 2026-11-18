import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { blobs } from "@/lib/schema";
import { exchange } from "@/lib/sync";
import { assertVaultAccess } from "@/lib/vault";
import { normalizeVaultPath } from "@sync-hub/protocol";

let attachmentSequence = 0;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length > 50 * 1024 * 1024) throw new Error("Attachment exceeds 50 MB");
    const name = new URL(request.url).searchParams.get("name") ?? "attachment";
    const path = normalizeVaultPath(`attachments/${name}`);
    const hash = createHash("sha256").update(bytes).digest("hex");
    await getDb().insert(blobs).values({ hash, content: bytes.toString("base64"), size: bytes.length }).onConflictDoNothing();
    const result = await exchange(id, { vault: id, deviceId: "web", cursor: 0, events: [{ eventId: randomUUID(), deviceId: "web", sequence: ++attachmentSequence, operation: "upsert", path, kind: "binary", payload: hash, size: bytes.length }] });
    return NextResponse.json({ path, hash, saved: result.accepted.length === 1 });
  } catch (error) {
    return apiError(error);
  }
}
