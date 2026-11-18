import { describe, expect, it } from "vitest";
import { IgnoreRules } from "./ignore";

describe("vault exclusions", () => {
  it("supports rooted, directory, wildcard and negated rules", () => {
    const rules = new IgnoreRules(["private/", "*.tmp", ".obsidian/workspace*.json", "!private/public.md"]);
    expect(rules.ignores("private/secret.md")).toBe(true);
    expect(rules.ignores("nested/private/secret.md")).toBe(true);
    expect(rules.ignores("private/public.md")).toBe(false);
    expect(rules.ignores("note.tmp")).toBe(true);
    expect(rules.ignores(".obsidian/workspace.json")).toBe(true);
    expect(rules.ignores("notes/public.md")).toBe(false);
  });
});
