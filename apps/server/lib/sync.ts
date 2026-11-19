import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { ExchangeRequest, ExchangeResponse, StoredSyncEvent, SyncEvent } from "@sync-hub/protocol";
import { getDb } from "./db.js";
import { snapshots, syncEvents, vaultShortcuts, vaults } from "./schema.js";
import { fileHistory, loadTextDocument, loadVaultEvents } from "./vault-history.js";

const realtime = globalThis as unknown as { syncHubNotify?: (vaultId: string) => void };

export async function exchange(vaultName: string, input: ExchangeRequest): Promise<ExchangeResponse> {
  const accepted = await commitVaultEvents(vaultName, (_tx, nextCursor) => {
    if (input.cursor >= nextCursor) throw new Error("Device cursor is ahead of this server. Check the vault and server backup.");
    return input.events;
  });
  return pull(vaultName, input.cursor, accepted, input.events.map((event) => event.eventId).filter((id) => !accepted.includes(id)));
}

export type VaultTransaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

export async function commitVaultEvents(
  vaultName: string,
  prepare: (tx: VaultTransaction, nextCursor: number) => SyncEvent[] | Promise<SyncEvent[]>,
): Promise<string[]> {
  const accepted = await getDb().transaction(async (tx) => {
    const { rows: [vault] } = await tx.execute<{ retention_days: number; next_cursor: string }>(
      sql`select retention_days, next_cursor from vaults where full_name = ${vaultName} for update`,
    );
    if (!vault) throw new Error("NOT_FOUND");
    const days = vault.retention_days;
    const events = await prepare(tx, Number(vault.next_cursor));
    const ids: string[] = [];
    for (const event of events) {
      let payload = event.payload;
      if (event.initialize && event.kind === "text" && event.operation === "upsert") {
        const history = fileHistory(await loadVaultEvents(tx, vaultName), event.path);
        const first = history.find((entry) => entry.operation === "upsert" && entry.kind === "text");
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
        if (event.operation === "rename" && event.oldPath) {
          await tx.update(vaultShortcuts).set({ path: event.path })
            .where(and(eq(vaultShortcuts.vaultName, vaultName), eq(vaultShortcuts.path, event.oldPath)));
        }
        await tx.update(vaults).set({ nextCursor: sql`${vaults.nextCursor} + 1` }).where(eq(vaults.fullName, vaultName));
        if (event.kind === "text" && payload) {
          const history = fileHistory(await loadVaultEvents(tx, vaultName), event.path);
          const doc = loadTextDocument(history);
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
  return accepted;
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
