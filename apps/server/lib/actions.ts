"use server";

import { randomBytes, createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import * as argon2 from "argon2";
import { normalizeName, normalizeVaultName } from "@sync-hub/protocol";
import { createSession, currentUser, destroySession, requireUser } from "./auth";
import { getDb } from "./db";
import { apiKeys, users, vaults } from "./schema";
import { runRetention } from "./retention";
import { flashApiKey } from "./flash";

export async function loginAction(_previous: string | null, form: FormData): Promise<string | null> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const [user] = await getDb().select().from(users).where(eq(users.username, username)).limit(1);
  if (!user || !await argon2.verify(user.passwordHash, password)) return "Invalid username or password";
  await createSession(user.username);
  redirect("/");
}

export async function registerAction(_previous: string | null, form: FormData): Promise<string | null> {
  if (process.env.ALLOW_REGISTRATION !== "true") return "Registration is disabled on this server";
  const password = String(form.get("password") ?? "");
  try {
    const username = normalizeName(String(form.get("username") ?? ""), "username");
    if (password.length < 8) return "Password must contain at least 8 characters";
    await getDb().insert(users).values({ username, passwordHash: await argon2.hash(password) });
    await createSession(username);
    redirect("/");
  } catch (error) { return error instanceof Error && error.message.includes("Username") ? error.message : "This username is already registered"; }
}

export async function logoutAction(): Promise<void> { await destroySession(); redirect("/login"); }

export async function createVaultAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const name = normalizeName(String(form.get("name") ?? ""), "vault");
  const fullName = `${user.username}/${name}`;
  await getDb().insert(vaults).values({ ownerUsername: user.username, name, fullName });
  revalidatePath("/");
  redirect(`/${fullName}`);
}

export async function createApiKeyAction(_previous: string | null, form: FormData): Promise<string | null> {
  const user = await requireUser();
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const fullName = normalizeVaultName(String(form.get("vault") ?? ""));
  const [vault] = await getDb().select({ ownerUsername: vaults.ownerUsername }).from(vaults).where(eq(vaults.fullName, fullName)).limit(1);
  if (!name || vault?.ownerUsername !== user.username) return null;
  const key = `osh_${randomBytes(32).toString("base64url")}`;
  await getDb().insert(apiKeys).values({ username: user.username, name, prefix: key.slice(0, 16), keyHash: createHash("sha256").update(key).digest("hex"), vaultName: fullName });
  await flashApiKey(key);
  revalidatePath("/keys");
  return key;
}

export async function revokeApiKeyAction(form: FormData): Promise<void> {
  const user = await requireUser();
  await getDb().delete(apiKeys).where(and(eq(apiKeys.username, user.username), eq(apiKeys.prefix, String(form.get("prefix") ?? ""))));
  revalidatePath("/keys");
}

export async function dismissApiKeyAction(): Promise<void> {
  await requireUser();
  const { clearApiKeyFlash } = await import("./flash");
  await clearApiKeyFlash();
  revalidatePath("/keys");
}

export async function bootstrapAdmin(): Promise<void> {
  await runRetention();
  const password = process.env.BOOTSTRAP_PASSWORD;
  const username = normalizeName(process.env.BOOTSTRAP_USERNAME ?? "admin", "username");
  if (!password) return;
  if (await currentUser()) return;
  const [admin] = await getDb().select().from(users).where(eq(users.username, username)).limit(1);
  if (!admin) await getDb().insert(users).values({ username, passwordHash: await argon2.hash(password) }).onConflictDoNothing();
}
