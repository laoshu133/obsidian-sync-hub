"use client";

import { useActionState } from "react";
import { accountRoles, roleLabels, type AccountRole } from "@/lib/roles";
import styles from "@/components/surface.module.css";
import { updateUserAction } from "./actions";

export function EditUserForm({ username, displayName, role }: { username: string; displayName: string | null; role: AccountRole }) {
  const [state, action, pending] = useActionState(updateUserAction, null);
  return <form action={action} className={styles.stack}>
    <input type="hidden" name="username" value={username} />
    <label className={styles.field}>
      Display name
      <input name="displayName" defaultValue={displayName ?? ""} maxLength={80} />
    </label>
    <label className={styles.field}>
      Role
      <select name="role" defaultValue={role}>
        {accountRoles.map((item) => <option key={item} value={item}>{roleLabels[item]}</option>)}
      </select>
    </label>
    {state && ("error" in state
      ? <p role="alert" className={styles.error}>{state.error}</p>
      : <p role="status" className={styles.muted}>Changes saved.</p>)}
    <div><button className={`${styles.action} ${styles.primary}`} disabled={pending}>{pending ? "Saving…" : "Save changes"}</button></div>
  </form>;
}
