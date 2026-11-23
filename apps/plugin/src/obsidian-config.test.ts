import { describe, expect, it, vi } from "vitest";
import { readConfigChanges } from "./obsidian-config";

describe("publishing Obsidian configuration", () => {
  it("reads supported hidden files from the adapter and drops other fields", async () => {
    const adapter = {
      stat: vi.fn(async (path: string) => path === ".custom/templates.json"
        ? { type: "file" as const, mtime: 100.5, ctime: 99, size: 62 }
        : null),
      read: vi.fn(async () => '{"folder":"Snippets","ignored": "private"}'),
    };
    const first = await readConfigChanges(adapter, ".custom", {}, () => false, 200);
    expect(first.files).toEqual({ "templates.json": { content: { folder: "Snippets" }, modifiedAt: 100 } });
    expect(adapter.read).toHaveBeenCalledExactlyOnceWith(".custom/templates.json");
    expect((await readConfigChanges(adapter, ".custom", first.checkpoint, () => false, 200)).files).toEqual({});
    expect((await readConfigChanges(adapter, ".custom", {}, (path) => path.endsWith("templates.json"), 200)).files).toEqual({});
  });

  it("publishes deletions only for files previously read and retries partial JSON", async () => {
    const adapter = {
      stat: vi.fn(async (path: string) => path.endsWith("workspace.json")
        ? { type: "file" as const, mtime: 125, ctime: 100, size: 1 }
        : null),
      read: vi.fn(async () => "{"),
    };
    const result = await readConfigChanges(adapter, ".obsidian", { "templates.json": 100 }, () => false, 200);
    expect(result.files).toEqual({ "templates.json": { content: null, modifiedAt: 200 } });
    expect(result.checkpoint).toEqual({ "templates.json": null });
  });
});
