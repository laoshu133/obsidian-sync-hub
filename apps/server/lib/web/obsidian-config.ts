import { normalizeVaultPath, type ObsidianConfig, type ObsidianConfigs } from "@sync-hub/protocol";
import { defaultNotesConfig, markdownPath, type NotesConfig } from "./note-tools";

function safePath(value: unknown) {
  if (typeof value !== "string" || !value.trim() || /[\u0000-\u001f]/.test(value)) return undefined;
  try {
    const path = normalizeVaultPath(value.trim().replace(/\/+$/, ""));
    return path === ".obsidian" || path.startsWith(".obsidian/") ? undefined : path;
  } catch {
    return undefined;
  }
}

export function readNoteTools(files: ObsidianConfigs): NotesConfig {
  const daily = files["daily-notes.json"];
  const templates = files["templates.json"];
  const template = safePath(daily?.template);
  return {
    dailyNotes: {
      folder: safePath(daily?.folder) ?? "",
      format: typeof daily?.format === "string" ? daily.format : defaultNotesConfig.dailyNotes.format,
      template: template ? markdownPath(template) : "",
    },
    templates: {
      folder: templates?.folder === "/" ? "/" : safePath(templates?.folder) ?? "",
      dateFormat: typeof templates?.dateFormat === "string" ? templates.dateFormat : defaultNotesConfig.templates.dateFormat,
      timeFormat: typeof templates?.timeFormat === "string" ? templates.timeFormat : defaultNotesConfig.templates.timeFormat,
    },
  };
}

const parent = (path?: string) => path?.split("/").slice(0, -1).join("/") ?? "";

export function newNoteFolder(app: ObsidianConfig | undefined, note?: string) {
  if (app?.newFileLocation === "folder") return safePath(app.newFileFolderPath) ?? "";
  if (app?.newFileLocation === "root") return "";
  return parent(note);
}

export function attachmentFolder(app: ObsidianConfig | undefined, note?: string) {
  const folder = app?.attachmentFolderPath;
  if (typeof folder !== "string") return "attachments";
  if (folder === "" || folder === "/") return "";
  if (folder === "." || folder === "./") return parent(note);
  if (folder.startsWith("./")) {
    const path = safePath(folder.slice(2));
    return path ? [parent(note), path].filter(Boolean).join("/") : "attachments";
  }
  return safePath(folder) ?? "attachments";
}
