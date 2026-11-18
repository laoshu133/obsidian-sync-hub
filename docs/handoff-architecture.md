# Obsidian Sync Hub: architecture handoff

Original handoff, 2026-11-19. Follow-up evidence is recorded in [final-acceptance.md](final-acceptance.md).

## Mission

Take ownership of this repository. First perform a coherent architecture refactor across the application foundation, product features, and UI. Then implement and verify the requirements below. Do not add more CSS patches to the current mixed layouts. Present a clear design before substantial edits, then implement it end to end, deploy locally, test with a real browser, and report commits, verification evidence, and remaining risks.

The user explicitly asked for this handoff. Do not spawn additional agents. Do not reset, discard, or overwrite the current uncommitted UI work blindly. Read it, understand the failures, and replace it as part of the refactor when appropriate. The existing sync data and local Obsidian test vault must not be destroyed.

## Product direction

Obsidian Sync Hub is a self-hosted, local-first Obsidian sync plugin plus a web workspace. Use Loro for text merging. HTTP cursor exchange and durable outbox are the correctness baseline; WebSocket only accelerates synchronization. Keep deployment simple with Docker Compose. Support multiple users and vaults, using `username/vaultname` identity, with usernames lowercase and vault names case-preserving. Server may read vault content; protection is account authentication and private deployment.

## Required product functionality

- Plugin supports desktop and mobile, whole-vault synchronization with configurable exclusions. External file modifications are important; desktop scanning must supplement events without duplicate initialization. Mobile avoids unnecessary periodic scanning.
- Automatic text merging with path identity. Recognized renames retain history; unrecognized moves become delete+create. Attachments use content hashes.
- Web uses Obsidita's complete workspace/editor approach, not an unrelated editor. Markdown edit/read, tabs, file tree, search, file actions, media preview, and real-time editing with Obsidian must share the same synchronization API.
- Web has no manual save button; show recent synchronization state. Web create/edit/delete must reach Obsidian and vice versa without repeated content or event loops.
- API keys only for plugin authentication. Key generation stays on the current page, has copy/dismiss actions, is only displayed once, and is hashed at rest. HTTP-only session cookies must survive refresh on `http://172.16.33.3:3001/`; HTTPS must use Secure cookies.
- Enforce ownership for vault reads, key generation, and revocation. Do not expose secrets in URLs, committed files, or long-term storage. Registration is disabled by default; the local test account is `xiaomi`. Keep registration, onboarding, first vault, and first key flows explicit and secure.
- Plugin has a sync log command/panel with real-time success/failure information, error-only filtering, a 200-entry in-memory cap, and deduplicated disconnect/recovery messages.

## Exact UI requirements from the user

Use one coherent `MainLayout` framework for the application. Do not create parallel management shells.

- Left primary navigation: SVG logo at the top, linked to the project welcome page. Navigation below stays consistent with the opened vault. Top and bottom groups are aligned and do not move between pages.
- Navigation bottom has only one gear icon. It opens a settings page, not a user avatar menu.
- Settings contains second-level navigation for account information (including sign-out), API keys, and connection guide, with room for future settings modules.
- If no vault is selected and the account has exactly one vault, open it automatically. With zero or multiple vaults, present an in-page welcome/selection experience. Do not force an unrelated first document and do not open a new window.
- Vault list, API keys, account/settings, and guide must all share the same visual framework, dark theme, spacing, typography, and responsive behavior as the editor. There should be no abrupt transition between management pages and vault pages.
- Current browser feedback is that the layout is still unacceptable. Start from a clean structural solution instead of adding overrides on top of `hub-*`, `management-*`, and Tailwind utilities. Make explicit layout and component ownership decisions. Mobile must not show narrow or clipped forms, text broken one character per line, phantom sidebar offsets, or mismatched navigation.

## Architecture concerns to address first

- Current MainLayout mixes editor, management modules, and repeated hooks. Separate the app shell, vault editor, and settings modules without duplicating Ribbon/navigation.
- Current CSS combines Tailwind, shadcn, global rules, and scoped Obsidita styles with conflicting flex/padding behavior. Remove obsolete shells and define a consistent style boundary and responsive layout system.
- Vault selection should be an explicit application state, not inferred from the last editor tab or browser history.
- Synchronization invariants must remain intact. Do not simplify by removing CRDT behavior, the durable outbox, or proper rename chains.
- Check security throughout: cookie transport, account/vault authorization, key reveal lifecycle, register defaults, and untrusted input.
- The vendored Obsidita code has a license gap: README says MIT but no LICENSE file was present. Do not publish copied code until explicit permission or replacement licensing is resolved.
- Next.js build warns of a known security vulnerability. Schedule a safe upgrade with regression testing, without mixing it accidentally into unrelated changes.

## Local environment

- Repository: `/Users/xiaomi/works/obsidian-loro-sync`.
- Service: `http://172.16.33.3:3001/` (same app also listens on localhost:3001).
- Current containers: `obsidian-sync-hub-app-1`, `obsidian-sync-hub-db-1`.
- Docker command must be `/usr/local/bin/docker`. Docker Compose is unavailable in the current CLI; equivalent `docker run`/`network` commands were used.
- The local server uses `BOOTSTRAP_USERNAME=xiaomi` and `ALLOW_REGISTRATION=false`.
- Obsidian test vault command: `obsidian vault=obsidian-sync-hub-test ...`.
- Prior validation: 16 unit tests, type checks, production builds passed. These do not prove the UI is correct.
- The latest uncommitted changes add a settings page, SVG logo, settings navigation, and CSS changes. Review before editing. Current screenshots/measurements still show narrow or offset management content at 390px; do not report them as accepted.
- Existing commits are modular. Make focused commits for the refactor, with a clean tree and no secrets/build artifacts.

## Acceptance to perform

- Real browser desktop and 390px mobile checks with screenshots and actual dimensions: logo top alignment, gear bottom alignment, full-width readable management content, no unexpected sidebar/overflow, and consistent typography.
- Login via the LAN HTTP address, refresh persistence, sign-out.
- Zero, one, and multiple vault home behavior.
- First vault creation, settings second-level navigation, API key generation/copy/dismiss/revoke.
- Obsidian and web create/edit/rename/delete, first sync, repeated reload, and no duplicate content. Attachments open within tabs.
- Sync log, offline retry, WebSocket reconnect/fallback, and revoked-key failure.
- Run all tests/type checks/builds and provide a concise final acceptance checklist with evidence, known limitations, and next steps.
