export const obsidianConfigFiles = [
  "app.json", "daily-notes.json", "templates.json", "bookmarks.json",
  "workspace.json", "workspace-mobile.json", "workspaces.json",
] as const;

export type ObsidianConfigFile = typeof obsidianConfigFiles[number];

export type ObsidianConfig = Record<string, unknown>;
export type ObsidianConfigs = Partial<Record<ObsidianConfigFile, ObsidianConfig>>;

export function configObject(value: unknown): ObsidianConfig | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as ObsidianConfig : undefined;
}

const pick = (object: ObsidianConfig, keys: string[]): ObsidianConfig => Object.fromEntries(keys.flatMap((key) => {
  const value = object[key];
  if (typeof value === "string" && value.length <= 2048 || typeof value === "boolean" ||
    typeof value === "number" && Number.isFinite(value)) return [[key, value]];
  return [];
}));

function workspaceNode(value: unknown, depth = 0): ObsidianConfig | undefined {
  const node = configObject(value);
  if (!node || depth > 12) return undefined;
  const result = pick(node, ["id", "type", "currentTab", "width", "collapsed"]);
  if (Array.isArray(node.children)) {
    result.children = node.children.slice(0, 50).map((child) => workspaceNode(child, depth + 1)).filter(Boolean);
  }
  const state = configObject(node.state);
  if (state) {
    const view = pick(state, ["type"]);
    const fields = configObject(state.state);
    if (fields && ["markdown", "image", "pdf", "audio", "video", "canvas", "search"].includes(String(view.type))) {
      view.state = pick(fields, ["file", "mode", "source", "query"]);
    }
    result.state = view;
  }
  return result;
}

function workspace(value: unknown) {
  const object = configObject(value);
  if (!object) return undefined;
  return {
    ...pick(object, ["active"]),
    ...Object.fromEntries(["main", "left", "right"].flatMap((key) => {
      const node = workspaceNode(object[key]);
      return node ? [[key, node]] : [];
    })),
  };
}

function bookmarks(items: unknown, depth = 0): ObsidianConfig[] {
  if (!Array.isArray(items) || depth > 8) return [];
  return items.slice(0, 500).flatMap((item) => {
    const value = configObject(item);
    if (!value) return [];
    const fields = pick(value, ["type", "title", "path", "subpath", "query", "tag"]);
    if (fields.type === "group") return [{ ...fields, items: bookmarks(value.items, depth + 1) }];
    return ["file", "folder", "search", "tag"].includes(String(fields.type)) ? [fields] : [];
  });
}

/** Retain standard fields used by the Web app, including only recognized view state. */
export function projectObsidianConfig(file: ObsidianConfigFile, value: unknown): ObsidianConfig | undefined {
  const object = configObject(value);
  if (!object) return undefined;
  switch (file) {
    case "daily-notes.json": return pick(object, ["folder", "format", "template"]);
    case "templates.json": return pick(object, ["folder", "dateFormat", "timeFormat"]);
    case "app.json": return pick(object, ["newFileLocation", "newFileFolderPath", "attachmentFolderPath", "defaultViewMode", "livePreview", "readableLineLength"]);
    case "bookmarks.json": return Array.isArray(object.items) ? { items: bookmarks(object.items) } : undefined;
    case "workspace.json":
    case "workspace-mobile.json": return workspace(object);
    case "workspaces.json": {
      const saved = configObject(object.workspaces);
      if (!saved) return undefined;
      return { workspaces: Object.fromEntries(Object.entries(saved).slice(0, 50).flatMap(([name, value]) => {
        const layout = workspace(value);
        return layout && name.length <= 128 ? [[name, layout]] : [];
      })) };
    }
  }
}
