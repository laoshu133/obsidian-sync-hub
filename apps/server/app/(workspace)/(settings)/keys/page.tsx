import { desc, eq } from "drizzle-orm";
import { revokeApiKeyAction } from "@/lib/actions";
import { requirePageUser } from "@/lib/page-user";
import { getDb } from "@/lib/db";
import { apiKeys } from "@/lib/schema";
import { loadAccountVaults } from "@/lib/account-vaults";
import surface from "@/components/surface.module.css";
import { CreateKeyForm } from "./create-key-form";
import styles from "./keys.module.css";

const formatDate = (date: Date) => date.toISOString().slice(0, 10);

export default async function KeysPage() {
  const user = await requirePageUser();
  const [keys, vaults] = await Promise.all([
    getDb().select({
      name: apiKeys.name, prefix: apiKeys.prefix, vaultName: apiKeys.vaultName,
      createdAt: apiKeys.createdAt, lastUsedAt: apiKeys.lastUsedAt,
    }).from(apiKeys).where(eq(apiKeys.username, user.username)).orderBy(desc(apiKeys.createdAt)),
    loadAccountVaults(),
  ]);

  return <section className={surface.page}>
    <header className={surface.heading}>
      <h1>API keys</h1>
      <p>Give each Obsidian device access to a single vault.</p>
    </header>
    <div className={surface.stack}>
      {vaults.length ? <CreateKeyForm vaults={vaults.map((vault) => vault.fullName)} />
        : <p className={surface.panel}><a className={surface.inlineLink} href="/">Create a vault</a> to generate its first key.</p>}
      <section id="connect-obsidian" className={surface.panel}>
        <h2>Connect Obsidian</h2>
        <ol className={surface.guide}>
          <li>Install and enable the Obsidian Sync Hub plugin in the local vault.</li>
          <li>Generate and copy a device key for the vault you want to sync.</li>
          <li>In the plugin, enter this server’s base URL, the exact <code>username/vaultname</code>, and the device key.</li>
          <li>Run <strong>Sync now</strong>. If you change the vault ID, reload the plugin first. Use <strong>Open sync log</strong> to check the result.</li>
        </ol>
      </section>
      <section className={surface.panel}>
        <h2>Device keys</h2>
        {keys.length ? <ul className={styles.keys}>
          {keys.map((key) => <li key={key.prefix} className={styles.key}>
            <div>
              <strong>{key.name}</strong>
              <p className={surface.muted}>{key.vaultName}</p>
              <dl className={styles.details}>
                <div><dt>Prefix</dt><dd><code>{key.prefix}</code></dd></div>
                <div><dt>Created</dt><dd>{formatDate(key.createdAt)}</dd></div>
                <div><dt>Last used</dt><dd>{key.lastUsedAt ? formatDate(key.lastUsedAt) : "Never"}</dd></div>
              </dl>
            </div>
            <form action={revokeApiKeyAction}>
              <input type="hidden" name="prefix" value={key.prefix} />
              <button className={surface.action} aria-label={`Revoke key for ${key.name}`}>Revoke</button>
            </form>
          </li>)}
        </ul> : <p className={surface.muted}>No API keys yet.</p>}
      </section>
    </div>
  </section>;
}
