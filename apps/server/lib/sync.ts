import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { ExchangeRequest, ExchangeResponse, StoredSyncEvent, SyncEvent } from "@sync-hub/protocol";
import { getDb } from "./db.js";
import { DocumentStates } from "./document-states.js";
import { snapshots, syncEvents, vaultShortcuts, vaults } from "./schema.js";

const realtime = globalThis as unknown as { syncHubNotify?: (vaultId: string) => void };

async function checkHistory(db: Pick<VaultTransaction, "select">, vaultId: string, nextCursor: number, input: ExchangeRequest) {
  if (input.cursor >= nextCursor) throw new Error("Device cursor is ahead of this server. Check the vault and server backup.");
  if (input.expectEmpty && nextCursor !== 1) throw new Error("SYNC_HISTORY_CHANGED");
  if (input.cursorEventId) {
    const [checkpoint] = await db.select({ eventId: syncEvents.eventId }).from(syncEvents)
      .where(and(eq(syncEvents.vaultId, vaultId), eq(syncEvents.cursor, input.cursor))).limit(1);
    if (checkpoint?.eventId !== input.cursorEventId) throw new Error("SYNC_HISTORY_CHANGED");
  }
}

export async function exchange(vaultId: string, input: ExchangeRequest, realtimeConnected = input.realtimeConnected): Promise<ExchangeResponse> {
  if (!input.events.length) {
    const db = getDb();
    const [vault] = await db.select({ nextCursor: vaults.nextCursor }).from(vaults).where(eq(vaults.id, vaultId)).limit(1);
    if (!vault) throw new Error("NOT_FOUND");
    await checkHistory(db, vaultId, vault.nextCursor, input);
    return pull(vaultId, input.cursor, [], [], realtimeConnected);
  }
  const accepted = await commitVaultEvents(vaultId, async (tx, nextCursor) => {
    await checkHistory(tx, vaultId, nextCursor, input);
    return input.events;
  });
  const acceptedIds = new Set(accepted);
  const duplicate = input.events.map((event) => event.eventId).filter((id) => !acceptedIds.has(id));
  return pull(vaultId, input.cursor, accepted, duplicate, realtimeConnected);
}

export type VaultTransaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

export async function commitVaultEvents(
  vaultId: string,
  prepare: (tx: VaultTransaction, nextCursor: number) => SyncEvent[] | Promise<SyncEvent[]>,
): Promise<string[]> {
  const accepted = await getDb().transaction(async (tx) => {
    const { rows: [vault] } = await tx.execute<{ next_cursor: string }>(
      sql`select next_cursor from vaults where id = ${vaultId} for update`,
    );
    if (!vault) throw new Error("NOT_FOUND");
    let cursor = Number(vault.next_cursor);
    const events = await prepare(tx, cursor);
    const documents = new DocumentStates(tx, vaultId);
    const ids: string[] = [];
    for (const event of events) {
      let payload = event.payload;
      if (event.initialize && event.kind === "text" && event.operation === "upsert") {
        payload = await documents.initialPayload(event.path, cursor) || payload;
      }
      const result = await tx.insert(syncEvents).values({
        vaultId,
        cursor,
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
      }).onConflictDoNothing({ target: [syncEvents.vaultId, syncEvents.eventId] }).returning({ cursor: syncEvents.cursor });
      if (!result[0]) continue;
      if (event.operation === "rename" && event.oldPath) {
        await tx.update(vaultShortcuts).set({ path: event.path })
          .where(and(eq(vaultShortcuts.vaultId, vaultId), eq(vaultShortcuts.path, event.oldPath)));
      }
      const content = await documents.apply(event, cursor, payload);
      if (content !== undefined) {
        await tx.insert(snapshots).values({ vaultId, path: event.path, content, version: event.eventId });
      } else if (event.kind === "binary" && payload) {
        await tx.insert(snapshots).values({ vaultId, path: event.path, blobHash: payload, version: event.eventId });
      }
      ids.push(event.eventId);
      cursor++;
    }
    await documents.flush();
    if (ids.length) await tx.update(vaults).set({ nextCursor: cursor }).where(eq(vaults.id, vaultId));
    return ids;
  });
  if (accepted.length) realtime.syncHubNotify?.(vaultId);
  return accepted;
}

export async function pull(vaultId: string, cursor: number, accepted: string[] = [], duplicate: string[] = [], realtimeConnected?: boolean): Promise<ExchangeResponse> {
  const rows = await getDb().select().from(syncEvents)
    .where(and(eq(syncEvents.vaultId, vaultId), gt(syncEvents.cursor, cursor)))
    .orderBy(asc(syncEvents.cursor)).limit(101);
  const page = rows.slice(0, 100);
  const latest = page.at(-1);
  const [checkpoint] = !latest && cursor > 0
    ? await getDb().select({ eventId: syncEvents.eventId }).from(syncEvents)
      .where(and(eq(syncEvents.vaultId, vaultId), eq(syncEvents.cursor, cursor))).limit(1)
    : [];
  return {
    accepted,
    duplicate,
    cursor: latest?.cursor ?? cursor,
    cursorEventId: latest?.eventId ?? checkpoint?.eventId,
    events: page.map(toStoredEvent),
    hasMore: rows.length > 100,
    pollAfterMs: accepted.length || page.length ? 250 : realtimeConnected === true ? 60_000 : 15_000,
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
