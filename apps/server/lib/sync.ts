import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { ExchangeRequest, ExchangeResponse, StoredSyncEvent, SyncEvent } from "@sync-hub/protocol";
import { getDb } from "./db.js";
import { snapshots, syncEvents, vaults } from "./schema.js";
import { LoroDoc } from "loro-crdt";
import { decodeBase64 } from "@sync-hub/protocol";
import { createHash } from "node:crypto";

const realtime = globalThis as unknown as { syncHubNotify?: (vaultId: string) => void };

export async function exchange(vaultName: string, input: ExchangeRequest): Promise<ExchangeResponse> {
  const db = getDb();
  const accepted = await db.transaction(async (tx) => {
    await tx.execute(sql`select full_name from vaults where full_name = ${vaultName} for update`);
    const [vault] = await tx.select().from(vaults).where(eq(vaults.fullName, vaultName)).limit(1);
    const days = vault?.retentionDays ?? 30;
    const ids: string[] = [];
    for (const event of input.events) {
      let payload = event.payload;
      if (payload && event.kind === "text") {
        const [same] = await tx.select({ eventId: syncEvents.eventId }).from(syncEvents).where(and(eq(syncEvents.vaultName, vaultName), eq(syncEvents.path, event.path), sql`${syncEvents.payload} = ${payload}`)).limit(1);
        if (same) { ids.push(event.eventId); continue; }
      }
      if (event.initialize && event.kind === "text" && event.operation === "upsert") {
        const [first] = await tx.select().from(syncEvents).where(and(eq(syncEvents.vaultName, vaultName), eq(syncEvents.path, event.path), eq(syncEvents.operation, "upsert"))).limit(1);
        if (first?.payload) payload = first.payload;
      }
      const result = await tx.insert(syncEvents).values({
        vaultName,
        cursor: sql`(select next_cursor from vaults where full_name = ${vaultName})`,
        eventId: event.eventId,
        deviceId: event.deviceId,
        sequence: event.sequence,
        operation: event.operation,
        path: event.path,
        oldPath: event.oldPath,
        kind: event.kind,
        payload,
        initialize: event.initialize ? 1 : 0,
        size: event.size,
        mtime: event.mtime,
      }).onConflictDoNothing({ target: [syncEvents.vaultName, syncEvents.eventId] }).returning({ cursor: syncEvents.cursor });
      if (result[0]) {
        await tx.update(vaults).set({ nextCursor: sql`${vaults.nextCursor} + 1` }).where(eq(vaults.fullName, vaultName));
        if (event.kind === "text" && payload) {
          const doc = new LoroDoc();
          const previous = await tx.select().from(syncEvents).where(and(eq(syncEvents.vaultName, vaultName), eq(syncEvents.path, event.path), eq(syncEvents.kind, "text"))).orderBy(asc(syncEvents.cursor));
          for (const row of previous) if (row.payload) doc.import(decodeBase64(row.payload));
          await tx.insert(snapshots).values({ vaultName, path: event.path, content: doc.getText("content").toString(), version: event.eventId });
        } else if (event.kind === "binary" && payload) {
          await tx.insert(snapshots).values({ vaultName, path: event.path, blobHash: payload, version: event.eventId });
        }
        ids.push(event.eventId);
        await tx.execute(sql`delete from snapshots where vault_name = ${vaultName} and created_at < now() - (${days} || ' days')::interval`);
      }
    }
    return ids;
  });
  if (accepted.length) realtime.syncHubNotify?.(vaultName);
  return pull(vaultName, input.cursor, accepted, input.events.map((event) => event.eventId).filter((id) => !accepted.includes(id)));
}

export async function pull(vaultName: string, cursor: number, accepted: string[] = [], duplicate: string[] = []): Promise<ExchangeResponse> {
  const rows = await getDb().select().from(syncEvents)
    .where(and(eq(syncEvents.vaultName, vaultName), gt(syncEvents.cursor, cursor)))
    .orderBy(asc(syncEvents.cursor)).limit(101);
  const page = rows.slice(0, 100);
  return {
    accepted,
    duplicate,
    cursor: page.at(-1)?.cursor ?? cursor,
    events: page.map(toStoredEvent),
    hasMore: rows.length > 100,
    pollAfterMs: accepted.length || page.length ? 250 : 5000,
  };
}

function toStoredEvent(event: typeof syncEvents.$inferSelect): StoredSyncEvent {
  return {
    cursor: event.cursor,
    eventId: event.eventId,
    deviceId: event.deviceId,
    sequence: event.sequence,
    operation: event.operation as SyncEvent["operation"],
    path: event.path,
    oldPath: event.oldPath ?? undefined,
    kind: event.kind as SyncEvent["kind"] | undefined,
    payload: event.payload ?? undefined,
    size: event.size ?? undefined,
    mtime: event.mtime ?? undefined,
    initialize: Boolean(event.initialize),
    createdAt: event.createdAt.toISOString(),
  };
}
