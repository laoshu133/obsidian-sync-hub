import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { accountRoles } from "./roles.js";
import type { ObsidianConfig, ObsidianConfigFile } from "@sync-hub/protocol";

export const accountRole = pgEnum("account_role", accountRoles);

export const users = pgTable("users", {
  username: text("username").primaryKey(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name"),
  role: accountRole("role").default("guest").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const siteSetup = pgTable("site_setup", {
  singleton: boolean("singleton").primaryKey().default(true),
  initialized: boolean("initialized").notNull().default(false),
}, (table) => [check("site_setup_singleton", sql`${table.singleton}`)]);

export const roleChanges = pgTable("role_changes", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  actor: text("actor").notNull(),
  username: text("username").notNull(),
  previousRole: accountRole("previous_role").notNull(),
  newRole: accountRole("new_role").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  username: text("username").notNull().references(() => users.username, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const vaults = pgTable("vaults", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerUsername: text("owner_username").notNull().references(() => users.username),
  name: text("name").notNull(),
  nextCursor: bigint("next_cursor", { mode: "number" }).default(1).notNull(),
  retentionDays: integer("retention_days").default(30).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [uniqueIndex("vault_owner_name").on(table.ownerUsername, table.name)]);

export const vaultNoteSettings = pgTable("vault_note_settings", {
  vaultId: uuid("vault_id").primaryKey().references(() => vaults.id, { onDelete: "cascade" }),
  settings: jsonb("settings").notNull(),
});

export const vaultObsidianConfigs = pgTable("vault_obsidian_configs", {
  vaultId: uuid("vault_id").notNull().references(() => vaults.id, { onDelete: "cascade" }),
  file: text("file").$type<ObsidianConfigFile>().notNull(),
  content: jsonb("content").$type<ObsidianConfig>(),
  modifiedAt: bigint("modified_at", { mode: "number" }).notNull(),
}, (table) => [primaryKey({ columns: [table.vaultId, table.file] })]);

export const apiKeys = pgTable("api_keys", {
  prefix: text("prefix").primaryKey(),
  username: text("username").notNull().references(() => users.username, { onDelete: "cascade" }),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const apiKeyVaults = pgTable("api_key_vaults", {
  keyPrefix: text("key_prefix").notNull().references(() => apiKeys.prefix, { onDelete: "cascade" }),
  vaultId: uuid("vault_id").notNull().references(() => vaults.id, { onDelete: "cascade" }),
}, (table) => [
  primaryKey({ columns: [table.keyPrefix, table.vaultId] }),
  index("api_key_vaults_vault").on(table.vaultId),
]);

export const syncEvents = pgTable("sync_events", {
  cursor: bigint("cursor", { mode: "number" }).notNull(),
  vaultId: uuid("vault_id").notNull().references(() => vaults.id, { onDelete: "cascade" }),
  eventId: text("event_id").notNull(),
  deviceId: text("device_id").notNull(),
  operation: text("operation").notNull(),
  path: text("path").notNull(),
  oldPath: text("old_path"),
  kind: text("kind"),
  payload: text("payload"),
  size: integer("size"),
  mtime: bigint("mtime", { mode: "number" }),
  initialize: integer("initialize").default(0).notNull(),
  sequence: integer("sequence").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("sync_event_id").on(table.vaultId, table.eventId),
  index("sync_events_vault_path_cursor").on(table.vaultId, table.path, table.cursor),
  index("sync_events_vault_rename_source_cursor").on(table.vaultId, table.oldPath, table.cursor)
    .where(sql`${table.operation} = 'rename'`),
  primaryKey({ columns: [table.vaultId, table.cursor] }),
]);

export const vaultDocumentStates = pgTable("vault_document_states", {
  vaultId: uuid("vault_id").notNull().references(() => vaults.id, { onDelete: "cascade" }),
  path: text("path").notNull(),
  loroSnapshot: text("loro_snapshot").notNull(),
  pendingUpdates: text("pending_updates"),
  firstTextPayload: text("first_text_payload"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.vaultId, table.path] }),
]);

export const snapshots = pgTable("snapshots", {
  vaultId: uuid("vault_id").notNull().references(() => vaults.id, { onDelete: "cascade" }),
  version: text("version").notNull(),
  path: text("path").notNull(),
  content: text("content"),
  blobHash: text("blob_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.vaultId, table.version] }),
  index("snapshot_vault_path").on(table.vaultId, table.path),
  index("snapshots_vault_created_at").on(table.vaultId, table.createdAt),
]);

export const blobs = pgTable("blobs", {
  hash: text("hash").primaryKey(),
  content: text("content").notNull(),
  size: integer("size").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const trashDismissals = pgTable("vault_trash_dismissals", {
  vaultId: uuid("vault_id").notNull().references(() => vaults.id, { onDelete: "cascade" }),
  eventId: text("event_id").notNull(),
}, (table) => [
  primaryKey({ columns: [table.vaultId, table.eventId] }),
]);

export const vaultShortcuts = pgTable("vault_shortcuts", {
  vaultId: uuid("vault_id").notNull().references(() => vaults.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["bookmark", "link"] }).notNull(),
  id: text("id").notNull(),
  path: text("path").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.vaultId, table.kind, table.id] }),
  index("vault_shortcuts_path").on(table.vaultId, table.path),
]);
