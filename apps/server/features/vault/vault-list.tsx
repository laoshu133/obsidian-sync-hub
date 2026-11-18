import { asc, eq } from "drizzle-orm";
import { ChevronRight, Folder } from "lucide-react";
import { getDb } from "@/lib/db";
import { requirePageUser } from "@/lib/page-user";
import { vaults } from "@/lib/schema";
import styles from "@/components/surface.module.css";
import { CreateVaultForm } from "./create-vault-form";

export async function loadAccountVaults() {
  const user = await requirePageUser();
  return getDb().select({ name: vaults.name, fullName: vaults.fullName }).from(vaults)
    .where(eq(vaults.ownerUsername, user.username)).orderBy(asc(vaults.name));
}

export function VaultList({ items, welcome = false }: {
  items: Awaited<ReturnType<typeof loadAccountVaults>>;
  welcome?: boolean;
}) {
  return <section className={styles.page}>
    <header className={styles.heading}>
      <h1>{welcome ? "Welcome to Sync Hub" : "Vaults"}</h1>
      <p>{items.length ? "Choose a vault to open." : "Create your first vault, then connect an Obsidian device."}</p>
    </header>
    <div className={styles.stack}>
      {items.length > 0 && <ul className={styles.vaultList}>
        {items.map((vault) => <li key={vault.fullName}>
          <a className={styles.vaultLink} href={`/${vault.fullName}`}>
            <Folder size={20} aria-hidden="true" />
            <span className={styles.vaultName}>{vault.name}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        </li>)}
      </ul>}
      <section className={styles.panel}><CreateVaultForm /></section>
    </div>
  </section>;
}
