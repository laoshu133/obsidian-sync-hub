import { and, eq, sql } from "drizzle-orm";
import { LoroDoc } from "loro-crdt";
import { decodeBase64, encodeBase64, type SyncEvent } from "@sync-hub/protocol";
import { vaultDocumentStates } from "./schema.js";
import type { VaultTransaction } from "./sync.js";
import { loadFileHistoryBefore, loadTextDocument } from "./vault-history.js";

type DocumentState = { doc: LoroDoc; firstTextPayload: string | null };

function emptyState(): DocumentState {
  return { doc: new LoroDoc(), firstTextPayload: null };
}

// Instantiated under the same Vault lock used to append the event log.
export class DocumentStates {
  private readonly documents = new Map<string, DocumentState>();
  private readonly changed = new Set<string>();

  constructor(private readonly tx: VaultTransaction, private readonly vaultId: string) {}

  private async load(path: string, cursor: number): Promise<DocumentState> {
    const cached = this.documents.get(path);
    if (cached) return cached;
    const [row] = await this.tx.select().from(vaultDocumentStates)
      .where(and(eq(vaultDocumentStates.vaultId, this.vaultId), eq(vaultDocumentStates.path, path))).limit(1);
    let state: DocumentState;
    if (row) {
      const doc = LoroDoc.fromSnapshot(decodeBase64(row.loroSnapshot));
      if (row.pendingUpdates) doc.import(decodeBase64(row.pendingUpdates));
      state = { doc, firstTextPayload: row.firstTextPayload };
    } else {
      const history = await loadFileHistoryBefore(this.tx, this.vaultId, path, cursor);
      const first = history.find((event) => event.operation === "upsert" && event.kind === "text");
      state = { doc: loadTextDocument(history), firstTextPayload: first ? first.payload ?? "" : null };
    }
    this.documents.set(path, state);
    return state;
  }

  async initialPayload(path: string, cursor: number) {
    return (await this.load(path, cursor)).firstTextPayload;
  }

  async apply(event: SyncEvent, cursor: number, payload: string | undefined) {
    const { path, oldPath, operation, kind } = event;
    const isRename = operation === "rename" && oldPath;
    const hasText = kind === "text" && Boolean(payload);
    // Deletion hides the current file. Its Loro lineage and initializer still
    // apply if a later event recreates it at the same path.
    if (!isRename && !hasText && !(operation === "upsert" && kind === "text")) return;

    let state: DocumentState;
    if (isRename) {
      // An outgoing rename ends the source lineage. The destination replaces
      // any previous lineage, even when the destination already existed.
      state = oldPath === path ? emptyState() : await this.load(oldPath, cursor);
      this.documents.set(oldPath, oldPath === path ? state : emptyState());
      this.changed.add(oldPath);
      this.documents.set(path, state);
    } else {
      state = await this.load(path, cursor);
    }
    this.changed.add(path);

    if (operation === "upsert" && kind === "text" && state.firstTextPayload === null) {
      state.firstTextPayload = payload ?? "";
    }
    if (kind === "text" && payload) {
      if (!isRename || oldPath !== path) state.doc.import(decodeBase64(payload));
      return state.doc.getText("content").toString();
    }
  }

  async flush() {
    if (!this.changed.size) return;
    const rows = [...this.changed].map((path) => {
      const { doc, firstTextPayload } = this.documents.get(path)!;
      const loroSnapshot = encodeBase64(doc.export({ mode: "snapshot" }));
      // Loro snapshots omit updates whose causal dependencies have not arrived.
      const pending = doc.exportPendingUpdates();
      return { vaultId: this.vaultId, path, loroSnapshot, firstTextPayload, pendingUpdates: pending ? encodeBase64(pending) : null };
    });
    await this.tx.insert(vaultDocumentStates).values(rows).onConflictDoUpdate({
      target: [vaultDocumentStates.vaultId, vaultDocumentStates.path],
      set: {
        loroSnapshot: sql`excluded.loro_snapshot`,
        pendingUpdates: sql`excluded.pending_updates`,
        firstTextPayload: sql`excluded.first_text_payload`,
        updatedAt: sql`now()`,
      },
    });
  }
}
