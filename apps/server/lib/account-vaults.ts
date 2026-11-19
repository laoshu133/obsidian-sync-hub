import { cache } from "react";
import { asc, eq, inArray } from "drizzle-orm";
import { getDb } from "./db";
import { requirePageUser } from "./page-user";
import { syncEvents, vaults } from "./schema";
import { listActiveFiles } from "./vault";

export const loadAccountVaults = cache(async () => {
  const user = await requirePageUser();
  return listAccountVaults(user.username);
});

async function listAccountVaults(username: string) {
  const items = await getDb().select({ id: vaults.id, name: vaults.name, createdAt: vaults.createdAt })
    .from(vaults).where(eq(vaults.ownerUsername, username)).orderBy(asc(vaults.name));
  return items.map((vault) => ({ ...vault, fullName: `${username}/${vault.name}` }));
}

export async function loadVaultSummaries() {
  return summarizeVaults(await loadAccountVaults());
}

export async function loadManagedVaultSummaries(username: string) {
  return summarizeVaults(await listAccountVaults(username));
}

async function summarizeVaults(items: Awaited<ReturnType<typeof listAccountVaults>>) {
  if (!items.length) return [];
  const events = await getDb().select({
    vaultId: syncEvents.vaultId, operation: syncEvents.operation,
    path: syncEvents.path, oldPath: syncEvents.oldPath, kind: syncEvents.kind, createdAt: syncEvents.createdAt,
  }).from(syncEvents).where(inArray(syncEvents.vaultId, items.map((vault) => vault.id)))
    .orderBy(syncEvents.vaultId, syncEvents.cursor);

  const byVault = new Map<string, typeof events>();
  for (const event of events) {
    const history = byVault.get(event.vaultId);
    if (history) history.push(event);
    else byVault.set(event.vaultId, [event]);
  }
  return items.map((vault) => {
    const history = byVault.get(vault.id) ?? [];
    return {
      ...vault,
      fileCount: listActiveFiles(history).length,
      lastSyncedAt: history.at(-1)?.createdAt ?? null,
      updatedAt: history.at(-1)?.createdAt ?? vault.createdAt,
    };
  });
}
