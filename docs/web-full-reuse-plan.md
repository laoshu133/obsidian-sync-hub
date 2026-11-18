# Obsidita frontend integration plan

Status: the complete `MainLayout` workspace is integrated. Sync Hub adapters replace Obsidita's storage, authentication, and GitHub synchronization. Features without a Sync Hub backend (Git history UI, trash restore, folder ZIP export, AI, and server settings) remain disabled.

## Current diagnosis

- Vault home currently opens the first file because there is no document URL state. This is being replaced by `/:username/:vaultname/*path`, with history navigation and refresh restoration.
- Repeated note content exists in stored Loro events, not merely in the DOM. The plugin has historically re-exported an existing local document as an initialization event during startup. Duplicate suppression and pull-before-reconcile must be verified with event counts and actual file content.
- The API key was replaced and verified. New local notes, repeated local edits, web edits, and web-created notes all reach the opposite client with an empty plugin outbox.
- The old custom editor is no longer rendered. Obsidita supplies the tabs, file tree, editor, reading view, search panel, media viewers, and shared store; Sync Hub owns the API and realtime adapters.

## Obsidita frontend analysis

The inspected repository contains 78 frontend files, approximately 828 KB, and a cohesive architecture:

- Zustand store: document tabs, active path, dirty state, file tree, preferences, UI state, and conflicts.
- MainLayout: consistent editor/reader/media rendering, breadcrumbs, sidebar, status, and responsive behavior.
- Editor: CodeMirror state, live preview, autosave scheduling, external update handling, image upload, properties, and cursor/history preservation.
- ReadingView: markdown-it rendering, wikilinks, embeds, tasks, callouts, syntax highlighting, Mermaid, and properties.
- FileExplorer and file actions: tree virtualization, context menus, create/rename/move/copy/delete, drag/drop, and mobile interactions.
- Shared helpers: paths, attachment resolution, wikilinks, frontmatter, image upload, and note loading.

The complete frontend depends on those pieces working together. Reusing only `livePreview.ts` and adding a separate ReactMarkdown reader leaves two different interaction and rendering models.

## Proposed implementation

### 1. Vendor a coherent frontend module

Import the required frontend as a coherent module, not isolated editor snippets. Keep its directory layout, component names, styles, and behavior where practical. Maintain an explicit source revision and provenance file.

### 2. Add an adapter boundary

Implement Sync Hub's `filesApi`, search, attachment, note-loading, and sync-notification interfaces. Preserve Obsidita's store and component contracts. Replace server-specific authentication and GitHub/Dropbox synchronization with Sync Hub implementations.

### 3. Connect synchronization once

All editor and reader mutations call the same Sync Hub scheduler. A content change produces a Loro delta; remote events update the active document through the same store and external-change path. No second autosave implementation or competing file-write path.

### 4. Preserve document identity and URLs

The active document is represented in the URL. Tab state follows the active path. Reloading restores the same file. Vault home remains empty until a file is selected.

### 5. Complete file operations and media

Use the full tree and file action flows for create, rename, move, copy, delete, and new-tab opening. Images, PDF, audio, and video open in the current tab without downloading. Existing Sync Hub history and deletion events remain authoritative.

### 6. Small connection changes

Remove the plugin's account-connect flow. Retain only server URL, `username/vaultname`, and API key. Add one-click copy to the API key reveal page with success/failure feedback; keep the key HTTP-only until that explicit reveal and do not add it to URLs.

## Verification plan

- Record document content and event count before/after plugin reload, repeated saves, offline retry, and tab switching. No duplicate content or unnecessary event growth.
- Verify valid API key sync in both directions, plus revoked/expired key behavior.
- Verify document URL refresh/history, tree actions, editor/reader parity, media tabs, mobile drawer, and no horizontal overflow.
- Run production build and real Compose integration before considering the work complete.

## Licensing decision required before publishing

The inspected upstream README declares MIT, but the repository has no LICENSE file and GitHub reports no license. Obtain an explicit license grant or replace the copied code before public release. This is a release blocker, not a technical implementation detail.
