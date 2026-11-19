import { and, eq, gt } from "drizzle-orm";
import { createHash } from "node:crypto";
import { getDb } from "./db.js";
import { hasWorkspaceAccess } from "./roles.js";
import { sessions, users, vaults } from "./schema.js";
import { vaultReference, vaultSelector } from "./vault-selector.js";

export async function resolveSessionVault(cookie: string, selector: string) {
  const token = cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith("sync_hub_session="))?.slice("sync_hub_session=".length);
  if (!token) return;
  const db = getDb();
  const [user] = await db.select({ username: users.username, role: users.role })
    .from(sessions).innerJoin(users, eq(users.username, sessions.username))
    .where(and(eq(sessions.tokenHash, createHash("sha256").update(token).digest("hex")), gt(sessions.expiresAt, new Date()))).limit(1);
  if (!user || !hasWorkspaceAccess(user.role)) return;
  const match = vaultSelector(selector, user.username);
  if (!match) return;
  const [vault] = await db.select(vaultReference).from(vaults).where(and(eq(vaults.ownerUsername, user.username), match)).limit(1);
  return vault;
}
