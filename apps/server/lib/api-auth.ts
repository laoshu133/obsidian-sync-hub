import { and, asc, eq, gt, isNull, lt, or } from "drizzle-orm";
import { createHash, timingSafeEqual } from "node:crypto";
import { getDb } from "./db.js";
import { apiKeys, apiKeyVaults, users, vaults } from "./schema.js";
import { hasWorkspaceAccess } from "./roles.js";
import { vaultReference, vaultSelector } from "./vault-selector.js";

function activeKey(prefix: string) {
  return and(eq(apiKeys.prefix, prefix), or(gt(apiKeys.expiresAt, new Date()), isNull(apiKeys.expiresAt)));
}

function scopedVaults() {
  return getDb().select({ ...vaultReference, role: users.role, nextCursor: vaults.nextCursor }).from(apiKeyVaults)
    .innerJoin(apiKeys, eq(apiKeys.prefix, apiKeyVaults.keyPrefix))
    .innerJoin(vaults, and(eq(vaults.id, apiKeyVaults.vaultId), eq(vaults.ownerUsername, apiKeys.username)))
    .innerJoin(users, eq(users.username, apiKeys.username))
    .$dynamic();
}

export async function hasKeyAccess(prefix: string, vaultId: string): Promise<boolean> {
  const [vault] = await scopedVaults().where(and(activeKey(prefix), eq(vaults.id, vaultId))).limit(1);
  return Boolean(vault && hasWorkspaceAccess(vault.role));
}

export function requestKey(request: Request): string {
  const authorization = request.headers.get("authorization");
  return authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
}

async function authenticateKey(token: string) {
  if (!/^osh_[\w-]{43}$/.test(token)) return;
  const prefix = token.slice(0, 16);
  const [key] = await getDb().select({
    keyHash: apiKeys.keyHash, username: apiKeys.username, role: users.role, lastUsedAt: apiKeys.lastUsedAt,
  })
    .from(apiKeys).innerJoin(users, eq(users.username, apiKeys.username)).where(activeKey(prefix)).limit(1);
  if (!key || !hasWorkspaceAccess(key.role)) return;
  const actual = createHash("sha256").update(token).digest();
  const expected = Buffer.from(key.keyHash, "hex");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return;
  return { prefix, username: key.username, lastUsedAt: key.lastUsedAt };
}

async function markUsed({ prefix, lastUsedAt }: { prefix: string; lastUsedAt: Date | null }) {
  const now = new Date();
  const cutoff = new Date(now.getTime() - 5 * 60_000);
  if (lastUsedAt && lastUsedAt >= cutoff) return;
  await getDb().update(apiKeys).set({ lastUsedAt: now })
    .where(and(activeKey(prefix), or(isNull(apiKeys.lastUsedAt), lt(apiKeys.lastUsedAt, cutoff))));
}

export async function listKeyVaults(token: string) {
  const key = await authenticateKey(token);
  if (!key) throw new Error("UNAUTHORIZED");
  const rows = await scopedVaults().where(activeKey(key.prefix)).orderBy(asc(vaults.name));
  await markUsed(key);
  return rows.filter((vault) => hasWorkspaceAccess(vault.role)).map(({ id, name, username, nextCursor }) => ({ id, name, owner: username, cursor: nextCursor - 1 }));
}

export async function resolveKeyVault(token: string, selector: string) {
  const key = await authenticateKey(token);
  if (!key) return;
  const match = vaultSelector(selector, key.username);
  if (!match) return;
  const [vault] = await scopedVaults().where(and(activeKey(key.prefix), match)).limit(1);
  if (!vault || !hasWorkspaceAccess(vault.role)) return;
  await markUsed(key);
  return { id: vault.id, username: vault.username, name: vault.name };
}
