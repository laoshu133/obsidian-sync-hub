"use client";

import { createContext } from "react";
import { Bookmark } from "lucide-react";
import {
  IconCalendarDays, IconFolderOpen, IconLink, IconSearch, IconTag, IconTemplate, IconTrash,
} from "@/web/components/Icons";
import { en } from "@/web/i18n/en";
import { vaultUrl } from "@/lib/web/document-route";
import type { TFunction } from "@/web/i18n";
import type { SidebarView } from "@/web/store";
import styles from "./main-layout.module.css";

const panels = {
  files: { label: (t: TFunction) => t("sidebar.files"), Icon: IconFolderOpen },
  search: { label: (t: TFunction) => t("sidebar.search"), Icon: IconSearch },
  tags: { label: (t: TFunction) => t("sidebar.tags"), Icon: IconTag },
  trash: { label: (t: TFunction) => t("sidebar.trash"), Icon: IconTrash },
  bookmarks: { label: () => "Bookmarks", Icon: Bookmark },
  shortlinks: { label: () => "Short links", Icon: IconLink },
} satisfies Record<SidebarView, { label: (t: TFunction) => string; Icon: typeof IconLink | typeof Bookmark }>;

const commands = {
  ...panels,
  daily: { label: (t: TFunction) => t("daily.open"), Icon: IconCalendarDays },
  templates: { label: (t: TFunction) => t("templates.insert"), Icon: IconTemplate },
};

export type VaultCommand = keyof typeof commands;

export function isVaultPanel(value: string): value is SidebarView {
  return Object.hasOwn(panels, value);
}

export function isVaultCommand(value: string): value is VaultCommand {
  return Object.hasOwn(commands, value);
}

export interface VaultEditorControls {
  vaultId: string;
  activePanel?: SidebarView;
  run: (command: VaultCommand) => void;
  translate: TFunction;
}

export const VaultRibbonContext = createContext<(editor: VaultEditorControls | null) => void>(() => {});

export function VaultRibbon({ vaultId, editor }: { vaultId: string; editor: VaultEditorControls | null }) {
  const t: TFunction = editor?.translate ?? ((key) => en[key]);
  return (
    <div id="vault-ribbon" className={styles.commands} data-vault-id={vaultId}>
      {(Object.keys(commands) as VaultCommand[]).map((command) => {
        const { Icon, label: getLabel } = commands[command];
        const label = getLabel(t);
        if (!editor) {
          return <a key={command} className={styles.control} href={`${vaultUrl(vaultId)}?tool=${command}`}
            title={label} aria-label={label}><Icon size={19} aria-hidden="true" /></a>;
        }
        return <button key={command} type="button" className={styles.control} title={label} aria-label={label}
          aria-pressed={isVaultPanel(command) ? editor.activePanel === command : undefined}
          onClick={() => editor.run(command)}><Icon size={19} aria-hidden="true" /></button>;
      })}
    </div>
  );
}
