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

  constructor(private readonly capacity = Infinity) {}

  async restore(path: string, storage: SyncStorage): Promise<void> {
    const snapshot = await storage.get(`document:${path}`);
    if (snapshot) this.restoreSnapshot(path, snapshot);
  }

  restoreSnapshot(path: string, snapshot: string): void {
    const doc = new LoroDoc();
    try {
      doc.import(decodeBase64(snapshot));
    } catch (error) {
      doc.free?.();
      throw error;
    }
    this.replace(path, { doc, version: doc.oplogVersion(), initialized: true });
  }

  has(path: string): boolean { return this.get(path) !== undefined; }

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
    const state = this.get(path);
    return state ? readDocumentText(state.doc) : "";
  }

  exportEvent(input: Omit<SyncEvent, "payload" | "kind">): SyncEvent | null {
    const state = this.get(input.path);
    if (!state) return null;
    const nextVersion = state.doc.oplogVersion();
    try {
      if (!input.initialize && nextVersion.compare(state.version) === 0) return null;
      const update = encodeBase64(state.doc.export({ mode: "update", from: state.version }));
      this.setVersion(state, nextVersion);
      return { ...input, kind: "text", payload: update };
    } finally {
      if (state.version !== nextVersion) nextVersion.free?.();
    }
  }

  markSynchronized(path: string): void {
    const state = this.get(path);
    if (state) this.setVersion(state, state.doc.oplogVersion());
  }

  snapshot(path: string): string | undefined {
    const state = this.get(path);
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
    this.setVersion(state, state.doc.oplogVersion());
    return state.doc;
  }

  rebase(path: string, canonicalUpdate: string, localContent: string): void {
    const doc = new LoroDoc();
    let version: VersionVector | undefined;
    try {
      doc.import(decodeBase64(canonicalUpdate));
      version = doc.oplogVersion();
      reconcileDocument(doc, readDocumentText(doc), localContent);
      this.replace(path, { doc, version, initialized: true });
    } catch (error) {
      version?.free?.();
      doc.free?.();
      throw error;
    }
  }

  resetExport(path: string): void {
    const state = this.get(path);
    if (state) this.setVersion(state, new VersionVector(null));
  }

  move(oldPath: string, newPath: string): void {
    const state = this.get(oldPath);
    if (!state || oldPath === newPath) return;
    this.documents.delete(oldPath);
    this.replace(newPath, state);
  }

  /** Call after mutations are recorded in the outbox and checkpoint queue. */
  evict(isProtected: (path: string) => boolean): void {
    if (this.documents.size <= this.capacity) return;
    for (const [path, state] of this.documents) {
      if (isProtected(path)) continue;
      const version = state.doc.oplogVersion();
      const hasChanges = version.compare(state.version) !== 0;
      version.free?.();
      if (hasChanges) continue;
      this.documents.delete(path);
      this.free(state);
      if (this.documents.size <= this.capacity) break;
    }
  }

  clear(): void {
    for (const state of this.documents.values()) this.free(state);
    this.documents.clear();
  }

  private get(path: string) {
    const state = this.documents.get(path);
    if (state && this.capacity !== Infinity) {
      this.documents.delete(path);
      this.documents.set(path, state);
    }
    return state;
  }

  private replace(path: string, state: DocumentState) {
    const previous = this.documents.get(path);
    if (previous) this.free(previous);
    this.documents.delete(path);
    this.documents.set(path, state);
  }

  private setVersion(state: DocumentState, version: VersionVector) {
    state.version.free?.();
    state.version = version;
  }

  private free(state: DocumentState) {
    state.version.free?.();
    state.doc.free?.();
  }

  private getOrCreate(path: string): DocumentState {
    let state = this.get(path);
    if (!state) {
      const doc = new LoroDoc();
      state = { doc, version: doc.oplogVersion(), initialized: false };
      this.documents.set(path, state);
    }
    return state;
  }
}
