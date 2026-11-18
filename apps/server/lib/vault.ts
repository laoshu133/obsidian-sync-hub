import { and, desc, eq } from "drizzle-orm";
import { LoroDoc } from "loro-crdt";
import { getDb } from "./db";
import { snapshots, syncEvents, vaults } from "./schema";
import { decodeBase64 } from "@sync-hub/protocol";
import { createHash } from "node:crypto";

export async function assertVaultAccess(vaultName: string, username: string): Promise<void> {
  const [vault] = await getDb().select().from(vaults).where(and(eq(vaults.fullName, vaultName), eq(vaults.ownerUsername, username))).limit(1);
  if (!vault) throw new Error("NOT_FOUND");
}

export async function listVaultFiles(vaultName: string) {
  const events = await getDb().select().from(syncEvents).where(eq(syncEvents.vaultName, vaultName)).orderBy(syncEvents.cursor);
  const files = new Map<string, { path: string; kind: string; deleted: boolean }>();
  for (const event of events) {
    if (event.operation === "rename" && event.oldPath) files.delete(event.oldPath);
    files.set(event.path, { path: event.path, kind: event.kind ?? "text", deleted: event.operation === "delete" });
  }
  return [...files.values()].filter((file) => !file.deleted).sort((a, b) => a.path.localeCompare(b.path));
}

export async function readVaultAttachment(vaultName: string, path: string) {
  const [event] = await getDb().select().from(syncEvents)
    .where(and(eq(syncEvents.vaultName, vaultName), eq(syncEvents.path, path), eq(syncEvents.kind, "binary")))
    .orderBy(desc(syncEvents.cursor)).limit(1);
  if (event?.operation === "delete" || !event?.payload) throw new Error("NOT_FOUND");
  const { blobs } = await import("./schema");
  const [blob] = await getDb().select().from(blobs).where(eq(blobs.hash, event.payload)).limit(1);
  if (!blob) throw new Error("NOT_FOUND");
  return { content: blob.content, hash: blob.hash };
}

export async function readVaultFile(vaultName: string, path: string) {
  const allEvents = await getDb().select().from(syncEvents).where(eq(syncEvents.vaultName, vaultName)).orderBy(syncEvents.cursor);
  const paths = new Set([path]);
  // Walk backwards through the rename chain so all previous paths are collected.
  for (const event of [...allEvents].reverse()) {
    if (event.operation === "rename" && paths.has(event.path) && event.oldPath) paths.add(event.oldPath);
  }
  const events = allEvents.filter((event) => paths.has(event.path));
  if (!events.length) throw new Error("NOT_FOUND");
  const doc = new LoroDoc();
  let deleted = false;
  for (const event of events) {
    deleted = event.operation === "delete";
    if (event.kind === "text" && event.payload) doc.import(decodeBase64(event.payload));
  }
  if (deleted) throw new Error("NOT_FOUND");
  const content = doc.getText("content").toString();
  return { path, content, version: createHash("sha256").update(content).digest("hex") };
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
