import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { scopeObsidianStyles } from "./scope-obsidian-styles.mjs";

describe("Obsidita style isolation", () => {
  it("keeps global selectors inside the workspace", () => {
    const source = readFileSync(new URL("../web/styles/obsidian.css", import.meta.url), "utf8");
    const result = scopeObsidianStyles(source);
    expect(result).toContain(":where(.sync-hub-workspace, .sync-hub-workspace *) {");
    expect(result).not.toMatch(/:root/);
    expect(result).not.toMatch(/\nbody \{/);
    expect(result).not.toMatch(/\n\* \{/);
    expect(result).toContain(".sync-hub-workspace input");
  });
});
