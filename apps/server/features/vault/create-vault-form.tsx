"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import { createVaultAction } from "@/lib/actions";
import styles from "@/components/surface.module.css";

export function CreateVaultForm() {
  const [error, action, pending] = useActionState(createVaultAction, null);
  return <form action={action} className={styles.stack}>
    <div className={styles.formRow}>
      <label className={styles.field}>New vault
        <input name="name" placeholder="Research-notes" required maxLength={64} aria-describedby="vault-name-hint" />
      </label>
      <button className={`${styles.action} ${styles.primary}`} disabled={pending}>
        <Plus size={17} aria-hidden="true" />{pending ? "Creating…" : "Create vault"}
      </button>
    </div>
    <p id="vault-name-hint" className={styles.muted}>Use letters, numbers, and single hyphens.</p>
    {error && <p className={styles.error} role="alert">{error}</p>}
  </form>;
}
