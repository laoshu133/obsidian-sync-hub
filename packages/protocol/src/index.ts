export const PROTOCOL_VERSION = 2;
export const MAX_BATCH_EVENTS = 100;
export const MAX_EVENT_BYTES = 4 * 1024 * 1024;

export type FileKind = "text" | "binary";
export type SyncOperation = "upsert" | "rename" | "delete";

export * from "./bytes.js";
export * from "./ignore.js";

export interface SyncEvent {
  eventId: string;
  deviceId: string;
  sequence: number;
  operation: SyncOperation;
  path: string;
  oldPath?: string;
  kind?: FileKind;
  payload?: string;
  size?: number;
  mtime?: number;
  initialize?: boolean;
}

export interface ExchangeRequest {
  vault: string;
  deviceId: string;
  cursor: number;
  cursorEventId?: string;
  expectEmpty?: boolean;
  realtimeConnected?: boolean;
  events: SyncEvent[];
}

export interface StoredSyncEvent extends SyncEvent { cursor: number; createdAt: string }
export interface ExchangeResponse {
  accepted: string[];
  duplicate: string[];
  cursor: number;
  cursorEventId?: string;
  events: StoredSyncEvent[];
  hasMore: boolean;
  pollAfterMs: number;
}

const NAME = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const VAULT_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;

export function normalizeName(value: string, kind: "username" | "vault"): string {
  const normalized = kind === "username" ? value.trim().toLowerCase() : value.trim();
  const maxLength = kind === "username" ? 39 : 64;
  const pattern = kind === "username" ? NAME : VAULT_NAME;
  if (normalized.length > maxLength || !pattern.test(normalized) || normalized.includes("--")) throw new Error(`${kind === "username" ? "Username must use lowercase" : "Vault name must use"} letters, numbers, and single hyphens`);
  return normalized;
}

export function normalizeVaultName(value: string): string {
  const [username, vault, extra] = value.split("/");
  if (!username || !vault || extra !== undefined) throw new Error("Use username/vaultname");
  return `${normalizeName(username, "username")}/${normalizeName(vault, "vault")}`;
}

export function normalizeVaultPath(path: string): string {
  const value = path.replaceAll("\\", "/").normalize("NFC").replace(/^\.\//, "");
  const segments = value.split("/");
  if (!value || value.startsWith("/") || value.includes("\0") || segments.some((part) => !part || part === "." || part === "..")) throw new Error("Invalid vault path");
  return segments.join("/");
}

export async function hashContent(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function isTextPath(path: string): boolean {
  return /\.(md|markdown|json|canvas|css|js|ts|txt|yaml|yml|csv|svg)$/i.test(path);
}

export { configObject, obsidianConfigFiles, projectObsidianConfig } from "./obsidian-config.js";
export type { ObsidianConfig, ObsidianConfigFile, ObsidianConfigs } from "./obsidian-config.js";
