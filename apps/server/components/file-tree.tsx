"use client";

import { ChevronDown, ChevronRight, File, Folder, MoreHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface FileTreeEntry { path: string; kind: string }
export type FileAction = "copy" | "rename" | "delete";

export function FileTree({ files, active, onOpen, onOpenNewTab, onAction }: { files: FileTreeEntry[]; active: string; onOpen: (path: string) => void; onOpenNewTab: (path: string) => void; onAction: (action: FileAction, path: string) => void }) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(files.map((file) => file.path.split("/").slice(0, -1).join("/")).filter(Boolean)));
  const [menu, setMenu] = useState<{ path: string; x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: MouseEvent) => { if (!menuRef.current?.contains(event.target as Node)) setMenu(null); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const roots = useMemo(() => [...new Set(files.map((file) => file.path.split("/")[0] ?? file.path))].sort(), [files]);
  function showMenu(path: string, x: number, y: number) { setMenu({ path, x: Math.min(x, window.innerWidth - 190), y: Math.min(y, window.innerHeight - 230) }); }
  function renderFolder(prefix: string, level: number): React.ReactNode {
    const children = files.filter((file) => file.path.startsWith(`${prefix}/`));
    const open = expanded.has(prefix);
    return <div key={prefix}>
      <button className="flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted" style={{ paddingLeft: `${level * 12 + 8}px` }} onClick={() => setExpanded((current) => { const next = new Set(current); if (next.has(prefix)) next.delete(prefix); else next.add(prefix); return next; })}>{open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}<Folder size={14} /><span className="truncate">{prefix.split("/").at(-1)}</span></button>
      {open && children.filter((file) => file.path.split("/").length === prefix.split("/").length + 1).map((file) => <FileItem key={file.path} file={file} active={active} level={level + 1} onOpen={onOpen} onMenu={showMenu} />)}
    </div>;
  }
  return <><div role="tree" aria-label="Vault files" className="mt-3 space-y-0.5">{roots.map((root) => files.some((file) => file.path.startsWith(`${root}/`)) ? renderFolder(root, 0) : <FileItem key={root} file={files.find((file) => file.path === root)!} active={active} level={0} onOpen={onOpen} onMenu={showMenu} />)}</div>
    {menu && <div ref={menuRef} role="menu" className="fixed z-50 w-44 rounded-md border bg-card p-1 shadow-lg" style={{ left: menu.x, top: menu.y }}>
      <MenuItem onClick={() => { onOpenNewTab(menu.path); setMenu(null); }}>Open in new tab</MenuItem>
      <MenuItem onClick={() => { void navigator.clipboard.writeText(menu.path); setMenu(null); }}>Copy path</MenuItem>
      <MenuItem onClick={() => { onAction("copy", menu.path); setMenu(null); }}>Make a copy</MenuItem>
      <MenuItem onClick={() => { onAction("rename", menu.path); setMenu(null); }}>Rename</MenuItem>
      <div className="my-1 border-t" />
      <MenuItem danger onClick={() => { onAction("delete", menu.path); setMenu(null); }}>Delete</MenuItem>
    </div>}
  </>;
}

function MenuItem({ children, onClick, danger = false }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) { return <button role="menuitem" className={cn("w-full rounded-sm px-3 py-2 text-left text-sm hover:bg-muted", danger && "text-destructive")} onClick={onClick}>{children}</button>; }

function FileItem({ file, active, level, onOpen, onMenu }: { file: FileTreeEntry; active: string; level: number; onOpen: (path: string) => void; onMenu: (path: string, x: number, y: number) => void }) {
  return <div className={cn("group flex items-center rounded-md text-sm hover:bg-muted", active === file.path && "bg-accent text-accent-foreground")} role="treeitem" aria-selected={active === file.path} onContextMenu={(event) => { event.preventDefault(); onMenu(file.path, event.clientX, event.clientY); }}>
    <button className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left" style={{ paddingLeft: `${level * 12 + 20}px` }} onClick={() => onOpen(file.path)}><File size={14} /><span className="truncate">{file.path.split("/").at(-1)?.replace(/\.md$/i, "")}</span></button>
    <button className="mr-1 rounded-sm p-1 text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100" title="More actions" aria-label={`More actions for ${file.path}`} onClick={(event) => { const bounds = event.currentTarget.getBoundingClientRect(); onMenu(file.path, bounds.left, bounds.bottom); }}><MoreHorizontal size={14} /></button>
  </div>;
}
