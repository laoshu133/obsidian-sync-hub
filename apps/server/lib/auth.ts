import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { headers } from "next/headers";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { getDb } from "./db.js";
import { apiKeys, sessions, users, type users as Users } from "./schema.js";

export const SESSION_COOKIE = "sync_hub_session";
export type User = typeof Users.$inferSelect;
function digest(value: string): string { return createHash("sha256").update(value).digest("hex"); }
function matchesHash(value: string, expected: string): boolean {
  const actual = Buffer.from(value);
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
}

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
  return user;
}

export async function verifyApiKey(request: Request, vaultName: string): Promise<User | null> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const key = authorization.slice(7);
  const [record] = await getDb().select().from(apiKeys).where(and(eq(apiKeys.prefix, key.slice(0, 16)), or(gt(apiKeys.expiresAt, new Date()), isNull(apiKeys.expiresAt)))).limit(1);
  if (!record || record.vaultName !== vaultName || !matchesHash(digest(key), record.keyHash)) return null;
  const [user] = await getDb().select().from(users).where(eq(users.username, record.username)).limit(1);
  return user ?? null;
}

export async function verifyToken(token: string, vaultName: string): Promise<boolean> {
  return (await import("./api-auth.js")).verifyToken(token, vaultName);
}
