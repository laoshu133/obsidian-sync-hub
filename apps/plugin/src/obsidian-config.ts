import { obsidianConfigFiles, projectObsidianConfig, type ObsidianConfig, type ObsidianConfigFile } from "@sync-hub/protocol";
import type { DataAdapter } from "obsidian";

type Published = Partial<Record<ObsidianConfigFile, number | null>>;
type Update = { content: ObsidianConfig | null; modifiedAt: number };

export async function readConfigChanges(adapter: Pick<DataAdapter, "stat" | "read">, directory: string, published: Published,
  isExcluded: (path: string) => boolean, now = Date.now()) {
  const files: Partial<Record<ObsidianConfigFile, Update>> = {};
  const checkpoint = { ...published };
  for (const file of obsidianConfigFiles) {
    const path = `${directory}/${file}`;
    if (isExcluded(path)) continue;
    const stat = await adapter.stat(path);
    if (!stat) {
      if (typeof published[file] === "number") {
        files[file] = { content: null, modifiedAt: now };
        checkpoint[file] = null;
      }
      continue;
    }
    if (stat.type !== "file" || stat.mtime === published[file] || stat.size > 4 * 1024 * 1024) continue;

    let content: ObsidianConfig | undefined;
    try {
      content = projectObsidianConfig(file, JSON.parse((await adapter.read(path)).replace(/^\uFEFF/, "")));
    } catch (error) {
      // A settings file can be replaced while Obsidian is saving it. Retry on the next scan.
      if (!(error instanceof SyntaxError)) throw error;
    }
    if (content && new TextEncoder().encode(JSON.stringify(content)).byteLength <= 128 * 1024) {
      files[file] = { content, modifiedAt: Math.floor(Math.min(stat.mtime || now, now)) };
      checkpoint[file] = stat.mtime;
    }
  }
  return { files, checkpoint };
}
