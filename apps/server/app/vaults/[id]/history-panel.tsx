"use client";
import { History } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type Snapshot = { id: string; path: string; createdAt: string };

export function HistoryPanel({ vaultName }: { vaultName: string }) {
  const [items, setItems] = useState<Snapshot[]>([]);
  async function load() {
    const response = await fetch(`/api/v1/vaults/${encodeURIComponent(vaultName)}/history`);
    if (response.ok) setItems((await response.json()).items);
  }
  async function restore(id: string) {
    const response = await fetch(`/api/v1/vaults/${encodeURIComponent(vaultName)}/history`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ snapshotId: id }) });
    if (response.ok) location.reload();
  }
  return <Dialog><DialogTrigger asChild><Button variant="ghost" size="sm" onClick={load}><History /> History</Button></DialogTrigger><DialogContent>
    <DialogTitle>Version history</DialogTitle>
    <div className="mt-4 max-h-[60vh] overflow-auto">{items.map((item) => <div className="flex items-center justify-between gap-4 border-b py-3 last:border-0" key={item.id}><div className="min-w-0"><p className="truncate text-sm font-medium">{item.path}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString()}</p></div><Button variant="outline" size="sm" onClick={() => restore(item.id)}>Restore</Button></div>)}{!items.length && <p className="py-4 text-sm text-muted-foreground">No versions yet.</p>}</div>
  </DialogContent></Dialog>;
}
