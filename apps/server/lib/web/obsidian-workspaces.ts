import { configObject, normalizeVaultPath, type ObsidianConfig } from "@sync-hub/protocol";

function children(node?: ObsidianConfig) {
  return (Array.isArray(node?.children) ? node.children : []).flatMap((value) => {
    const child = configObject(value);
    return child ? [child] : [];
  });
}

function leaves(node?: ObsidianConfig): ObsidianConfig[] {
  if (!node) return [];
  return node.type === "leaf" ? [node] : children(node).flatMap(leaves);
}

function selectedLeaf(node?: ObsidianConfig): ObsidianConfig | undefined {
  if (!node) return undefined;
  if (node.type === "leaf") return node;
  const nested = children(node);
  const index = typeof node.currentTab === "number" ? node.currentTab : 0;
  return selectedLeaf(nested[index] ?? nested[0]);
}

const sidebarViews = { "file-explorer": "files", search: "search", bookmarks: "bookmarks", tag: "tags" } as const;

export function readWorkspace(layout: ObsidianConfig, available: ReadonlySet<string>) {
  const main = configObject(layout.main);
  const tabs = leaves(main).flatMap((leaf) => {
    const view = configObject(leaf.state);
    const state = configObject(view?.state);
    if (typeof state?.file !== "string") return [];
    let path: string;
    try { path = normalizeVaultPath(state.file); } catch { return []; }
    if (!available.has(path)) return [];
    return [{
      id: leaf.id,
      path,
      editMode: state.mode === "preview" ? false : state.mode === "source" ? true : undefined,
      rawMode: state.mode === "source" && state.source === true,
    }];
  });
  const selectedId = selectedLeaf(main)?.id;
  const active = tabs.find(({ id }) => typeof id === "string" && id === layout.active)
    ?? tabs.find(({ id }) => typeof id === "string" && id === selectedId)
    ?? tabs[0];
  const left = configObject(layout.left);
  const panel = configObject(selectedLeaf(left)?.state);
  const panelType = panel?.type;
  const sidebarView = typeof panelType === "string" && Object.hasOwn(sidebarViews, panelType)
    ? sidebarViews[panelType as keyof typeof sidebarViews] : undefined;
  const query = sidebarView === "search" ? configObject(panel?.state)?.query : undefined;
  return {
    paths: [...new Set(tabs.map(({ path }) => path))],
    active,
    sidebarView,
    sidebarWidth: typeof left?.width === "number" ? left.width : undefined,
    sidebarOpen: left ? left.collapsed !== true : undefined,
    query: typeof query === "string" ? query : undefined,
  };
}
