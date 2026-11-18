import Link from "next/link";
import styles from "@/components/surface.module.css";

export default function DocsPage() {
  return <section className={styles.page}>
    <header className={styles.heading}>
      <h1>Connection guide</h1>
      <p>Connect Obsidian to a vault on this server.</p>
    </header>
    <section className={styles.panel}>
      <h2>Set up a device</h2>
      <ol className={styles.guide}>
        <li>Install and enable the Obsidian Sync Hub plugin in the local vault you want to synchronize.</li>
        <li>Use <a href="/vaults">Vaults</a> to find or create the matching server vault.</li>
        <li>Generate a device key for that vault in <Link href="/keys">API keys</Link> and copy it.</li>
        <li>In the plugin settings, enter this server’s base URL, the exact <code>username/vaultname</code>, and the key. Vault names are case-sensitive.</li>
        <li>Run <strong>Sync now</strong> or reload the plugin after changing the vault ID. Use <strong>Open sync log</strong> to check the result.</li>
      </ol>
    </section>
  </section>;
}
