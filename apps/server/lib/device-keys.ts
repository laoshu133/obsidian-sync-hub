import { createHash, randomBytes } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "./db";
import { apiKeys, apiKeyVaults, users, vaults } from "./schema";
import { hasWorkspaceAccess } from "./roles";
import { isVaultId } from "./vault-selector";

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

async function validateScope(tx: Transaction, username: string, selection: string[]) {
  const ids = [...new Set(selection.map((id) => id.toLowerCase()))];
  if (!ids.length || ids.some((id) => !isVaultId(id))) throw new Error("Select at least one vault you own");
  const [user] = await tx.select({ role: users.role }).from(users).where(eq(users.username, username)).for("update");
  if (!user || !hasWorkspaceAccess(user.role)) throw new Error("FORBIDDEN");
  const owned = await tx.select({ id: vaults.id }).from(vaults)
    .where(and(eq(vaults.ownerUsername, username), inArray(vaults.id, ids))).for("key share");
  if (owned.length !== ids.length) throw new Error("Select only vaults you own");
  return ids;
}

export function issueVaultKey(username: string, selection: string[], name: string) {
  return getDb().transaction(async (tx) => {
    const vaultIds = await validateScope(tx, username, selection);
    const key = `osh_${randomBytes(32).toString("base64url")}`;
    const prefix = key.slice(0, 16);
    await tx.insert(apiKeys).values({ username, name, prefix, keyHash: createHash("sha256").update(key).digest("hex") });
    await tx.insert(apiKeyVaults).values(vaultIds.map((vaultId) => ({ keyPrefix: prefix, vaultId })));
    return key;
  });
}

export async function updateVaultKey(username: string, prefix: string, selection: string[]) {
  const removed = await getDb().transaction(async (tx) => {
    const vaultIds = await validateScope(tx, username, selection);
    const [key] = await tx.select({ prefix: apiKeys.prefix }).from(apiKeys)
      .where(and(eq(apiKeys.prefix, prefix), eq(apiKeys.username, username))).for("update");
    if (!key) throw new Error("Device key not found");
    const existing = await tx.select({ id: apiKeyVaults.vaultId }).from(apiKeyVaults).where(eq(apiKeyVaults.keyPrefix, prefix));
    const removedIds = existing.map(({ id }) => id).filter((id) => !vaultIds.includes(id));
    const added = vaultIds.filter((id) => !existing.some((vault) => vault.id === id));
    if (removedIds.length) await tx.delete(apiKeyVaults)
      .where(and(eq(apiKeyVaults.keyPrefix, prefix), inArray(apiKeyVaults.vaultId, removedIds)));
    if (added.length) await tx.insert(apiKeyVaults).values(added.map((vaultId) => ({ keyPrefix: prefix, vaultId })));
    return removedIds;
  });
  disconnectKey(prefix, removed);
}

export function disconnectKey(prefix: string, vaultIds?: string[]) {
  const realtime = globalThis as typeof globalThis & { syncHubDisconnectKey?: (prefix: string, vaultIds?: string[]) => void };
  realtime.syncHubDisconnectKey?.(prefix, vaultIds);
}
