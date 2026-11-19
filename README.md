# Obsidian Sync Hub

Self-hosted, local-first synchronization and web editing for Obsidian vaults.

## Scope

- One TypeScript monorepo for the Obsidian desktop/mobile plugin, Next.js server, and shared Loro logic.
- Whole-vault synchronization with path-based identity and configurable exclusion rules.
- Text CRDT merging, content-addressed attachments, durable outbox, and HTTP cursor exchange.
- On-demand WebSocket acceleration with HTTP fallback.
- Multi-user server foundation, `username/vaultname` identity, vault-scoped API keys, history snapshots, and retention.
- Web vault browsing, full-text search, Markdown editing/preview, and attachments.

This is an early development version. Do not use it as the only copy of a production vault yet.

## Run

```sh
cp .env.example .env
# Set a strong BOOTSTRAP_PASSWORD and database credentials.
docker compose up -d --build
```

Open `http://localhost:3000`, sign in using `BOOTSTRAP_USERNAME` and `BOOTSTRAP_PASSWORD`, create a vault, then generate and copy a vault-scoped API key. The plugin connects with that API key plus `username/vaultname`; the account-connection flow has been removed.

## Develop

Start a PostgreSQL server and create a development database. Set `DATABASE_URL`, `BOOTSTRAP_USERNAME`, and `BOOTSTRAP_PASSWORD` in `apps/server/.env.local`. Set `PORT=3002` there if port 3000 is already in use. The application applies migrations when it starts.

```sh
pnpm install
npm run dev
```

Run `pnpm typecheck`, `pnpm test`, and `pnpm build` to check changes.

The plugin build produces `apps/plugin/main.js`. Install it alongside `manifest.json` and `styles.css` in a test vault's `.obsidian/plugins/obsidian-sync-hub/` directory.

Run **Obsidian Sync Hub: Open sync log** from the Obsidian command palette to view sync results and failures. Select **Errors only** to filter the panel or use **Clear all log entries** to empty it. It keeps the latest 200 entries for the current plugin session.

## Architecture

See [docs/architecture.md](docs/architecture.md). The synchronization protocol is versioned and shared by all clients. The server accepts only idempotent, authenticated events. Text initialization is coordinated by the server to give concurrent editors a common base before CRDT deltas are merged.

## Validation status

- TypeScript checks, production builds, and 15 unit tests pass.
- Verified against a local Obsidian test vault: first upload, external CLI edits, Web-to-Obsidian editing, binary upload/download hash integrity, renames, and API key revocation.
- Web vault layout has been checked at desktop and 390px mobile browser widths.
- Docker Compose is the supported deployment target. The local host build is also available when container build resources are constrained.
- Real mobile devices, multi-device concurrent editing, delete/restore, retention, and long-running offline recovery still need integration validation before a production release.
