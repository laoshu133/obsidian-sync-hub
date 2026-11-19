import { SettingsNav } from "@/components/settings-nav";
import { requirePageUser } from "@/lib/page-user";
import styles from "@/components/surface.module.css";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  return <div className={styles.settings}>
    <SettingsNav showUserManagement={user.role === "admin"} />
    <div className={styles.settingsContent}>{children}</div>
  </div>;
}
