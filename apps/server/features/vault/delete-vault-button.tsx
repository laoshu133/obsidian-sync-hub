"use client";

import { useActionState, useId, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import styles from "@/components/surface.module.css";
import { deleteVaultAction } from "@/lib/actions";

export function DeleteVaultButton({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const descriptionId = useId();
  const [error, action, pending] = useActionState(deleteVaultAction, null);

  return <Dialog open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
    <DialogTrigger asChild>
      <button type="button" className={styles.vaultDelete} aria-label={`Delete vault ${name}`} title="Delete vault">
        <Trash2 size={18} aria-hidden="true" />
      </button>
    </DialogTrigger>
    <DialogContent aria-describedby={descriptionId}>
      <DialogTitle>Delete {name}?</DialogTitle>
      <p id={descriptionId} className="mt-2 text-sm text-muted-foreground">
        This permanently deletes the server copy of the vault, including its history. Devices lose access to this vault.
      </p>
      <form action={action} className="mt-6 grid gap-3">
        <input name="id" type="hidden" value={id} />
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" autoFocus variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="submit" variant="destructive" className="text-background" disabled={pending}>{pending ? "Deleting…" : "Delete vault"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
