import { randomBytes, createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import * as argon2 from "argon2";
import { normalizeVaultName } from "@sync-hub/protocol";
import { getDb } from "./db";
import { apiKeys, users, vaults } from "./schema";

export interface DeviceVault { name: string; fullName: string }

export async function vaultsForAccount(username: string, password: string): Promise<DeviceVault[]> {
  const [user] = await getDb().select().from(users).where(eq(users.username, username.trim().toLowerCase())).limit(1);
  if (!user || !await argon2.verify(user.passwordHash, password)) throw new Error("Invalid username or password");
  const rows = await getDb().select().from(vaults).where(eq(vaults.ownerUsername, user.username));
  return rows.map((vault) => ({ name: vault.name, fullName: vault.fullName }));
}

export async function createDeviceKey(fullName: string, deviceName: string, password: string): Promise<{ key: string; vaultName: string }> {
  const normalized = normalizeVaultName(fullName);
  const [vault] = await getDb().select().from(vaults).where(eq(vaults.fullName, normalized)).limit(1);
  if (!vault) throw new Error("Vault not found");
  const [user] = await getDb().select().from(users).where(eq(users.username, vault.ownerUsername)).limit(1);
  if (!user || !await argon2.verify(user.passwordHash, password)) throw new Error("Invalid account or vault");
  const key = `osh_${randomBytes(32).toString("base64url")}`;
  await getDb().insert(apiKeys).values({ username: user.username, name: deviceName.trim().slice(0, 80) || "Obsidian device", prefix: key.slice(0, 16), keyHash: createHash("sha256").update(key).digest("hex"), vaultName: normalized });
  return { key, vaultName: normalized };
}
