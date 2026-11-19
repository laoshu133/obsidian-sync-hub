"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import * as argon2 from "argon2";
import { normalizeName, normalizeVaultName } from "@sync-hub/protocol";
import { createSession, destroySession, requireUser } from "./auth";
import { getDb } from "./db";
import { issueVaultKey } from "./device";
import { hasWorkspaceAccess } from "./roles";
import { apiKeys, users, vaults } from "./schema";

export async function loginAction(_previous: string | null, form: FormData): Promise<string | null> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const [user] = await getDb().select().from(users).where(eq(users.username, username)).limit(1);
  if (!user || !await argon2.verify(user.passwordHash, password)) return "Invalid username or password";
  await createSession(user.username);
  if (!hasWorkspaceAccess(user.role)) redirect("/pending");
  const owned = await getDb().select({ name: vaults.fullName }).from(vaults)
    .where(eq(vaults.ownerUsername, user.username)).limit(2);
  redirect(owned.length === 1 ? `/${owned[0].name}` : "/");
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
  const [created] = await getDb().insert(vaults).values({ ownerUsername: user.username, name, fullName })
    .onConflictDoNothing().returning({ fullName: vaults.fullName });
  if (!created) return "A vault with this name already exists";

  revalidatePath("/", "layout");
  redirect(`/${fullName}`);
}

export async function createApiKeyAction(form: FormData): Promise<{ key: string } | { error: string }> {
  const user = await requireUser();
  const name = String(form.get("name") ?? "").trim();
  if (!name || name.length > 80) return { error: "Enter a device name of up to 80 characters" };
  let fullName: string;
  try {
    fullName = normalizeVaultName(String(form.get("vault") ?? ""));
  } catch {
    return { error: "Select a vault you own" };
  }
  const [vault] = await getDb().select({ ownerUsername: vaults.ownerUsername }).from(vaults)
    .where(eq(vaults.fullName, fullName)).limit(1);
  if (vault?.ownerUsername !== user.username) return { error: "Select a vault you own" };

  const key = await issueVaultKey(user.username, fullName, name);
  if (!key) return { error: "Vault access is required" };
  revalidatePath("/keys");
  return { key };
}

export async function revokeApiKeyAction(form: FormData): Promise<void> {
  const user = await requireUser();
  await getDb().delete(apiKeys).where(and(eq(apiKeys.username, user.username), eq(apiKeys.prefix, String(form.get("prefix") ?? ""))));
  revalidatePath("/keys");
}
