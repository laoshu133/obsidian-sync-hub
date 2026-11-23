import moment from "moment";
import "moment/locale/ca";
import "moment/locale/es";
import { normalizeVaultPath } from "@sync-hub/protocol";

export const DEFAULT_DATE_FORMAT = "YYYY-MM-DD";
export const DEFAULT_TIME_FORMAT = "HH:mm";

export interface NotesConfig {
  dailyNotes: { folder: string; format: string; template: string };
  templates: { folder: string; dateFormat: string; timeFormat: string };
}

export const defaultNotesConfig: NotesConfig = {
  dailyNotes: { folder: "", format: DEFAULT_DATE_FORMAT, template: "" },
  templates: { folder: "Templates", dateFormat: DEFAULT_DATE_FORMAT, timeFormat: DEFAULT_TIME_FORMAT },
};

export const formatDate = (date: Date, format: string, locale: string) => moment(date).locale(locale).format(format);

export const markdownPath = (path: string) => /\.md$/i.test(path) ? path : `${path}.md`;

export function dailyNotePath(config: NotesConfig["dailyNotes"], date: Date, locale: string) {
  const name = normalizeVaultPath(formatDate(date, config.format || DEFAULT_DATE_FORMAT, locale));
  return normalizeVaultPath(markdownPath([config.folder, name].filter(Boolean).join("/")));
}

export function applyTemplate(text: string, title: string, config: NotesConfig["templates"], date: Date, locale: string) {
  return text.replace(/{{\s*(title|date|time)\s*(?::([^}]*))?}}/gi, (_, name: string, format?: string) => {
    const variable = name.toLowerCase();
    if (variable === "title") return title;
    const fallback = variable === "date" ? config.dateFormat || DEFAULT_DATE_FORMAT : config.timeFormat || DEFAULT_TIME_FORMAT;
    return formatDate(date, format?.trim() || fallback, locale);
  });
}

export function templateFiles<T extends { type: string; path: string }>(tree: T[], folder: string) {
  if (!folder) return [];
  const prefix = folder === "/" ? "" : folder + "/";
  return tree.filter((file) => file.type === "file" && /\.md$/i.test(file.path) && file.path.startsWith(prefix));
}
