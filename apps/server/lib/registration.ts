import { createHash, timingSafeEqual } from "node:crypto";
import * as argon2 from "argon2";
import { eq } from "drizzle-orm";
import { normalizeName } from "@sync-hub/protocol";
import { getDb } from "./db.js";
import { siteSetup, users } from "./schema.js";

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

export async function readSiteSetup(db: ReturnType<typeof getDb> | Transaction = getDb()) {
  const [state] = await db.select().from(siteSetup);
  if (!state) throw new Error("Site setup migration is missing");
  return state;
}

export async function lockSiteSetup(tx: Transaction) {
  const [state] = await tx.select().from(siteSetup).for("update");
  if (!state) throw new Error("Site setup migration is missing");
  return state;
}

export async function initializeExistingAccounts() {
  await getDb().transaction(async (tx) => {
    if ((await lockSiteSetup(tx)).initialized) return;
    const [existing] = await tx.select({ username: users.username }).from(users).limit(1);
    if (!existing) return;
    const username = process.env.LEGACY_ADMIN_USERNAME?.trim().toLowerCase();
    if (!username) throw new Error("Set LEGACY_ADMIN_USERNAME to an existing account before upgrading");
    const [admin] = await tx.update(users).set({ role: "admin" }).where(eq(users.username, username))
      .returning({ username: users.username });
    if (!admin) throw new Error("LEGACY_ADMIN_USERNAME does not match an existing account");
    await tx.update(siteSetup).set({ initialized: true });
  });
}

function matchesSetupToken(value: string): boolean {
  const token = process.env.SITE_SETUP_TOKEN;
  if (!token || !value) return false;
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(value), digest(token));
}

export async function registerAccount(form: FormData, mode: "setup" | "register") {
  const setup = mode === "setup";
  if (setup && !matchesSetupToken(String(form.get("setupToken") ?? ""))) {
    return { error: "Invalid setup token" };
  }

  let username: string;
  try {
    username = normalizeName(String(form.get("username") ?? ""), "username");
  } catch (error) {
    return { error: (error as Error).message };
  }
  const password = String(form.get("password") ?? "");
  if (password.length < 8 || password.length > 128) return { error: "Use a password of 8 to 128 characters" };

  const passwordHash = await argon2.hash(password);
  return getDb().transaction(async (tx) => {
    const { initialized } = await lockSiteSetup(tx);
    if (setup && initialized) return { error: "Setup is complete. Sign in to continue." };
    if (!setup && !initialized) return { error: "An administrator must complete setup first." };

    const [created] = await tx.insert(users).values({ username, passwordHash, role: setup ? "admin" : "guest" })
      .onConflictDoNothing().returning({ username: users.username });
    if (!created) return { error: "This username is already registered" };
    if (setup) await tx.update(siteSetup).set({ initialized: true });
    return { username };
  });
}
