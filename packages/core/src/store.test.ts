import { describe, expect, it } from "vitest";
import { LoroDoc } from "loro-crdt";
import { encodeBase64 } from "@sync-hub/protocol";
import { VaultDocuments } from "./store";

describe("VaultDocuments", () => {
  it("includes the canonical base in a first full update", () => {
    const documents = new VaultDocuments();
    documents.observe("note.md", "server base");
    const full = documents.exportEvent({ eventId: "full", deviceId: "a", sequence: 1, operation: "upsert", path: "note.md", initialize: true });
    const replica = new LoroDoc();
    replica.import(new Uint8Array(Buffer.from(full!.payload!, "base64")));
    expect(replica.getText("content").toString()).toBe("server base");
  });

  it("keeps document history across a rename", async () => {
    const documents = new VaultDocuments();
    documents.observe("old.md", "base");
    const initialize = documents.exportEvent({ eventId: "one", deviceId: "a", sequence: 1, operation: "upsert", path: "old.md", initialize: true });
    documents.observe("old.md", "base\nlocal");
    documents.move("old.md", "new.md");
    const update = documents.exportEvent({ eventId: "two", deviceId: "a", sequence: 2, operation: "upsert", path: "new.md" });
    const remote = new LoroDoc();
    remote.import(new Uint8Array(Buffer.from(initialize!.payload!, "base64")));
    remote.import(new Uint8Array(Buffer.from(update!.payload!, "base64")));
    expect(remote.getText("content").toString()).toBe("base\nlocal");
  });

  it("replays local edits against a canonical initialization", () => {
    const documents = new VaultDocuments();
    const canonical = new LoroDoc();
    canonical.getText("content").insert(0, "canonical");
    documents.rebase("note.md", encodeBase64(canonical.export({ mode: "update" })), "canonical\nlocal");
    const event = documents.exportEvent({ eventId: "delta", deviceId: "a", sequence: 1, operation: "upsert", path: "note.md" });
    const merged = new LoroDoc();
    merged.import(new Uint8Array(Buffer.from(canonical.export({ mode: "update" }))));
    merged.import(new Uint8Array(Buffer.from(event!.payload!, "base64")));
    expect(merged.getText("content").toString()).toBe("canonical\nlocal");
  });

  it("restores a persisted document before a new local edit", async () => {
    const values = new Map<string, string>();
    const storage = { get: async (key: string) => values.get(key) ?? null, set: async (key: string, value: string) => { values.set(key, value); }, delete: async (key: string) => { values.delete(key); }, keys: async () => [...values.keys()] };
    const first = new VaultDocuments();
    first.observe("note.md", "persisted");
    await first.checkpoint("note.md", storage);
    const restored = new VaultDocuments();
    await restored.restore("note.md", storage);
    expect(restored.text("note.md")).toBe("persisted");
    restored.observe("note.md", "persisted\noffline");
    expect(restored.exportEvent({ eventId: "two", deviceId: "a", sequence: 2, operation: "upsert", path: "note.md" })?.payload).toBeTruthy();
  });
});
