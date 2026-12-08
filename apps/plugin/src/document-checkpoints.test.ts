import { afterEach, expect, it, vi } from "vitest";
import { VaultDocuments } from "@sync-hub/core/plugin";
import { DocumentCheckpoints, SnapshotFiles } from "./document-checkpoints";

function makeAdapter() {
  const files = new Map<string, string>();
  const directories = new Set<string>();
  const adapter = {
    exists: async (path: string) => files.has(path) || directories.has(path),
    list: async (dir: string) => ({ files: [...files.keys()].filter((key) => key.startsWith(dir + "/")), folders: [] }),
    mkdir: async (dir: string) => { directories.add(dir); },
    read: async (path: string) => files.get(path)!,
    process: vi.fn(async (path: string, update: (text: string) => string) => {
      const content = update(files.get(path)!);
      files.set(path, content);
      return content;
    }),
    write: vi.fn(async (path: string, content: string) => { files.set(path, content); }),
    remove: async (path: string) => { files.delete(path); },
    rename: vi.fn(async (oldPath: string, newPath: string) => {
      files.set(newPath, files.get(oldPath)!);
      files.delete(oldPath);
    }),
  };
  return { adapter, files };
}

afterEach(() => vi.useRealTimers());

it("migrates legacy Loro snapshots without touching settings and isolates bindings", async () => {
  const { adapter, files } = makeAdapter();
  const store = new SnapshotFiles(adapter, "plugin/documents", "old-binding");
  const source = new VaultDocuments();
  source.observe("中文/long note.md", "old content");
  const state = { "document:中文/long note.md": source.snapshot("中文/long note.md")!, outbox: "[]" };

  await expect(store.migrate(state)).resolves.toBe(true);
  expect(state).toEqual({ outbox: "[]" });
  expect([...files.keys()]).toEqual([expect.stringMatching(/^plugin\/documents\/old-binding\/[a-f0-9]{64}\.loro$/)]);
  const restored = new VaultDocuments();
  await store.restore((path, snapshot) => restored.restoreSnapshot(path, snapshot));
  expect(restored.text("中文/long note.md")).toBe("old content");
  const newBinding = new SnapshotFiles(adapter, "plugin/documents", "new-binding");
  const load = vi.fn();
  await newBinding.restore(load);
  expect(load).not.toHaveBeenCalled();
});

it("keeps all legacy snapshots until the migration can be retried successfully", async () => {
  const { adapter } = makeAdapter();
  const store = new SnapshotFiles(adapter, "plugin/documents", "binding");
  const state = { "document:a.md": "a", "document:b.md": "b", outbox: "[]" };
  adapter.rename.mockImplementationOnce(async () => { throw new Error("disk unavailable"); });
  await expect(store.migrate(state)).rejects.toThrow("disk unavailable");
  expect(state).toEqual({ "document:a.md": "a", "document:b.md": "b", outbox: "[]" });
  await expect(store.migrate(state)).resolves.toBe(true);
  expect(state).toEqual({ outbox: "[]" });
});

it("writes the final dirty snapshot once and keeps it across a rename and explicit flush", async () => {
  vi.useFakeTimers();
  const { adapter, files } = makeAdapter();
  const store = new SnapshotFiles(adapter, "plugin/documents", "binding");
  const documents = new VaultDocuments();
  const checkpoints = new DocumentCheckpoints(store, (path) => documents.snapshot(path), vi.fn());
  documents.observe("old.md", "one");
  checkpoints.mark("old.md");
  documents.observe("old.md", "two");
  checkpoints.mark("old.md");
  expect(adapter.write).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1000);
  // The hash uses Web Crypto, so await the in-flight batch as well.
  await checkpoints.flush();
  expect(adapter.write).toHaveBeenCalledTimes(1);

  documents.move("old.md", "new.md");
  checkpoints.move("old.md", "new.md");
  await checkpoints.flush();
  expect(files.size).toBe(1);
  const restored = new VaultDocuments();
  await store.restore((path, snapshot) => restored.restoreSnapshot(path, snapshot));
  expect(restored.has("old.md")).toBe(false);
  expect(restored.text("new.md")).toBe("two");
});
