import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { LoroDoc } from "loro-crdt";
import { decodeBase64, encodeBase64 } from "@sync-hub/protocol";
import { reconcileDocument } from "@sync-hub/core";
import { getDb } from "./db";
import { syncEvents } from "./schema";
import { exchange } from "./sync";

let webSequence = 0;

export async function saveWebText(vaultName: string, path: string, content: string): Promise<boolean> {
  const previous = (await getDb().select().from(syncEvents).where(eq(syncEvents.vaultName, vaultName)).orderBy(syncEvents.cursor))
    .filter((event) => event.kind === "text" && pathHistory(event, path));
  const doc = new LoroDoc();
  for (const event of previous) if (event.payload) doc.import(decodeBase64(event.payload));
  const version = doc.oplogVersion();
  reconcileDocument(doc, doc.getText("content").toString(), content);
  const payload = encodeBase64(doc.export({ mode: "update", from: version }));
  const result = await exchange(vaultName, {
    vault: vaultName,
    deviceId: "web",
    cursor: 0,
    events: [{ eventId: randomUUID(), deviceId: "web", sequence: ++webSequence, operation: "upsert", path, kind: "text", payload, initialize: previous.length === 0 }],
  });
  return result.accepted.length === 1;
}

function pathHistory(event: typeof syncEvents.$inferSelect, path: string): boolean {
  return event.path === path || (event.operation === "rename" && event.oldPath === path);
}
