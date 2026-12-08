import { LoroDoc, VersionVector } from "./runtime.js";
import type { SyncEvent } from "@sync-hub/protocol";
import { decodeBase64, encodeBase64 } from "@sync-hub/protocol";
import { initializeDocument, readDocumentText, reconcileDocument } from "./document.js";

interface DocumentState {
  doc: LoroDoc;
  version: VersionVector;
  initialized: boolean;
}

/** Local durable-state interface; Obsidian and browser adapters supply storage. */
export interface SyncStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export class VaultDocuments {
  private readonly documents = new Map<string, DocumentState>();

  async restore(path: string, storage: SyncStorage): Promise<void> {
    const snapshot = await storage.get(`document:${path}`);
    if (snapshot) this.restoreSnapshot(path, snapshot);
  }

  restoreSnapshot(path: string, snapshot: string): void {
    const doc = new LoroDoc();
    doc.import(decodeBase64(snapshot));
    this.documents.set(path, { doc, version: doc.oplogVersion(), initialized: true });
  }

  has(path: string): boolean { return this.documents.has(path); }

  observe(path: string, content: string): LoroDoc {
    const state = this.getOrCreate(path);
    if (!state.initialized) {
      initializeDocument(state.doc, content);
      state.initialized = true;
    } else {
      reconcileDocument(state.doc, readDocumentText(state.doc), content);
    }
    return state.doc;
  }

  text(path: string): string {
    const state = this.documents.get(path);
    return state ? readDocumentText(state.doc) : "";
  }

  exportEvent(input: Omit<SyncEvent, "payload" | "kind">): SyncEvent | null {
    const state = this.documents.get(input.path);
    if (!state) return null;
    const nextVersion = state.doc.oplogVersion();
    if (!input.initialize && nextVersion.compare(state.version) === 0) return null;
    const update = state.doc.export({ mode: "update", from: state.version });
    state.version = nextVersion;
    return { ...input, kind: "text", payload: encodeBase64(update) };
  }

  markSynchronized(path: string): void {
    const state = this.documents.get(path);
    if (state) state.version = state.doc.oplogVersion();
  }

  snapshot(path: string): string | undefined {
    const state = this.documents.get(path);
    return state && encodeBase64(state.doc.export({ mode: "snapshot" }));
  }

  async checkpoint(path: string, storage: SyncStorage): Promise<void> {
    const snapshot = this.snapshot(path);
    if (snapshot) await storage.set(`document:${path}`, snapshot);
  }

  import(path: string, update: string): LoroDoc {
    const state = this.getOrCreate(path);
    state.doc.import(decodeBase64(update));
    state.initialized = true;
    state.version = state.doc.oplogVersion();
    return state.doc;
  }

  rebase(path: string, canonicalUpdate: string, localContent: string): void {
    const doc = new LoroDoc();
    doc.import(decodeBase64(canonicalUpdate));
    const canonical = readDocumentText(doc);
    const version = doc.oplogVersion();
    reconcileDocument(doc, canonical, localContent);
    this.documents.set(path, { doc, version, initialized: true });
  }

  resetExport(path: string): void {
    const state = this.documents.get(path);
    if (state) state.version = new VersionVector(null);
  }

  move(oldPath: string, newPath: string): void {
    const state = this.documents.get(oldPath);
    if (!state) return;
    this.documents.delete(oldPath);
    this.documents.set(newPath, state);
  }

  private getOrCreate(path: string): DocumentState {
    let state = this.documents.get(path);
    if (!state) {
      const doc = new LoroDoc();
      state = { doc, version: doc.oplogVersion(), initialized: false };
      this.documents.set(path, state);
    }
    return state;
  }
}
