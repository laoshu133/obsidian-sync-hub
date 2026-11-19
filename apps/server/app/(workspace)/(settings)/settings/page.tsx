import { LogOut } from "lucide-react";
import { logoutAction } from "@/lib/actions";
import { requirePageUser } from "@/lib/page-user";
import styles from "@/components/surface.module.css";

export default async function SettingsPage() {
  const user = await requirePageUser();
  return <section className={styles.page}>
    <header className={styles.heading}><h1>Account</h1></header>
    <section className={`${styles.panel} ${styles.account}`}>
      <div>
        <h2>Signed in as</h2>
        <p>{user.displayName ? `${user.displayName} (${user.username})` : user.username}</p>
        <p className={styles.muted}>{user.role === "admin" ? "Administrator" : "User"}</p>
      </div>
      <form action={logoutAction}>
        <button className={styles.action}><LogOut size={17} aria-hidden="true" />Sign out</button>
      </form>
    </section>
  </section>;
}
