import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

const globalDb = globalThis as unknown as { syncHubDb?: ReturnType<typeof drizzle<typeof schema>> };

export function getDb() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  if (!globalDb.syncHubDb) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    globalDb.syncHubDb = drizzle(pool, { schema });
  }
  return globalDb.syncHubDb;
}
