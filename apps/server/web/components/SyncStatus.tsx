import { useEffect, useState } from 'react';
import styles from './VaultWorkspace.module.css';
import { NOTE_SAVED } from './Editor';

export default function SyncStatus() {
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setUpdatedAt(new Date());
    window.addEventListener(NOTE_SAVED, update);
    window.addEventListener('sync-hub-change', update);
    return () => {
      window.removeEventListener(NOTE_SAVED, update);
      window.removeEventListener('sync-hub-change', update);
    };
  }, []);
  return <span className={styles.updated} role="status">{updatedAt ? `Updated ${updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Live sync'}</span>;
}
