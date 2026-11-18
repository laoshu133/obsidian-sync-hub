import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { and, desc, eq, lt } from "drizzle-orm";
import { LoroDoc } from "loro-crdt";
import { decodeBase64, encodeBase64 } from "@sync-hub/protocol";
import { apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { snapshots, syncEvents } from "@/lib/schema";
import { exchange } from "@/lib/sync";
import { assertVaultAccess } from "@/lib/vault";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const items = await getDb().select({ id: snapshots.version, path: snapshots.path, version: snapshots.version, blobHash: snapshots.blobHash, createdAt: snapshots.createdAt }).from(snapshots).where(eq(snapshots.vaultName, id)).orderBy(desc(snapshots.createdAt)).limit(200);
    return NextResponse.json({ items });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await assertVaultAccess(id, user.username);
    const { snapshotId } = await request.json();
    const [snapshot] = await getDb().select().from(snapshots).where(and(eq(snapshots.version, snapshotId), eq(snapshots.vaultName, id))).limit(1);
    if (!snapshot) throw new Error("NOT_FOUND");
    const doc = new LoroDoc();
    const previous = await getDb().select().from(syncEvents).where(and(eq(syncEvents.vaultName, id), eq(syncEvents.path, snapshot.path), eq(syncEvents.kind, "text")));
    for (const event of previous) if (event.payload) doc.import(decodeBase64(event.payload));
    const version = doc.oplogVersion();
    const text = doc.getText("content");
    if (text.length) text.delete(0, text.length);
    if (snapshot.content) text.insert(0, snapshot.content);
    const result = await exchange(id, { vault: id, deviceId: "restore", cursor: 0, events: [{ eventId: randomUUID(), deviceId: "restore", sequence: Date.now(), operation: "upsert", path: snapshot.path, kind: snapshot.blobHash ? "binary" : "text", payload: snapshot.blobHash ?? encodeBase64(doc.export({ mode: "update", from: version })) }] });
    return NextResponse.json({ restored: result.accepted.length === 1 });
  } catch (error) { return apiError(error); }
}
