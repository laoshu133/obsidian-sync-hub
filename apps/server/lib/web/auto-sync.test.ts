import { describe, expect, it, vi } from "vitest";
import { AutoSync } from "./auto-sync";

describe("web autosync", () => {
  it("serializes changes and sends the latest queued state", async () => {
    const received: string[] = [];
    let release: () => void = () => undefined;
    const sync = new AutoSync(async (value) => {
      received.push(value);
      if (value === "one") await new Promise<void>((resolve) => { release = resolve; });
    }, () => undefined, 0);
    sync.change("one");
    await vi.waitFor(() => expect(received).toEqual(["one"]));
    sync.change("two");
    sync.change("three");
    release();
    await sync.flush();
    expect(received).toEqual(["one", "three"]);
  });
});
