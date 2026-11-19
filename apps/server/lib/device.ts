import { randomBytes, createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import * as argon2 from "argon2";
import { normalizeVaultName } from "@sync-hub/protocol";
import { getDb } from "./db";
import { hasWorkspaceAccess } from "./roles";
import { apiKeys, users, vaults } from "./schema";

export interface DeviceVault { name: string; fullName: string }

export async function vaultsForAccount(username: string, password: string): Promise<DeviceVault[]> {
  const [user] = await getDb().select().from(users).where(eq(users.username, username.trim().toLowerCase())).limit(1);
  if (!user || !await argon2.verify(user.passwordHash, password)) throw new Error("Invalid username or password");
  if (!hasWorkspaceAccess(user.role)) throw new Error("FORBIDDEN");
  const rows = await getDb().select().from(vaults).where(eq(vaults.ownerUsername, user.username));
  return rows.map((vault) => ({ name: vault.name, fullName: vault.fullName }));
}

export async function createDeviceKey(fullName: string, deviceName: string, password: string): Promise<{ key: string; vaultName: string }> {
  const normalized = normalizeVaultName(fullName);
  const [vault] = await getDb().select().from(vaults).where(eq(vaults.fullName, normalized)).limit(1);
  if (!vault) throw new Error("Vault not found");
  const [user] = await getDb().select().from(users).where(eq(users.username, vault.ownerUsername)).limit(1);
  if (!user || !await argon2.verify(user.passwordHash, password)) throw new Error("Invalid account or vault");
  const key = await issueVaultKey(user.username, normalized, deviceName.trim().slice(0, 80) || "Obsidian device");
  if (!key) throw new Error("FORBIDDEN");
  return { key, vaultName: normalized };
}

export function issueVaultKey(username: string, vaultName: string, name: string) {
  return getDb().transaction(async (tx) => {
    const [user] = await tx.select({ role: users.role }).from(users).where(eq(users.username, username)).for("update");
    if (!user || !hasWorkspaceAccess(user.role)) return undefined;
    const key = `osh_${randomBytes(32).toString("base64url")}`;
    await tx.insert(apiKeys).values({
      username, name, vaultName, prefix: key.slice(0, 16),
      keyHash: createHash("sha256").update(key).digest("hex"),
    });
    return key;
  });
}
