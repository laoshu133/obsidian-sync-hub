import { LoroDoc } from "loro-crdt";
import { encodeBase64 } from "@sync-hub/protocol";
import { describe, expect, it } from "vitest";
import { fileHistory, latestContent, loadTextDocument, loadVaultEvents } from "./vault-history";

type Event = Awaited<ReturnType<typeof loadVaultEvents>>[number];
const event = (cursor: number, path: string, operation: string, details: Partial<Event> = {}): Event => ({
  cursor, vaultName: "owner/Vault", eventId: String(cursor), deviceId: "test", sequence: cursor,
  operation, path, oldPath: null, kind: null, payload: null, size: null, mtime: null, initialize: 0,
  createdAt: new Date(cursor), ...details,
});

describe("vault file history", () => {
  it("rebuilds the original Loro document after a rename chain and isolates reuse of the old path", () => {
    const doc = new LoroDoc();
    doc.getText("content").insert(0, "initial");
    const root = encodeBase64(doc.export({ mode: "update" }));
    const from = doc.oplogVersion();
    doc.getText("content").insert(7, " edited");
    const delta = encodeBase64(doc.export({ mode: "update", from }));
    const events = [
      event(1, "old.md", "upsert", { kind: "text", payload: root }),
      event(2, "moved.md", "rename", { oldPath: "old.md" }),
      event(3, "final.md", "rename", { oldPath: "moved.md" }),
      event(4, "final.md", "upsert", { kind: "text", payload: delta }),
      event(5, "old.md", "upsert", { kind: "binary", payload: "different-object" }),
    ];
    const current = fileHistory(events, "final.md");
    expect(current.map((item) => item.cursor)).toEqual([1, 2, 3, 4]);
    expect(loadTextDocument(current).getText("content").toString()).toBe("initial edited");
    expect(latestContent(fileHistory(events, "old.md"))?.payload).toBe("different-object");
    expect(latestContent(fileHistory(events, "moved.md"))).toBeUndefined();
    expect(latestContent(fileHistory([...events, event(6, "final.md", "delete")], "final.md"))).toBeUndefined();
  });
});
