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

function listAccountVaults(username: string) {
  return getDb().select({ name: vaults.name, fullName: vaults.fullName, createdAt: vaults.createdAt })
    .from(vaults).where(eq(vaults.ownerUsername, username)).orderBy(asc(vaults.name));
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
    vaultName: syncEvents.vaultName, operation: syncEvents.operation,
    path: syncEvents.path, oldPath: syncEvents.oldPath, kind: syncEvents.kind, createdAt: syncEvents.createdAt,
  }).from(syncEvents).where(inArray(syncEvents.vaultName, items.map((vault) => vault.fullName)))
    .orderBy(syncEvents.vaultName, syncEvents.cursor);

  const byVault = new Map<string, typeof events>();
  for (const event of events) {
    const history = byVault.get(event.vaultName);
    if (history) history.push(event);
    else byVault.set(event.vaultName, [event]);
  }
  return items.map((vault) => {
    const history = byVault.get(vault.fullName) ?? [];
    return {
      ...vault,
      fileCount: listActiveFiles(history).length,
      lastSyncedAt: history.at(-1)?.createdAt ?? null,
      updatedAt: history.at(-1)?.createdAt ?? vault.createdAt,
    };
  });
}
