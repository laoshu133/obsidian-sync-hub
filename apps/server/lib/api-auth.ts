import { and, eq, gt, isNull, or } from "drizzle-orm";
import { createHash, timingSafeEqual } from "node:crypto";
import { getDb } from "./db.js";
import { apiKeys, users, vaults } from "./schema.js";
import { hasWorkspaceAccess } from "./roles.js";

async function findKey(prefix: string, vaultName: string) {
  const [row] = await getDb().select({ keyHash: apiKeys.keyHash, role: users.role })
    .from(apiKeys).innerJoin(vaults, and(eq(vaults.fullName, apiKeys.vaultName), eq(vaults.ownerUsername, apiKeys.username)))
    .innerJoin(users, eq(users.username, apiKeys.username))
    .where(and(eq(apiKeys.vaultName, vaultName), eq(apiKeys.prefix, prefix),
      or(gt(apiKeys.expiresAt, new Date()), isNull(apiKeys.expiresAt)))).limit(1);
  return row && hasWorkspaceAccess(row.role) ? row : undefined;
}

export async function hasKeyAccess(prefix: string, vaultName: string): Promise<boolean> {
  return Boolean(await findKey(prefix, vaultName));
}

export function requestKey(request: Request): string {
  const authorization = request.headers.get("authorization");
  return authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
}

export async function verifyToken(token: string, vaultName: string): Promise<boolean> {
  if (!/^osh_[\w-]{43}$/.test(token)) return false;
  const prefix = token.slice(0, 16);
  const key = await findKey(prefix, vaultName);
  if (!key) return false;
  const actual = createHash("sha256").update(token).digest();
  const expected = Buffer.from(key.keyHash, "hex");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  await getDb().update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.prefix, prefix));
  return true;
}
