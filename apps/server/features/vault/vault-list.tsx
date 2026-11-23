import { ChevronRight, Folder } from "lucide-react";
import Link from "next/link";
import type { loadVaultSummaries } from "@/lib/account-vaults";
import { vaultUrl } from "@/lib/web/document-route";
import styles from "@/components/surface.module.css";
import { CreateVaultForm } from "./create-vault-form";
import { DeleteVaultButton } from "./delete-vault-button";

const activityDate = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

export function VaultList({ items }: { items: Awaited<ReturnType<typeof loadVaultSummaries>> }) {
  return <section className={styles.page}>
    <header className={styles.heading}>
      <h1>Vaults</h1>
      <p>{items.length ? "Choose a vault to open." : "Create your first vault to connect Obsidian."}</p>
    </header>
    <div className={styles.stack}>
      {items.length > 0 && <ul className={styles.vaultList}>
        {items.map(({ id, fullName, name, fileCount, updatedAt }) => <li key={id} className={styles.vaultRow}>
          <a className={styles.vaultLink} href={vaultUrl(fullName)}>
            <span className={styles.vaultIcon}><Folder size={19} aria-hidden="true" /></span>
            <span className={styles.vaultName}>
              <strong>{name}</strong>
              <small>{fullName}</small>
            </span>
            <span className={styles.vaultMetadata}>
              <span>{fileCount} {fileCount === 1 ? "file" : "files"}</span>
              <time dateTime={updatedAt.toISOString()}>Updated {activityDate.format(updatedAt)}</time>
            </span>
            <ChevronRight className={styles.vaultArrow} size={16} aria-hidden="true" />
          </a>
          <DeleteVaultButton id={id} name={name} />
        </li>)}
      </ul>}
      <section className={styles.panel}><CreateVaultForm /></section>
      <p className={styles.muted}>Connecting an Obsidian device? See <Link className={styles.inlineLink} href="/keys#connect-obsidian">API keys and connection instructions</Link>.</p>
    </div>
  </section>;
}
