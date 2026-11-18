"use client";

import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface WorkspaceTab { path: string; dirty: boolean }

export function WorkspaceTabs({ tabs, active, onSelect, onClose }: { tabs: WorkspaceTab[]; active: string; onSelect: (path: string) => void; onClose: (path: string) => void }) {
  return <div className="flex h-10 min-w-0 items-end gap-1 overflow-x-auto border-b bg-card px-2" role="tablist">
    {tabs.map((tab) => <div className={cn("group flex h-8 min-w-28 max-w-56 items-center gap-2 rounded-t-md border-x border-t px-3 text-xs text-muted-foreground", active === tab.path ? "border-border bg-background text-foreground" : "border-transparent hover:bg-muted")} role="tab" aria-selected={active === tab.path} key={tab.path} onClick={() => onSelect(tab.path)} tabIndex={active === tab.path ? 0 : -1}>
      <span className="min-w-0 flex-1 truncate">{tab.path.split("/").at(-1)?.replace(/\.md$/i, "")}</span>
      {tab.dirty && <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label="Synchronizing" />}
      <button className="rounded-sm p-0.5 hover:bg-muted" aria-label={`Close ${tab.path}`} onClick={(event) => { event.stopPropagation(); onClose(tab.path); }}><X size={12} /></button>
    </div>)}
  </div>;
}
