import { and, eq, gt } from "drizzle-orm";
import { createHash } from "node:crypto";
import { getDb } from "./db.js";
import { hasWorkspaceAccess } from "./roles.js";
import { sessions, users, vaults } from "./schema.js";

export async function currentUser(cookie: string, vaultName: string): Promise<boolean> {
  const token = cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith("sync_hub_session="))?.slice("sync_hub_session=".length);
  if (!token) return false;
  const [row] = await getDb().select({ role: users.role }).from(sessions).innerJoin(users, eq(users.username, sessions.username))
    .innerJoin(vaults, eq(vaults.ownerUsername, users.username))
    .where(and(eq(sessions.tokenHash, createHash("sha256").update(token).digest("hex")), gt(sessions.expiresAt, new Date()), eq(vaults.fullName, vaultName))).limit(1);
  return Boolean(row && hasWorkspaceAccess(row.role));
}
