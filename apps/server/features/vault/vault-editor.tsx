"use client";

import type { ObsidianConfigs } from "@sync-hub/protocol";
import dynamic from "next/dynamic";
import "@/web/styles/obsidian.scoped.css";
import styles from "./vault-editor.module.css";

const ClientVault = dynamic(() => import("./client-vault"), { ssr: false });

export interface VaultEditorProps {
  configs: ObsidianConfigs;
  vaultId: string;
  vaultName: string;
  initialFiles: { path: string; kind: string }[];
  initialPath?: string;
}

export function VaultEditor(props: VaultEditorProps) {
  return <div className={`sync-hub-workspace ${styles.workspace}`}><ClientVault {...props} /></div>;
}
