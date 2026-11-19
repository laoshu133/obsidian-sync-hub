import { asc, eq, gt } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { loadManagedVaultSummaries } from "@/lib/account-vaults";
import { getDb } from "@/lib/db";
import { requireAdminPageUser } from "@/lib/page-user";
import { users } from "@/lib/schema";
import surface from "@/components/surface.module.css";
import { EditUserForm } from "./edit-user-form";
import { roleLabels } from "@/lib/roles";
import styles from "./users.module.css";

const userColumns = { username: users.username, displayName: users.displayName, role: users.role, createdAt: users.createdAt };
const date = (value: Date) => value.toISOString().slice(0, 10);
const pageSize = 30;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ account?: string; after?: string }> }) {
  await requireAdminPageUser();
  const { account, after } = await searchParams;
  if (typeof account === "string" && account) return <UserDetails username={account} />;

  const accounts = await getDb().select(userColumns).from(users)
    .where(typeof after === "string" ? gt(users.username, after) : undefined)
    .orderBy(asc(users.username)).limit(pageSize + 1);
  const visible = accounts.slice(0, pageSize);
  return <section className={surface.page}>
    <header className={surface.heading}><h1>User management</h1></header>
    <div className={surface.stack}>
      {visible.length ? <ul className={surface.vaultList}>
        {visible.map((user) => <li key={user.username}>
          <Link className={styles.userLink} href={`/users?account=${encodeURIComponent(user.username)}`}>
            <span className={surface.vaultName}>
              <strong>{user.displayName || user.username}</strong>
              {user.displayName && <small>{user.username}</small>}
            </span>
            <span className={surface.muted}>{roleLabels[user.role]}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </li>)}
      </ul> : <p className={surface.muted}>No accounts on this page.</p>}
      {(after || accounts.length > pageSize) && <nav className={styles.pages} aria-label="User list pages">
        {after && <Link className={surface.action} href="/users">First page</Link>}
        {accounts.length > pageSize && <Link className={surface.action} href={`/users?after=${encodeURIComponent(visible.at(-1)!.username)}`}>Next page</Link>}
      </nav>}
    </div>
  </section>;
}

async function UserDetails({ username }: { username: string }) {
  const [user] = await getDb().select(userColumns).from(users).where(eq(users.username, username));
  if (!user) notFound();
  const vaults = await loadManagedVaultSummaries(user.username);
  return <section className={surface.page}>
    <header className={surface.heading}>
      <Link className={surface.inlineLink} href="/users">All users</Link>
      <h1 className={styles.detailTitle}>{user.username}</h1>
      <p>Registered <time dateTime={user.createdAt.toISOString()}>{date(user.createdAt)}</time></p>
    </header>
    <div className={surface.stack}>
      <section className={surface.panel}>
        <h2>Account details</h2>
        <EditUserForm key={user.username} username={user.username} displayName={user.displayName} role={user.role} />
      </section>
      <section className={surface.panel}>
        <h2>Vaults</h2>
        {vaults.length ? <ul className={styles.vaults}>
          {vaults.map((vault) => <li className={styles.vault} key={vault.fullName}>
            <strong>{vault.name}</strong>
            <span className={surface.muted}>{vault.fileCount} {vault.fileCount === 1 ? "file" : "files"}</span>
            <span className={surface.muted}>Last sync {vault.lastSyncedAt
              ? <time dateTime={vault.lastSyncedAt.toISOString()}>{date(vault.lastSyncedAt)}</time> : "—"}</span>
          </li>)}
        </ul> : <p className={surface.muted}>No vaults yet.</p>}
      </section>
    </div>
  </section>;
}
