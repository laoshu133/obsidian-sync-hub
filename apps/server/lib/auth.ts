import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { headers } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "./db.js";
import { hasWorkspaceAccess } from "./roles.js";
import { sessions, users, type users as Users } from "./schema.js";

export const SESSION_COOKIE = "sync_hub_session";
export type User = typeof Users.$inferSelect;
function digest(value: string): string { return createHash("sha256").update(value).digest("hex"); }
export async function createSession(username: string): Promise<void> {
  const store = await cookies();
  const forwardedProtocol = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim();
  const token = randomBytes(32).toString("base64url");
  await getDb().insert(sessions).values({ username, tokenHash: digest(token), expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) });
  store.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: forwardedProtocol === "https", path: "/", maxAge: 60 * 60 * 24 * 30 });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await getDb().delete(sessions).where(eq(sessions.tokenHash, digest(token)));
  store.delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await getDb().select({ user: users }).from(sessions).innerJoin(users, eq(users.username, sessions.username))
    .where(and(eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, new Date()))).limit(1);
  return rows[0]?.user ?? null;
}

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) throw new Error("UNAUTHORIZED");
  if (!hasWorkspaceAccess(user.role)) throw new Error("FORBIDDEN");
  return user;
}
