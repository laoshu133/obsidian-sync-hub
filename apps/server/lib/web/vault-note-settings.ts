import { eq } from "drizzle-orm";
import { normalizeVaultPath } from "@sync-hub/protocol";
import { getDb } from "../db";
import { vaultNoteSettings } from "../schema";
import { dailyNotePath, defaultNotesConfig, markdownPath, type NotesConfig } from "./note-tools";

function settingsGroup(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid note settings");
  return value as Record<string, unknown>;
}

function text(value: unknown, field: string, maxLength: number) {
  if (typeof value !== "string" || value.length > maxLength || /[\u0000-\u001f]/.test(value)) {
    throw new Error(`Invalid ${field}`);
  }
  return value.trim();
}

function folder(value: unknown, field: string, root = "") {
  const path = text(value, field, 512);
  return path === "/" ? root : path && normalizeVaultPath(path.replace(/\/+$/, ""));
}

export function parseVaultNoteSettings(input: unknown): NotesConfig {
  const value = settingsGroup(input);
  const daily = settingsGroup(value.dailyNotes);
  const templates = settingsGroup(value.templates);
  const template = text(daily.template, "daily note template", 512);
  const config = {
    dailyNotes: {
      folder: folder(daily.folder, "daily notes folder"),
      format: text(daily.format, "daily note date format", 128),
      template: template && markdownPath(normalizeVaultPath(template)),
    },
    templates: {
      folder: folder(templates.folder, "templates folder", "/"),
      dateFormat: text(templates.dateFormat, "template date format", 128),
      timeFormat: text(templates.timeFormat, "template time format", 128),
    },
  };
  try {
    dailyNotePath(config.dailyNotes, new Date(), "en");
  } catch {
    throw new Error("The daily note date format must produce a valid vault-relative path");
  }
  return config;
}

export async function loadVaultNoteSettings(vaultId: string): Promise<NotesConfig> {
  const [row] = await getDb().select({ settings: vaultNoteSettings.settings }).from(vaultNoteSettings)
    .where(eq(vaultNoteSettings.vaultId, vaultId));
  return row?.settings ?? defaultNotesConfig;
}

export async function saveVaultNoteSettings(vaultId: string, settings: NotesConfig) {
  await getDb().insert(vaultNoteSettings).values({ vaultId, settings })
    .onConflictDoUpdate({ target: vaultNoteSettings.vaultId, set: { settings } });
  return settings;
}
