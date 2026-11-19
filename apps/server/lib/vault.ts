import { and, eq } from "drizzle-orm";
import { getDb } from "./db";
import { blobs, snapshots, vaults } from "./schema";
import { createHash } from "node:crypto";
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
  const files = (await listVaultFiles(vaultName)).filter((file) => file.kind === "text");
  const lower = query.toLowerCase();
  const matches = [];
  for (const file of files) {
    const note = await readVaultFile(vaultName, file.path);
    const index = note.content.toLowerCase().indexOf(lower);
    if (file.path.toLowerCase().includes(lower) || index >= 0) {
    const lines = note.content.split("\n");
    const contentMatches = lines.flatMap((text, line) => {
      const start = text.toLowerCase().indexOf(lower);
      return start < 0 ? [] : [{ line: line + 1, text, start, length: query.length }];
    });
    matches.push({ path: file.path, nameMatch: file.path.toLowerCase().includes(lower), excerpt: index >= 0 ? note.content.slice(Math.max(0, index - 80), index + query.length + 160) : "", matches: contentMatches });
    }
  }
  return matches;
}

export async function saveHistory(vaultName: string, path: string, content: string): Promise<void> {
  await getDb().insert(snapshots).values({ vaultName, path, content, version: crypto.randomUUID() });
}
