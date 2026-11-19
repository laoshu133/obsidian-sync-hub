import { eq } from "drizzle-orm";
import { encodeBase64 } from "@sync-hub/protocol";
import { getDb } from "./db";
import { createWebEvent } from "./edit";
import { trashDismissals, vaults } from "./schema";
import { commitVaultEvents, type VaultTransaction } from "./sync";
import { listActiveFiles } from "./vault";
import { fileHistory, latestContent, loadTextDocument, loadVaultEvents } from "./vault-history";

type VaultEvent = Awaited<ReturnType<typeof loadVaultEvents>>[number];
type TrashReader = Pick<ReturnType<typeof getDb> | VaultTransaction, "select">;

function currentDeletions(events: VaultEvent[]) {
  const active = new Set<string>();
  const deleted = new Map<string, VaultEvent>();
  for (const event of events) {
    if (event.operation === "delete") {
      if (active.delete(event.path)) deleted.set(event.path, event);
    } else if (event.operation === "upsert" && event.kind) {
      active.add(event.path);
      deleted.delete(event.path);
    } else if (event.operation === "rename" && event.oldPath && active.delete(event.oldPath)) {
      active.add(event.path);
      deleted.delete(event.path);
    }
  }
  return [...deleted.values()].sort((left, right) => right.cursor - left.cursor);
}

async function loadTrash(db: TrashReader, name: string) {
  const [events, dismissed, [vault]] = await Promise.all([
    loadVaultEvents(db, name),
    db.select({ id: trashDismissals.eventId }).from(trashDismissals).where(eq(trashDismissals.vaultName, name)),
    db.select({ days: vaults.retentionDays }).from(vaults).where(eq(vaults.fullName, name)).limit(1),
  ]);
  const excluded = new Set(dismissed.map(({ id }) => id));
  const cutoff = Date.now() - (vault?.days ?? 30) * 86_400_000;
  const items = currentDeletions(events).filter((entry) => entry.createdAt.getTime() >= cutoff && !excluded.has(entry.eventId));
  return { events, items };
}

export async function listTrash(name: string) {
  const { items } = await loadTrash(getDb(), name);
  return items.map((entry) => ({
    id: entry.eventId, path: entry.path, name: entry.path.split("/").at(-1)!, deletedAt: entry.createdAt.getTime(),
  }));
}

export async function editTrash(name: string, operation: "restore" | "purge" | "empty", id?: string) {
  await commitVaultEvents(name, async (tx) => {
    const { events, items } = await loadTrash(tx, name);
    if (operation === "empty") {
      if (items.length) await tx.insert(trashDismissals).values(items.map(({ eventId }) => ({ vaultName: name, eventId }))).onConflictDoNothing();
      return [];
    }

    const entry = items.find((item) => item.eventId === id);
    if (!entry) throw new Error("NOT_FOUND");

    if (operation === "purge") {
      await tx.insert(trashDismissals).values({ vaultName: name, eventId: entry.eventId }).onConflictDoNothing();
      return [];
    }

    const pathConflict = listActiveFiles(events).some(({ path }) =>
      path.startsWith(`${entry.path}/`) || entry.path.startsWith(`${path}/`),
    );
    if (pathConflict) throw new Error("The original path is occupied by a file or folder");

    const beforeDelete = events.filter((event) => event.cursor < entry.cursor);
    const history = fileHistory(beforeDelete, entry.path);
    const previous = latestContent(history);
    if (!previous?.payload || (previous.kind !== "binary" && previous.kind !== "text")) throw new Error("NOT_FOUND");
    const payload = previous.kind === "binary"
      ? previous.payload
      : encodeBase64(loadTextDocument(history).export({ mode: "update" }));
    return [{ ...createWebEvent("upsert", entry.path), kind: previous.kind, payload, size: previous.size ?? undefined }];
  });
}
