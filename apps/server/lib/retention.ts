import { lt, sql } from "drizzle-orm";
import { getDb } from "./db.js";
import { sessions } from "./schema.js";

export async function runRetention(): Promise<void> {
  const db = getDb();
  const days = Math.max(1, Number(process.env.RETENTION_DAYS ?? 30));
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  // Events remain available for sync; only non-current snapshots are pruned by a scheduled job.
  await db.execute(sql`delete from snapshots where created_at < ${cutoff}`);
}
