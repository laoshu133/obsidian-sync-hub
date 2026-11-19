import { and, eq } from "drizzle-orm";
import { getDb } from "./db";
import { blobs, snapshots, vaults } from "./schema";
import { createHash } from "node:crypto";
import { findTags } from "../web/server/noteContent.js";
import { fileHistory, latestContent, loadTextDocument, loadVaultEvents } from "./vault-history";

export async function assertVaultAccess(vaultName: string, username: string): Promise<void> {
  const [vault] = await getDb().select().from(vaults).where(and(eq(vaults.fullName, vaultName), eq(vaults.ownerUsername, username))).limit(1);
  if (!vault) throw new Error("NOT_FOUND");
}

export async function listVaultFiles(vaultName: string) {
  const events = await loadVaultEvents(getDb(), vaultName);
  return listActiveFiles(events);
}

type FileEvent = Pick<Awaited<ReturnType<typeof loadVaultEvents>>[number], "operation" | "oldPath" | "path" | "kind">;

export function listActiveFiles(events: FileEvent[]) {
  const files = new Map<string, { path: string; kind: string }>();
  for (const event of events) {
    if (event.operation === "rename" && event.oldPath) {
      const source = files.get(event.oldPath);
      files.delete(event.oldPath);
      if (source) files.set(event.path, { ...source, path: event.path });
    } else if (event.operation === "delete") {
      files.delete(event.path);
    } else if (event.kind) {
      files.set(event.path, { path: event.path, kind: event.kind });
    }
  }
  return [...files.values()].sort((a, b) => a.path.localeCompare(b.path));
}

export async function readVaultAttachment(vaultName: string, path: string) {
  const event = latestContent(fileHistory(await loadVaultEvents(getDb(), vaultName), path));
  if (event?.kind !== "binary" || !event.payload) throw new Error("NOT_FOUND");
  const [blob] = await getDb().select().from(blobs).where(eq(blobs.hash, event.payload)).limit(1);
  if (!blob) throw new Error("NOT_FOUND");
  return { content: blob.content, hash: blob.hash };
}

export const contentVersion = (content: string) => createHash("sha256").update(content).digest("hex");

export async function readVaultFile(vaultName: string, path: string) {
  const history = fileHistory(await loadVaultEvents(getDb(), vaultName), path);
  if (latestContent(history)?.kind !== "text") throw new Error("NOT_FOUND");
  const content = loadTextDocument(history).getText("content").toString();
  return { path, content, version: contentVersion(content) };
}

export async function searchVault(vaultName: string, query: string) {
  const events = await loadVaultEvents(getDb(), vaultName);
  const files = listActiveFiles(events).filter((file) => file.kind === "text");
  const lower = query.toLowerCase();
  const tagQuery = lower.startsWith("tag:") ? lower.slice(4).trim().replace(/^#/, "").replace(/\/+$/, "") : null;
  const matchesForFile = [];
  for (const file of files) {
    if (tagQuery !== null && !/\.md$/i.test(file.path)) continue;
    const content = loadTextDocument(fileHistory(events, file.path)).getText("content").toString();
    if (tagQuery !== null) {
      const lines = content.split(/\r?\n/);
      const matches = findTags(lines).flatMap(({ line, idx, text }) => {
        const tag = readTag(text).toLowerCase();
        if (!tagQuery || (tag !== tagQuery && !tag.startsWith(`${tagQuery}/`))) return [];
        return [{ line: line + 1, text: lines[line], start: Math.max(0, idx), length: text.length }];
      });
      if (matches.length) matchesForFile.push({ path: file.path, nameMatch: false, excerpt: matches[0].text, matches });
      continue;
    }
    const index = content.toLowerCase().indexOf(lower);
    if (file.path.toLowerCase().includes(lower) || index >= 0) {
    const lines = content.split("\n");
    const contentMatches = lines.flatMap((text, line) => {
      const start = text.toLowerCase().indexOf(lower);
      return start < 0 ? [] : [{ line: line + 1, text, start, length: query.length }];
    });
    matchesForFile.push({ path: file.path, nameMatch: file.path.toLowerCase().includes(lower), excerpt: index >= 0 ? content.slice(Math.max(0, index - 80), index + query.length + 160) : "", matches: contentMatches });
    }
  }
  return matchesForFile;
}

const readTag = (value: string) => value.replace(/^#/, "").replace(/\/+$/, "");

export async function listVaultTags(vaultName: string) {
  const events = await loadVaultEvents(getDb(), vaultName);
  const tags = new Map<string, { tag: string; paths: Set<string> }>();
  for (const { path, kind } of listActiveFiles(events)) {
    if (kind !== "text" || !/\.md$/i.test(path)) continue;
    const content = loadTextDocument(fileHistory(events, path)).getText("content").toString();
    for (const { text } of findTags(content.split(/\r?\n/))) {
      const tag = readTag(text);
      if (!tag) continue;
      const key = tag.toLowerCase();
      const entry = tags.get(key);
      if (entry) entry.paths.add(path);
      else tags.set(key, { tag, paths: new Set([path]) });
    }
  }
  return Array.from(tags.values(), ({ tag, paths }) => ({ tag, paths: [...paths] }));
}

export async function saveHistory(vaultName: string, path: string, content: string): Promise<void> {
  await getDb().insert(snapshots).values({ vaultName, path, content, version: crypto.randomUUID() });
}
