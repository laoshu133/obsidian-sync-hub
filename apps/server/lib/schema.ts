import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { accountRoles } from "./roles.js";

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
  fullName: text("full_name").primaryKey(),
  ownerUsername: text("owner_username").notNull().references(() => users.username),
  name: text("name").notNull(),
  nextCursor: bigint("next_cursor", { mode: "number" }).default(1).notNull(),
  retentionDays: integer("retention_days").default(30).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const apiKeys = pgTable("api_keys", {
  prefix: text("prefix").primaryKey(),
  username: text("username").notNull().references(() => users.username, { onDelete: "cascade" }),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull(),
  vaultName: text("vault_name").notNull().references(() => vaults.fullName, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const syncEvents = pgTable("sync_events", {
  cursor: bigint("cursor", { mode: "number" }).notNull(),
  vaultName: text("vault_name").notNull().references(() => vaults.fullName, { onDelete: "cascade" }),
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
  uniqueIndex("sync_event_id").on(table.vaultName, table.eventId),
  primaryKey({ columns: [table.vaultName, table.cursor] }),
]);

export const snapshots = pgTable("snapshots", {
  vaultName: text("vault_name").notNull().references(() => vaults.fullName, { onDelete: "cascade" }),
  version: text("version").notNull(),
  path: text("path").notNull(),
  content: text("content"),
  blobHash: text("blob_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.vaultName, table.version] }),
  index("snapshot_vault_path").on(table.vaultName, table.path),
]);

export const blobs = pgTable("blobs", {
  hash: text("hash").primaryKey(),
  content: text("content").notNull(),
  size: integer("size").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const trashDismissals = pgTable("vault_trash_dismissals", {
  vaultName: text("vault_name").notNull().references(() => vaults.fullName, { onDelete: "cascade" }),
  eventId: text("event_id").notNull(),
}, (table) => [
  primaryKey({ columns: [table.vaultName, table.eventId] }),
]);

export const vaultShortcuts = pgTable("vault_shortcuts", {
  vaultName: text("vault_name").notNull().references(() => vaults.fullName, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["bookmark", "link"] }).notNull(),
  id: text("id").notNull(),
  path: text("path").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.vaultName, table.kind, table.id] }),
  index("vault_shortcuts_path").on(table.vaultName, table.path),
]);
