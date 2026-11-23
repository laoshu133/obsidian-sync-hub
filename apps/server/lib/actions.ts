"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import * as argon2 from "argon2";
import { normalizeName } from "@sync-hub/protocol";
import { createSession, destroySession, requireUser } from "./auth";
import { getDb } from "./db";
import { disconnectKey, issueVaultKey, updateVaultKey } from "./device-keys";
import { hasWorkspaceAccess } from "./roles";
import { apiKeys, users, vaults } from "./schema";
import { isVaultId } from "./vault-selector";
import { vaultUrl } from "./web/document-route";

export async function loginAction(_previous: string | null, form: FormData): Promise<string | null> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const [user] = await getDb().select().from(users).where(eq(users.username, username)).limit(1);
  if (!user || !await argon2.verify(user.passwordHash, password)) return "Invalid username or password";
  await createSession(user.username);
  if (!hasWorkspaceAccess(user.role)) redirect("/pending");
  const owned = await getDb().select({ name: vaults.name }).from(vaults)
    .where(eq(vaults.ownerUsername, user.username)).limit(2);
  redirect(owned.length === 1 ? vaultUrl(`${user.username}/${owned[0].name}`) : "/");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export async function createVaultAction(_previous: string | null, form: FormData): Promise<string> {
  const user = await requireUser();
  let name: string;
  try {
    name = normalizeName(String(form.get("name") ?? ""), "vault");
  } catch (error) {
    return (error as Error).message;
  }
  const fullName = `${user.username}/${name}`;
  const [created] = await getDb().insert(vaults).values({ ownerUsername: user.username, name })
    .onConflictDoNothing().returning({ id: vaults.id });
  if (!created) return "A vault with this name already exists";

  revalidatePath("/", "layout");
  redirect(vaultUrl(fullName));
}

export async function deleteVaultAction(_previous: string | null, form: FormData): Promise<string | null> {
  const user = await requireUser();
  const id = String(form.get("id") ?? "");
  if (!isVaultId(id)) return "Vault is unavailable.";
  const [deleted] = await getDb().delete(vaults)
    .where(and(eq(vaults.id, id), eq(vaults.ownerUsername, user.username)))
    .returning({ id: vaults.id });
  if (!deleted) return "Vault is unavailable.";

  const realtime = globalThis as typeof globalThis & { syncHubDisconnectVault?: (vaultId: string) => void };
  realtime.syncHubDisconnectVault?.(deleted.id);
  revalidatePath("/", "layout");
  return null;
}

export async function createApiKeyAction(form: FormData): Promise<{ key: string } | { error: string }> {
  const user = await requireUser();
  const name = String(form.get("name") ?? "").trim();
  if (!name || name.length > 80) return { error: "Enter a device name of up to 80 characters" };
  try {
    const key = await issueVaultKey(user.username, form.getAll("vault").map(String), name);
    revalidatePath("/keys");
    return { key };
  } catch (error) {
    return { error: error instanceof Error && error.message.startsWith("Select") ? error.message : "Could not generate key" };
  }
}

export async function updateApiKeyAction(_previous: { error?: string } | null, form: FormData): Promise<{ error?: string }> {
  const user = await requireUser();
  try {
    await updateVaultKey(user.username, String(form.get("prefix") ?? ""), form.getAll("vault").map(String));
    revalidatePath("/keys");
    return {};
  } catch (error) {
    return { error: error instanceof Error && error.message.startsWith("Select") ? error.message : "Could not update vault access" };
  }
}

export async function revokeApiKeyAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const prefix = String(form.get("prefix") ?? "");
  const [revoked] = await getDb().delete(apiKeys).where(and(eq(apiKeys.username, user.username), eq(apiKeys.prefix, prefix)))
    .returning({ prefix: apiKeys.prefix });
  if (revoked) disconnectKey(revoked.prefix);
  revalidatePath("/keys");
}
