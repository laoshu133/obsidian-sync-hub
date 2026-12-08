import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { LoroDoc } from "loro-crdt";
import { decodeBase64 } from "@sync-hub/protocol";
import type { getDb } from "./db.js";
import { syncEvents } from "./schema.js";

type VaultEvent = typeof syncEvents.$inferSelect;
type EventReader = Pick<ReturnType<typeof getDb>, "select">;

export function loadVaultEvents(db: EventReader, vaultId: string) {
  return db.select().from(syncEvents).where(eq(syncEvents.vaultId, vaultId)).orderBy(syncEvents.cursor);
}

// Follow each source path only as far back as its incoming rename.
export async function loadFileHistoryBefore(db: EventReader, vaultId: string, path: string, cursor: number): Promise<VaultEvent[]> {
  const history: VaultEvent[] = [];
  lineage: for (;;) {
    const events = await db.select().from(syncEvents).where(and(
      eq(syncEvents.vaultId, vaultId), lt(syncEvents.cursor, cursor),
      or(eq(syncEvents.path, path), and(eq(syncEvents.oldPath, path), sql`${syncEvents.operation} = 'rename'`)),
    )).orderBy(desc(syncEvents.cursor));
    for (const event of events) {
      if (event.operation === "rename" && event.oldPath === path) return history.reverse();
      history.push(event);
      if (event.operation === "rename" && event.oldPath) {
        path = event.oldPath;
        cursor = event.cursor;
        continue lineage;
      }
    }
    return history.reverse();
  }
}

export function fileHistory(events: readonly VaultEvent[], path: string): VaultEvent[] {
  const history: VaultEvent[] = [];
  let currentPath = path;
  for (let index = events.length - 1; index >= 0; index--) {
    const event = events[index];
    if (event.operation === "rename" && event.oldPath === currentPath) break;
    if (event.path !== currentPath) continue;
    history.push(event);
    if (event.operation === "rename" && event.oldPath) currentPath = event.oldPath;
  }
  return history.reverse();
}

export function latestContent(history: readonly VaultEvent[]) {
  for (let index = history.length - 1; index >= 0; index--) {
    const event = history[index];
    if (event.operation === "delete") return undefined;
    if (event.operation === "upsert") return event;
  }
}

export function loadTextDocument(history: readonly VaultEvent[]): LoroDoc {
  const doc = new LoroDoc();
  for (const event of history) {
    if (event.kind === "text" && event.payload) doc.import(decodeBase64(event.payload));
  }
  return doc;
}
