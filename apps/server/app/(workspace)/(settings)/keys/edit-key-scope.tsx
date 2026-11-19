"use client";

import { useActionState } from "react";
import { updateApiKeyAction } from "@/lib/actions";
import surface from "@/components/surface.module.css";
import { VaultScope, type ScopeVault } from "./vault-scope";
import styles from "./keys.module.css";

export function EditKeyScope({ prefix, vaults, selected, name }: {
  prefix: string;
  name: string;
  vaults: ScopeVault[];
  selected: string[];
}) {
  const [result, action, pending] = useActionState(updateApiKeyAction, null);
  return <details className={styles.editScope}>
    <summary aria-label={`Edit vault access for ${name}`}>Edit vault access</summary>
    <form action={action} className={surface.stack}>
      <input type="hidden" name="prefix" value={prefix} />
      <VaultScope key={selected.join(",")} vaults={vaults} selected={selected} />
      <div><button className={surface.action} disabled={pending}>{pending ? "Saving…" : "Save access"}</button></div>
      {result?.error && <p className={surface.error} role="alert">{result.error}</p>}
      {result && !result.error && <p role="status" className={surface.muted}>Vault access updated.</p>}
    </form>
  </details>;
}
