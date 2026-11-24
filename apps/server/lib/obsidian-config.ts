import { and, eq, ne, sql } from "drizzle-orm";
import {
  configObject, obsidianConfigFiles, projectObsidianConfig,
  type ObsidianConfig, type ObsidianConfigFile, type ObsidianConfigs,
} from "@sync-hub/protocol";
import { getDb } from "./db";
import { vaultObsidianConfigs } from "./schema";

type ConfigUpdate = { file: ObsidianConfigFile; content: ObsidianConfig | null; modifiedAt: number };

export function parseObsidianConfigUpdates(body: unknown, now = Date.now()): ConfigUpdate[] {
  const files = configObject(body);
  if (!files || Object.keys(files).length > obsidianConfigFiles.length) throw new Error("Invalid Obsidian configuration");
  return Object.entries(files).map(([name, value]) => {
    const file = obsidianConfigFiles.find((candidate) => candidate === name);
    const entry = configObject(value);
    if (!file || !entry || typeof entry.modifiedAt !== "number" || !Number.isSafeInteger(entry.modifiedAt) ||
      entry.modifiedAt <= 0 || entry.modifiedAt > now + 5 * 60 * 1000) {
      throw new Error("Invalid Obsidian configuration file or modification time");
    }
    const content = entry.content === null ? null : projectObsidianConfig(file, entry.content);
    if (content === undefined) throw new Error("Invalid Obsidian configuration file");
    return { file, content, modifiedAt: entry.modifiedAt };
  });
}

export async function syncObsidianConfigs(vaultId: string, updates: ConfigUpdate[]) {
  if (!updates.length) return;
  await getDb().insert(vaultObsidianConfigs).values(updates.map((update) => ({ vaultId, ...update })))
    .onConflictDoUpdate({
      target: [vaultObsidianConfigs.vaultId, vaultObsidianConfigs.file],
      set: { content: sql`excluded.content`, modifiedAt: sql`excluded.modified_at` },
      setWhere: sql`excluded.modified_at >= ${vaultObsidianConfigs.modifiedAt}`,
    });
}

export async function loadObsidianConfigs(vaultId: string): Promise<ObsidianConfigs> {
  const rows = await getDb().select().from(vaultObsidianConfigs)
    .where(and(eq(vaultObsidianConfigs.vaultId, vaultId), ne(vaultObsidianConfigs.file, "workspaces.json")));
  return Object.fromEntries(rows.flatMap(({ file, content }) => content ? [[file, content]] : []));
}
