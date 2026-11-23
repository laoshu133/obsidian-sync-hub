import { describe, expect, it } from "vitest";
import { projectObsidianConfig } from "@sync-hub/protocol";
import { readWorkspace } from "./obsidian-workspaces";

const leaf = (id: string, type: string, state: Record<string, unknown>) => ({ id, type: "leaf", state: { type, state } });

describe("Obsidian workspaces", () => {
  it("restores the active available note, supported sidebar state and layout width", () => {
    const workspace = {
      active: "b",
      main: { type: "split", children: [{ type: "tabs", children: [
        leaf("a", "markdown", { file: "A.md", mode: "source", source: true }),
        leaf("b", "markdown", { file: "B.md", mode: "preview" }),
        leaf("removed", "markdown", { file: "Removed.md" }),
      ] }] },
      left: { type: "split", width: 320, collapsed: true, children: [{ type: "tabs", currentTab: 1, children: [
        leaf("files", "file-explorer", {}),
        leaf("search", "search", { query: "daily" }),
      ] }] },
      right: { type: "tabs", children: [leaf("custom", "third-party-view", { token: "private-value" })] },
    };
    const projected = projectObsidianConfig("workspace.json", workspace)!;
    expect(JSON.stringify(projected)).not.toContain("private-value");
    expect(readWorkspace(projected, new Set(["A.md", "B.md"]))).toEqual({
      paths: ["A.md", "B.md"],
      active: { id: "b", path: "B.md", editMode: false, rawMode: false },
      sidebarView: "search",
      sidebarWidth: 320,
      sidebarOpen: false,
      query: "daily",
    });
  });
});
