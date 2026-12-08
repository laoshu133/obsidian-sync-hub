import { lt, sql } from "drizzle-orm";
import { getDb } from "./db.js";
import { sessions, snapshots, vaults } from "./schema.js";

export async function runRetention(): Promise<void> {
  const db = getDb();
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  // The sync event log and current document checkpoints have independent lifetimes.
  await db.execute(sql`
    delete from ${snapshots} using ${vaults}
    where ${snapshots.vaultId} = ${vaults.id}
      and ${snapshots.createdAt} < now() - ${vaults.retentionDays} * interval '1 day'
  `);
}
