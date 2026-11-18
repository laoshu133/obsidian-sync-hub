"use client";

import { LayoutGrid, Settings } from "lucide-react";
import { usePathname } from "next/navigation";
import { BrandLogo } from "./brand-logo";
import styles from "./main-layout.module.css";

const settingsPaths = new Set(["/settings", "/keys", "/docs"]);

export function MainLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const inSettings = settingsPaths.has(path);

  return (
    <div className={styles.layout}>
      <nav className={styles.navigation} aria-label="Workspace">
        <div className={styles.top}>
          <a className={styles.control} href="/" title="Welcome" aria-label="Obsidian Sync Hub welcome">
            <BrandLogo />
          </a>
          <a className={styles.control} href="/vaults" title="Vaults" aria-label="Vaults"
            aria-current={path === "/vaults" || path === "/" ? "page" : undefined}>
            <LayoutGrid size={19} />
          </a>
        </div>
        <div className={styles.bottom}>
          <a className={styles.control} href="/settings" title="Settings" aria-label="Settings"
            aria-current={inSettings ? "true" : undefined}>
            <Settings size={20} />
          </a>
        </div>
      </nav>
      <main className={styles.content} id="main-content">{children}</main>
    </div>
  );
}
