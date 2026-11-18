# Final acceptance checklist

Local server: http://localhost:3001. Use the `obsidian-sync-hub-test` vault, not a production vault.

## 1. Account and API keys

- Sign in with `xiaomi / 133`.
- Open the existing `xiaomi/obsidian-sync-hub-test` vault.
- Use the API keys link in the shell. The management page must retain its normal light background, spacing, and font size.
- Generate a key with a recognizable device name. The URL must remain `http://localhost:3001/keys`.
- The full key must appear in the current page. Copy it, verify the feedback, and dismiss it. Dismissing hides it immediately and it does not reappear after reloading.
- Vault, Guide, and API keys links must stay on port 3001. Directly visiting `/keys/reveal` must return 404.

## 2. Plugin setup and first synchronization

- In Obsidian, run `Reload app without saving` or disable/enable Sync Hub before changing its configured vault. The current implementation intentionally requires a reload after changing `username/vaultname`.
- Set server URL to `http://localhost:3001`, vault to `xiaomi/obsidian-sync-hub-test`, and paste the new API key.
- Wait for `Sync Hub: synced`. Check the status bar and sync log for an empty pending queue and no repeated HTTP errors.
- Compare note names, nested folders, text, and attachments between Obsidian and the web. Existing text must not be duplicated after the first sync or plugin reload.

## 3. Two-way editing

- Create `acceptance-check.md` in Obsidian with unique text. Confirm it appears in the web without manually saving.
- Edit it in the web editor. Confirm automatic update status and the change arriving in Obsidian, normally within a few seconds.
- Edit the same note again in Obsidian. Confirm the web editor updates without duplicating its previous content.
- Reload the web page and plugin. The same content and URL must remain, with no repeated initialization upload.
- Delete `acceptance-check.md` from the web file tree. Confirm it disappears from Obsidian. Retained history is separate from a trash/restore UI.

## 4. Web workspace

- Open Markdown, an image, and other available media in tabs. They must render inside the workspace rather than opening a new page or immediately downloading.
- Switch editing and reading views, then refresh a document URL. The current document and tab must be restored.
- Use the file-tree context menu for new tab, copy, rename, move, and delete. Verify the operation on both clients.
- Search for text and open a result.
- Resize the browser or use a phone-sized viewport. Text must remain readable, with no unintended horizontal page overflow or dark management-page styling.
- Open a note's version history and confirm that snapshot contents can be inspected. Restoring is a new synchronized edit.

## 5. Plugin log and connection resilience

- Run `Obsidian Sync Hub: Open sync log` twice. One panel must be reused, not duplicated.
- Run manual sync and inspect success information. `Errors only` filters failures; the clear button empties the current session log.
- Disconnect networking, edit a note, then reconnect. Confirm the outbox eventually synchronizes without losing or duplicating the edit.
- Watch the log after a WebSocket interruption. A single disconnect should produce a single error; recovery is recorded only after the connection remains healthy. HTTP synchronization remains the correctness fallback.
- Revoke the test API key and verify synchronization is rejected. Generate another key for subsequent testing.

## Required before production use

- Repeat concurrent editing on two real Obsidian devices, including same-path creation and rename/edit overlap.
- Test long offline periods, process termination while writes are queued, external application bulk edits, and real iOS/Android Obsidian clients.
- Verify snapshot retention expiry and delete/restore behavior against disposable data.
- Obtain explicit upstream permission or replacement licensing for the vendored Obsidita code before publishing it.
- Upgrade Next.js to a security-supported release and rerun the complete acceptance checklist. The current build warns about a known vulnerability.

## Automated checks

- `pnpm typecheck`
- `pnpm test`: 16 tests pass.
- `pnpm build`: production compilation succeeds after the Next.js security reminder; the security upgrade is still required.
