"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/web/store";
import VaultWorkspace from "@/web/components/VaultWorkspace";
import { setSyncHubVault, syncHubTree } from "@/web/api";
import { fileName } from "@/web/paths";
import { isMobile } from "@/web/mobile";
import { documentUrl } from "@/lib/web/document-route";
import "@/web/styles/obsidian.scoped.css";
import styles from "./vault-editor.module.css";

type FileEntry = { path: string; kind: string };

export function VaultEditor({ vaultId, vaultName, initialFiles, initialPath = "" }: {
  vaultId: string;
  vaultName: string;
  initialFiles: FileEntry[];
  initialPath?: string;
}) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Cross-vault links load a new document to isolate the Obsidita store and save queue.
    setSyncHubVault(vaultId);
    const state = useStore.getState();
    state.setTree(syncHubTree(initialFiles));
    if (initialPath) state.openFile(initialPath, fileName(initialPath));
    if (isMobile()) useStore.setState({ sidebarOpen: false });
    setReady(true);
  }, [initialFiles, initialPath, vaultId]);

  useEffect(() => useStore.subscribe((state, previous) => {
    if (state.activeTab === previous.activeTab) return;
    const target = state.activeTab ? documentUrl(vaultId, state.activeTab) : `/${vaultId}`;
    if (location.pathname !== target) history.replaceState(null, "", target);
  }), [vaultId]);

  return <div className={`sync-hub-workspace ${styles.workspace}`}>
    {ready && <VaultWorkspace vaultName={vaultName} />}
  </div>;
}
