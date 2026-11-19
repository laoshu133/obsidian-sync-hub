import * as argon2 from "argon2";
import { and, eq } from "drizzle-orm";
import { normalizeVaultName } from "@sync-hub/protocol";
import { getDb } from "./db";
import { issueVaultKey } from "./device-keys";
import { hasWorkspaceAccess } from "./roles";
import { users, vaults } from "./schema";

export async function vaultsForAccount(username: string, password: string) {
  const [user] = await getDb().select().from(users).where(eq(users.username, username.trim().toLowerCase())).limit(1);
  if (!user || !await argon2.verify(user.passwordHash, password)) throw new Error("Invalid username or password");
  if (!hasWorkspaceAccess(user.role)) throw new Error("FORBIDDEN");
  const rows = await getDb().select({ name: vaults.name }).from(vaults).where(eq(vaults.ownerUsername, user.username));
  return rows.map((vault) => ({ name: vault.name, fullName: `${user.username}/${vault.name}` }));
}

export async function createDeviceKey(fullName: string, deviceName: string, password: string) {
  const normalized = normalizeVaultName(fullName);
  const [username, name] = normalized.split("/");
  const [vault] = await getDb().select({ id: vaults.id }).from(vaults)
    .where(and(eq(vaults.ownerUsername, username), eq(vaults.name, name))).limit(1);
  if (!vault) throw new Error("Vault not found");
  const [user] = await getDb().select().from(users).where(eq(users.username, username)).limit(1);
  if (!user || !await argon2.verify(user.passwordHash, password)) throw new Error("Invalid account or vault");
  const key = await issueVaultKey(username, [vault.id], deviceName.trim().slice(0, 80) || "Obsidian device");
  return { key, vaultName: normalized };
}
