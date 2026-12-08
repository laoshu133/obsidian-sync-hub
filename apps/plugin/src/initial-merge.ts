import { VaultDocuments } from "@sync-hub/core/plugin";
import { type StoredSyncEvent } from "@sync-hub/protocol";

export const mergeStrategies = {
  "keep-both": "Keep both",
  local: "Prefer local",
  server: "Prefer server",
} as const;

export type MergeStrategy = keyof typeof mergeStrategies;

// Fold historical operations before updating local files. A deletion in the
// target's history must not delete a file from an unrelated local history.
export class RemoteVaultContents {
  private readonly documents = new VaultDocuments();
  private readonly active = new Map<string, StoredSyncEvent>();

  append(event: StoredSyncEvent) {
    if (event.operation === "delete") {
      this.active.delete(event.path);
    } else if (event.operation === "rename" && event.oldPath) {
      const previous = this.active.get(event.oldPath);
      if (!previous) return;
      this.active.delete(event.oldPath);
      this.active.set(event.path, { ...previous, path: event.path });
      this.documents.move(event.oldPath, event.path);
    } else if (event.operation === "upsert" && event.kind && event.payload) {
      this.active.set(event.path, event);
      if (event.kind === "text") this.documents.import(event.path, event.payload);
    }
  }

  files() {
    return [...this.active.values()];
  }

  text(path: string) {
    return this.documents.text(path);
  }

  snapshot(path: string) {
    return this.documents.snapshot(path);
  }

  clear() {
    this.documents.clear();
    this.active.clear();
  }
}

export function conflictCopyPath(path: string, hash: string, index: number) {
  const slash = path.lastIndexOf("/");
  const dot = path.lastIndexOf(".");
  const extensionAt = dot > slash + 1 ? dot : path.length;
  const suffix = ` (local conflict ${hash.slice(0, 8)}${index ? `-${index}` : ""})`;
  return path.slice(0, extensionAt) + suffix + path.slice(extensionAt);
}
