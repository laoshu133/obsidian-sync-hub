import { useState } from 'react';
import { PanelsTopLeft } from 'lucide-react';
import { configObject } from '@sync-hub/protocol';
import { Button } from '@/components/ui/button';
import { obsidianApi } from '../api';
import { t, useT } from '../i18n';
import { useStore } from '../store';
import { notify } from '../toast';
import { applyWorkspace } from '../workspaces';
import { flushPendingSave } from './Editor';
import { QuickOpenDialog } from './FileDialogs';

export default function Workspaces() {
  const translate = useT();
  const [items, setItems] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const title = translate('workspace.title');

  const open = async () => {
    setLoading(true);
    try {
      const configs = await obsidianApi.getConfig();
      setItems(configObject(configs['workspaces.json']?.workspaces) ?? {});
    } catch {
      notify('workspace', t('workspace.loadError'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const select = async (name: string) => {
    const layout = configObject(items?.[name]);
    if (!layout) return;
    await flushPendingSave(null);
    if (useStore.getState().tabs.some(({ isDirty }) => isDirty) || useStore.getState().conflicts.length) {
      notify('workspace', t('workspace.unsaved'), 'error');
      return;
    }
    applyWorkspace(layout);
  };

  return (
    <>
      <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" disabled={loading} onClick={open}>
        <PanelsTopLeft size={16} aria-hidden="true" />
        {title}
      </Button>
      {items && <QuickOpenDialog
        title={title}
        placeholder={translate('workspace.search')}
        emptyText={Object.keys(items).length === 0 ? translate('workspace.empty') : undefined}
        files={Object.keys(items).map((name) => ({ path: name, name }))}
        label={(name) => name}
        onSelect={(name) => { void select(name).catch(() => notify('workspace', t('workspace.unsaved'), 'error')); }}
        onClose={() => setItems(null)}
      />}
    </>
  );
}
