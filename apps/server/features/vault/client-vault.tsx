"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/web/store";
import VaultWorkspace from "@/web/components/VaultWorkspace";
import { setSyncHubVault, syncHubTree } from "@/web/api";
import { fileName } from "@/web/paths";
import { applyWorkspace } from "@/web/workspaces";
import { applyReadableLineLength } from "@/web/store/prefs";
import { isMobile } from "@/web/mobile";
import { documentUrl, vaultUrl } from "@/lib/web/document-route";
import type { VaultEditorProps } from "./vault-editor";

export default function ClientVault({ configs, vaultId, vaultName, initialFiles, initialPath = "" }: VaultEditorProps) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Cross-vault links load a new document to isolate the Obsidita store and save queue.
    setSyncHubVault(vaultId);
    const state = useStore.getState();
    state.setTree(syncHubTree(initialFiles));
    const app = configs["app.json"];
    const defaultEditMode = app?.defaultViewMode === "preview" ? false
      : app?.defaultViewMode === "source" ? true : state.defaultEditMode;
    useStore.setState({ defaultEditMode, editMode: defaultEditMode, defaultRawMode: app?.livePreview === false });
    if (typeof app?.readableLineLength === "boolean") applyReadableLineLength(app.readableLineLength);
    const mobile = isMobile();
    const layout = mobile ? configs["workspace-mobile.json"] ?? configs["workspace.json"]
      : configs["workspace.json"] ?? configs["workspace-mobile.json"];
    if (layout) applyWorkspace(layout, initialPath || undefined);
    else if (initialPath) state.openFile(initialPath, fileName(initialPath));
    if (mobile) useStore.setState({ sidebarOpen: false });
    setReady(true);
  }, [configs, initialFiles, initialPath, vaultId]);

  useEffect(() => useStore.subscribe((state, previous) => {
    if (state.activeTab === previous.activeTab) return;
    const target = state.activeTab ? documentUrl(vaultId, state.activeTab) : vaultUrl(vaultId);
    if (location.pathname !== target) history.replaceState(null, "", target);
  }), [vaultId]);

  return ready ? <VaultWorkspace vaultId={vaultId} vaultName={vaultName} /> : null;
}
