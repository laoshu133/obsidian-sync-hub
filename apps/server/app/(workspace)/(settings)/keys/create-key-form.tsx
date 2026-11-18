"use client";

import { useRef, useState, useTransition } from "react";
import { Copy, Plus } from "lucide-react";
import { createApiKeyAction } from "@/lib/actions";
import surface from "@/components/surface.module.css";
import styles from "./keys.module.css";

export function CreateKeyForm({ vaults }: { vaults: string[] }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [pending, startTransition] = useTransition();
  const keyField = useRef<HTMLInputElement>(null);

  function copy() {
    const field = keyField.current;
    if (!field) return;
    if (!navigator.clipboard?.writeText) {
      // The Clipboard API is unavailable on ordinary LAN HTTP origins.
      field.select();
      try {
        if (document.execCommand("copy")) {
          setCopyStatus("Copied");
          return;
        }
      } catch {
        // Leave the field selected for manual copy.
      }
      setCopyStatus("Key selected. Use your device’s copy command.");
      return;
    }
    void navigator.clipboard.writeText(key).then(
      () => setCopyStatus("Copied"),
      () => { field.select(); setCopyStatus("Key selected. Use your device’s copy command."); },
    );
  }

  return <>
    {key && <section className={surface.panel} aria-label="New API key">
      <h2>API key created</h2>
      <p className={surface.muted}>Copy this key now. You can only view it here.</p>
      <input className={styles.secret} ref={keyField} aria-label="New API key value" value={key} readOnly />
      <div className={styles.revealActions}>
        <button className={surface.action} type="button" onClick={copy}><Copy size={17} aria-hidden="true" />Copy key</button>
        <button className={surface.action} type="button" onClick={() => { setKey(""); setCopyStatus(""); }}>Dismiss</button>
        <span role="status">{copyStatus}</span>
      </div>
    </section>}
    <section className={surface.panel}>
      <form className={surface.stack} action={(data) => {
        setKey("");
        setCopyStatus("");
        setError("");
        startTransition(async () => {
          try {
            const result = await createApiKeyAction(data);
            if ("key" in result) setKey(result.key);
            else setError(result.error);
          } catch {
            setError("Could not generate a key. Check the device keys below before trying again.");
          }
        });
      }}>
        <div className={styles.keyForm}>
          <label className={surface.field}>Device name
            <input name="name" placeholder="MacBook Pro" required maxLength={80} />
          </label>
          <label className={surface.field}>Vault
            <select name="vault" required defaultValue={vaults.length === 1 ? vaults[0] : ""}>
              <option value="" disabled>Select a vault</option>
              {vaults.map((vault) => <option key={vault}>{vault}</option>)}
            </select>
          </label>
          <button className={`${surface.action} ${surface.primary}`} disabled={pending}>
            <Plus size={17} aria-hidden="true" />{pending ? "Generating…" : "Generate key"}
          </button>
        </div>
        {error && <p className={surface.error} role="alert">{error}</p>}
      </form>
    </section>
  </>;
}
