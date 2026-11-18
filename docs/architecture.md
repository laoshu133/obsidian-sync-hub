# Obsidian Sync Hub architecture

## Product

Obsidian Sync Hub provides local-first sync and web editing for Obsidian vaults. It is not an Obsidian desktop streaming container and does not require a long-lived connection for correctness.

## Components

- `apps/plugin`: cross-platform Obsidian adapter, vault events, editor events, durable outbox, and filesystem reconciliation.
- `apps/server`: Next.js App Router, HTTP APIs, management UI, web editor, PostgreSQL persistence, and optional WebSocket acceleration.
- `packages/core`: Loro documents, full-state-to-increment reconciliation, local snapshots, and outbox.
- `packages/protocol`: versioned event contracts, normalized path handling, portable hashing, and binary encoding.

## Resource model

A normalized, NFC Unicode vault-relative path is the primary key. A recognized rename retains the Loro document; an unrecognized move is a delete plus create. Concurrent text creation uses a server-confirmed initial update as the common base. Subsequent text edits are Loro updates. Binary content is stored separately by SHA-256.

The first synchronization for an existing vault must be a pull before the initial local scan. New files may upload immediately. Never combine independent full-document inserts as a substitute for a common CRDT base.

## Capture and application

The plugin consumes CodeMirror editor changes for active notes and vault `create`, `modify`, `rename`, and `delete` events for all files. Per-file work is serialized; unrelated files may be processed concurrently. Repeated file events are debounced and deduplicated by content hash.

Desktop startup and foreground reconciliation will supplement Obsidian events to catch external writes. Mobile avoids periodic scans; explicit consistency checks remain available. Remote writes are marked by expected content and path to prevent event loops. Active-editor reconciliation must save/coordinate unsaved text before applying remote content.

## Transport

Every mutation is persisted to the outbox before network delivery. The exchange endpoint accepts at most 100 events with stable event IDs and returns newly committed events after a monotonically increasing vault cursor. Vaults use `username/vaultname` as their primary identity. A lost response is retried safely. Large binary data has separate HTTP endpoints.

HTTP works alone. WebSocket notifies active clients of new events and serves pull requests over the same protocol. Clients can upgrade during frequent editing and fall back to adaptive HTTP polling on disconnect, backgrounding, or power-saving mode. Mobile background execution is not guaranteed.

## Authentication

The web application uses username/password and revocable HTTP-only sessions. Plugins use vault-scoped API keys directly. Only API key hashes are stored. Revocation and expiry are enforced for HTTP and WebSocket.

## Recovery

Every committed content event creates a historical snapshot. Snapshots have a configurable retention period. Restoration is a new normal sync event, not a database rewrite. Deletes remain represented in the event log; user-facing trash and restore views are built on snapshots.

## Before production

Implement ignore-rule evaluation, device startup reconciliation, bounded work scheduling, binary idle snapshots, and the full history/trash UI. Add deterministic multi-client tests for simultaneous creation, rename/edit, delete/edit, atomic file replacement, offline transitions, retry after timeout, process termination, and mobile foregrounding. Run real desktop and mobile Obsidian E2E tests before recommending it for a primary vault.
