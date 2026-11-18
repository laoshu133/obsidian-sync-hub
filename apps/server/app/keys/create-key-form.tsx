"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createApiKeyAction } from "@/lib/actions";
import { CopyKeyButton } from "./reveal/copy-key-button";
import { ClearKeyButton } from "./clear-key-button";

export function CreateKeyForm({ vaults, initialKey }: { vaults: string[]; initialKey: string | null }) {
  const [key, action, pending] = useActionState(createApiKeyAction, initialKey);
  const [dismissed, setDismissed] = useState(false);
  return <>
    {key && !dismissed && <section aria-label="New API key" className="mb-6 rounded-lg border p-5">
      <h2 className="font-semibold">API key created</h2>
      <p className="mt-1 text-sm text-muted-foreground">Copy this key now. It will not be shown again after you dismiss it or reload.</p>
      <code className="mt-4 block break-all rounded-md bg-muted p-3 text-sm">{key}</code>
      <div className="mt-4 flex gap-2"><CopyKeyButton value={key} /><ClearKeyButton onDismiss={() => setDismissed(true)} /></div>
    </section>}
    <form action={(data) => { setDismissed(false); action(data); }} className="flex flex-wrap items-end gap-3">
      <div className="grid min-w-48 flex-1 gap-2"><Label htmlFor="device-name">Device name</Label><Input id="device-name" name="name" placeholder="MacBook Pro" required /></div>
      <div className="grid min-w-48 flex-1 gap-2"><Label>Vault</Label><Select name="vault" required><SelectTrigger><SelectValue placeholder="Select vault" /></SelectTrigger><SelectContent>{vaults.map((vault) => <SelectItem key={vault} value={vault}>{vault}</SelectItem>)}</SelectContent></Select></div>
      <Button disabled={!vaults.length || pending}><Plus />{pending ? "Generating..." : "Generate key"}</Button>
    </form>
  </>;
}
