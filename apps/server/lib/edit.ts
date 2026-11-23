import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { encodeBase64 } from "@sync-hub/protocol";
import { reconcileDocument } from "@sync-hub/core";
import { snapshots } from "./schema";
import { commitVaultEvents } from "./sync";
import { contentVersion, listActiveFiles } from "./vault";
import { fileHistory, latestContent, loadTextDocument, loadVaultEvents } from "./vault-history";

export class WebEditConflict extends Error {
  constructor(readonly content: string, readonly version: string) {
    super("The note changed on another device");
  }
}

export function createWebEvent(operation: "upsert" | "rename" | "delete", path: string) {
  return { eventId: randomUUID(), deviceId: "web", sequence: 1, operation, path };
}

export async function saveWebText(vaultId: string, path: string, content: string, options: {
  create?: boolean;
  baseVersion?: string;
} = {}): Promise<{ saved: boolean; version: string }> {
  const version = contentVersion(content);
  const accepted = await commitVaultEvents(vaultId, async (tx) => {
    const events = await loadVaultEvents(tx, vaultId);
    const history = fileHistory(events, path);
    const existing = latestContent(history);
    if (options.create) {
      if (existing) throw new Error("File already exists");
      if (listActiveFiles(events).some((file) => file.path.startsWith(`${path}/`) || path.startsWith(`${file.path}/`))) {
        throw new Error("The note path conflicts with an existing file or folder");
      }
    }
    if (existing?.kind === "binary") throw new Error("Cannot edit a binary attachment as text");
    if (!existing && options.baseVersion !== undefined) throw new Error("NOT_FOUND");

    const doc = loadTextDocument(history);
    const previous = doc.getText("content").toString();
    const previousVersion = contentVersion(previous);
    if (existing && previous === content) return [];
    if (options.baseVersion !== undefined && options.baseVersion !== previousVersion) {
      throw new WebEditConflict(previous, previousVersion);
    }

    const from = doc.oplogVersion();
    reconcileDocument(doc, previous, content);
    return [{
      ...createWebEvent("upsert", path),
      kind: "text", payload: encodeBase64(doc.export({ mode: "update", from })),
      initialize: !history.some((event) => event.kind === "text" && event.operation === "upsert"),
    }];
  });
  return { saved: accepted.length > 0, version };
}

export async function restoreVaultVersion(vaultId: string, snapshotId: string) {
  const accepted = await commitVaultEvents(vaultId, async (tx) => {
    const [snapshot] = await tx.select().from(snapshots).where(
      and(eq(snapshots.vaultId, vaultId), eq(snapshots.version, snapshotId)),
    ).limit(1);
    if (!snapshot) throw new Error("NOT_FOUND");

    const events = await loadVaultEvents(tx, vaultId);
    let path = snapshot.path;
    for (const event of events.filter((event) => event.createdAt >= snapshot.createdAt)) {
      if (event.operation === "rename" && event.oldPath === path) path = event.path;
    }
    const base = createWebEvent("upsert", path);
    if (snapshot.blobHash) return [{ ...base, kind: "binary", payload: snapshot.blobHash }];

    const doc = loadTextDocument(fileHistory(events, path));
    const from = doc.oplogVersion();
    reconcileDocument(doc, doc.getText("content").toString(), snapshot.content ?? "");
    return [{ ...base, kind: "text", payload: encodeBase64(doc.export({ mode: "update", from })) }];
  });
  return accepted.length > 0;
}
