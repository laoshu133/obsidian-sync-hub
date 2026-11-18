"use client";

import { useEffect, useMemo } from "react";
import { useStore } from "@/web/store";
import MainLayout from "@/web/components/MainLayout";
import { SyncHubContext } from "@/web/sync-hub-context";
import { setSyncHubVault, syncHubTree } from "@/web/api";
import { documentUrl } from "@/lib/web/document-route";
import "@/web/styles/obsidian.scoped.css";

type FileEntry = { path: string; kind: string };

export function VaultEditor({ vaultId, initialFiles, initialPath = "", username }: {
  vaultId: string;
  initialFiles: FileEntry[];
  vaultName: string;
  username: string;
  initialPath?: string;
}) {
  const setTree = useStore((state) => state.setTree);
  const setSiteTitle = useStore((state) => state.setSiteTitle);
  const activeTab = useStore((state) => state.activeTab);

  useEffect(() => {
    setSyncHubVault(vaultId);
    setSiteTitle("Obsidian Sync Hub");
  }, [vaultId, setSiteTitle]);

  useEffect(() => {
    setTree(syncHubTree(initialFiles));
  }, [initialFiles, setTree]);

  useEffect(() => {
    const target = activeTab ? documentUrl(vaultId, activeTab) : `/${vaultId}`;
    if (location.pathname !== target) history.replaceState({}, "", target);
  }, [activeTab, vaultId]);

  useEffect(() => {
    const onPopState = () => {
      const prefix = `/${vaultId}/`;
      const path = location.pathname.startsWith(prefix)
        ? location.pathname.slice(prefix.length).split("/").map(decodeURIComponent).join("/")
        : "";
      const state = useStore.getState();
      if (!path) return state.setActiveTab(null);
      state.openFile(path, path.split("/").pop() ?? path);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [vaultId]);

  const context = useMemo(() => ({
    vaultName: vaultId,
    initialPath,
    setPath: (path: string) => useStore.getState().openFile(path, path.split("/").pop() ?? path),
  }), [vaultId, initialPath]);

  return <SyncHubContext.Provider value={context}><div className="sync-hub-workspace"><MainLayout username={username} /></div></SyncHubContext.Provider>;
}
