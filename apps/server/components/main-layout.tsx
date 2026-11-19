"use client";

import { LogOut, Settings } from "lucide-react";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/lib/actions";
import { BrandLogo } from "./brand-logo";
import styles from "./main-layout.module.css";

const settingsPaths = new Set(["/settings", "/keys"]);

export function MainLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const inSettings = settingsPaths.has(path);

  return (
    <div className={styles.layout}>
      <nav className={styles.navigation} aria-label="Workspace">
        <div className={styles.top}>
          <a className={styles.control} href="/" title="Vaults" aria-label="Obsidian Sync Hub home" aria-current={path === "/" ? "page" : undefined}>
            <BrandLogo />
          </a>
          <div id="vault-ribbon" className={styles.commands} />
        </div>
        <div className={styles.bottom}>
          <a className={styles.control} href="/settings" title="Settings" aria-label="Settings"
            aria-current={inSettings ? "true" : undefined}>
            <Settings size={20} />
          </a>
          <form action={logoutAction}>
            <button type="submit" className={styles.control} title="Sign out" aria-label="Sign out">
              <LogOut size={19} />
            </button>
          </form>
        </div>
      </nav>
      <main className={styles.content} id="main-content">{children}</main>
    </div>
  );
}
