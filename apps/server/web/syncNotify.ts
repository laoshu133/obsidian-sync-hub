import { useEffect } from 'react';
import { currentSyncHubVault, filesApi, syncApi, type SyncConfig } from './api';
import { useStore } from './store';
import { notify, dismissToast } from './toast';
import { NOTES_CHANGED } from './components/Editor';
import { t } from './i18n';

// Avisos de la sincronización con GitHub, tanto la manual como la automática del servidor.
// El servidor solo escribe lastAttempt al terminar, así que un cambio en él es una
// sincronización acabada

// Cada cuánto se consulta el estado (ms); más a menudo mientras hay una en marcha
const POLL_INTERVAL = 30000;
const POLL_RUNNING_INTERVAL = 3000;

// undefined: aún no se conoce el estado (la primera lectura no avisa de nada)
let lastSeen: string | null | undefined;
let wasRunning = false;

export const reportSync = (cfg: SyncConfig) => {
  const { running, lastAttempt, lastError } = cfg.status;
  const finished = lastSeen !== undefined && lastAttempt !== lastSeen;
  lastSeen = lastAttempt;

  if (finished) {
    if (lastError) notify('sync', t('toast.syncError', { error: lastError }), 'error');
    else {
      notify('sync', t('toast.synced'));
      // Puede haber traído notas nuevas o cambiadas
      filesApi.getTree().then(useStore.getState().setTree, () => {});
      window.dispatchEvent(new Event(NOTES_CHANGED));
    }
  } else if (running && !wasRunning) {
    notify('sync', t('toast.syncing'), 'info', 0);
  } else if (!running && wasRunning) {
    dismissToast('sync');
  }
  wasRunning = running;
};

// Sincronización lanzada desde aquí: se avisa del inicio sin esperar a la siguiente consulta
export const runSync = async () => {
  notify('sync', t('toast.syncing'), 'info', 0);
  wasRunning = true;
  try {
    const cfg = await syncApi.run();
    reportSync(cfg);
    return cfg;
  } catch (err) {
    wasRunning = false;
    notify('sync', t('toast.syncError', { error: (err as Error).message }), 'error');
    throw err;
  }
};

export function useSyncNotifications() {
  useEffect(() => {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${location.host}/api/v1/realtime?vault=${encodeURIComponent(currentSyncHubVault())}`;
    let socket: WebSocket | undefined;
    let retry: number | undefined;
    let stopped = false;
    let refreshing = false;

    const refresh = async (notifyChange = false) => {
      if (stopped || refreshing || document.visibilityState !== 'visible') return;
      refreshing = true;
      try {
        const tree = await filesApi.getTree();
        if (stopped) return;
        const previous = useStore.getState().tree;
        const changed = tree.length !== previous.length || tree.some((file, index) => file.path !== previous[index]?.path);
        if (changed) useStore.getState().setTree(tree);
        window.dispatchEvent(new Event(NOTES_CHANGED));
        if (changed || notifyChange) window.dispatchEvent(new Event('sync-hub-change'));
      } catch {
        // The next HTTP poll or visibility change retries.
      } finally {
        refreshing = false;
      }
    };

    const connect = () => {
      socket = new WebSocket(url);
      socket.onmessage = ({ data }) => {
        try {
          const { type } = JSON.parse(data);
          if (type === 'ready' || type === 'changed') void refresh(type === 'changed');
        } catch {
          // HTTP polling remains active when realtime messages are unavailable.
        }
      };
      socket.onclose = () => {
        if (!stopped) retry = window.setTimeout(connect, 5000);
      };
    };

    connect();
    const poll = () => void refresh();
    const timer = window.setInterval(poll, 5000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      stopped = true;
      clearInterval(timer);
      clearTimeout(retry);
      socket?.close();
      document.removeEventListener('visibilitychange', poll);
    };
  }, []);
}
