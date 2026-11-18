import { SettingsNav } from "@/components/settings-nav";
import styles from "@/components/surface.module.css";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <div className={styles.settings}>
    <SettingsNav />
    <div className={styles.settingsContent}>{children}</div>
  </div>;
}
