import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { getDb } from "./db.js";
import { initializeExistingAccounts } from "./registration.js";

export { initializeExistingAccounts };

export async function migrate(): Promise<void> {
  const pool = (getDb() as unknown as { $client: import("pg").Pool }).$client;
  const client = await pool.connect();
  await client.query("create schema if not exists sync_hub");
  await client.query("create table if not exists sync_hub.migrations (name text primary key, hash text not null, applied_at timestamptz not null default now())");
  const files = readdirSync(join(process.cwd(), "drizzle")).filter((file) => /^\d+.*\.sql$/.test(file)).sort();
  try {
    for (const file of files) {
      const content = readFileSync(join(process.cwd(), "drizzle", file), "utf8");
      const hash = createHash("sha256").update(content).digest("hex");
      await client.query("begin");
      await client.query("set local search_path = public");
      const { rows: [existing] } = await client.query<{ name: string; hash: string }>("select name, hash from sync_hub.migrations where name = $1", [file]);
      if (existing) {
        if (existing.hash !== hash) throw new Error(`Applied migration changed: ${file}`);
        await client.query("commit");
        continue;
      }
      try {
        for (const statement of content.split("--> statement-breakpoint")) if (statement.trim()) await client.query(statement);
        await client.query("insert into sync_hub.migrations (name, hash) values ($1, $2)", [file, hash]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    client.release();
  }
}
