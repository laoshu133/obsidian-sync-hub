# Obsidita editor reuse

Source reviewed at `loft17/Obsidita` commit `8aebef437ba0cc45cf378a42f7f5e1ae4a017b5a` (`main`, inspected 2026-11-04).

The vendored editor layer reuses Obsidita's CodeMirror live preview, Markdown highlighting, editable tables, bracket pairing, wikilink completion, and attachment conventions. Its global store and API calls are replaced with Sync Hub's vault-scoped interfaces.

Sync Hub does not reuse Obsidita's Express backend, filesystem writes, GitHub/Dropbox sync, authentication, or whole-file conflict handling. Web edits produce Loro deltas through the Sync Hub event API; plugin and web clients consume the same event stream.

## License note

The upstream README declares MIT, but the inspected repository has no LICENSE file and GitHub's license metadata is empty. Before publishing copied code, obtain an explicit upstream license grant or replace the vendored code with a clean-room implementation. This repository must not present that missing license as verified.

## Synchronization invariants

- Local edits update the editor immediately and schedule synchronization automatically.
- Remote edits are merged by Loro, then applied as non-undoable editor changes while preserving cursor and scroll where possible.
- A slow request must not overwrite a newer local edit. Saves are serialized per path and compared with the latest editor state.
- Attachments use content hashes and authenticated Sync Hub blob APIs.
- No manual save action is required. The interface reports syncing, synced, offline, and failed states.
