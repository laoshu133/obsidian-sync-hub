import { create } from "zustand";
import type { VaultBridge } from "./bridge";

export interface EditorFile { path: string; type: "file" | "other" | "folder" }

interface EditorStore {
  tree: EditorFile[];
  bridge: VaultBridge;
  setTree: (tree: EditorFile[]) => void;
  setBridge: (bridge: VaultBridge) => void;
}

export const useStore = create<EditorStore>((set) => ({
  tree: [],
  bridge: { attachmentUrl: (path) => path, openWikilink: () => undefined },
  setTree: (tree) => set({ tree }),
  setBridge: (bridge) => set({ bridge }),
}));
