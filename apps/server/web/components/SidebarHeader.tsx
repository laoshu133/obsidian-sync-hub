import type { ReactNode } from 'react';
import styles from './VaultWorkspace.module.css';

export default function SidebarHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className={styles.sidebarHeader}>
      <h2 id="vault-sidebar-title">{title}</h2>
      {children && <div className={styles.sidebarActions}>{children}</div>}
    </header>
  );
}
