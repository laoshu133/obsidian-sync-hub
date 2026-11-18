# Web workspace design

## Position

The web application is a lightweight, browser-native companion for an Obsidian vault. It is not a hosted copy of the Obsidian desktop application. Obsidita informs the workspace interaction and Markdown conventions; Sync Hub retains its own Loro event protocol and synchronization model.

## Reuse and boundaries

- Reuse interaction patterns: file tree, reading/source modes, wikilinks, global search, frontmatter-aware editing, attachments, and recovery.
- Use CodeMirror 6 for text editing, React Markdown with GFM for reading, and shadcn/ui primitives for the application interface.
- Do not reuse GitHub/Dropbox synchronization, server-side vault-directory writes, or whole-file overwrite saves.
- Web reads and writes use the same vault event history and Loro documents as the plugin. A save produces a new delta and history snapshot.
- Attachments remain content-addressed blobs. No second storage system is introduced.

## Initial workspace

1. Tree and list navigation for vault files, including hidden Obsidian configuration when not excluded.
2. Filename filtering and full-text content search with a selected result.
3. Reading and source modes, Markdown tables, links, checkboxes, and code blocks.
4. Save status, attachment upload, version history, and restoration.
5. Responsive desktop split view and mobile navigation drawer.

The CodeMirror editor vendors Obsidita's live-preview decorations, editable tables, Markdown pairing, and wikilink completion behind Sync Hub adapters. See `docs/obsidita-reuse.md` for provenance and the upstream license gap.

Edits synchronize automatically. There is no manual save button. The toolbar reports the last synchronized update or the current offline/error state. Notes can be created and deleted from the file pane; deletion is confirmed and produces a normal sync event with recoverable history.

Later: wikilink-aware rename, template/daily-note actions, properties editor, and richer Canvas viewing. Third-party Obsidian plugins are not executable in the web application.

## Vault identity

Each vault is identified by `username/vaultname`, similar to a GitHub repository. Usernames are globally unique and lowercase. Vault names preserve case to match existing local directories, and are unique within the account with case-sensitive comparison. Both use ASCII letters, numbers, and single hyphens. The web route is `/:username/:vaultname`, and the plugin and synchronization APIs use the same key. Deleting and recreating a vault starts a new event history; renaming is not implicit.

## Interface

Use shadcn/ui with Tailwind CSS, Radix accessibility primitives, and Lucide icons. The workspace is quiet and information-dense: navigation sidebar, file pane, editor, and contextual tools. Cards are used only for repeated vault items, dialogs, and framed tools, not for every page section.

## Quality gates

- Verify text load/save and remote convergence with real Loro events.
- Verify search, reading/source modes, upload, history, and mobile navigation.
- Check keyboard accessibility, loading/error/empty states, and no horizontal overflow.
- Preserve the plugin's offline outbox and server authentication behavior.
