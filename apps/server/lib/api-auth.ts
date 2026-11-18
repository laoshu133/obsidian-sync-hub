import { and, eq, gt, isNull, or } from "drizzle-orm";
import { createHash, timingSafeEqual } from "node:crypto";
import { getDb } from "./db.js";
import { apiKeys, vaults } from "./schema.js";

export async function verifyToken(token: string, vaultName: string): Promise<boolean> {
  if (!token.startsWith("osh_")) return false;
  const digest = createHash("sha256").update(token).digest("hex");
  const [key] = await getDb().select().from(apiKeys).where(and(eq(apiKeys.prefix, token.slice(0, 16)), or(gt(apiKeys.expiresAt, new Date()), isNull(apiKeys.expiresAt)))).limit(1);
  if (!key || key.vaultName !== vaultName) return false;
  const actual = Buffer.from(digest);
  const expected = Buffer.from(key.keyHash);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  void getDb().update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.prefix, key.prefix));
  const [vault] = await getDb().select().from(vaults).where(and(eq(vaults.fullName, vaultName), eq(vaults.ownerUsername, key.username))).limit(1);
  return Boolean(vault);
}
