import { useState } from 'react';
import { useStore } from '../store';
import styles from './VaultWorkspace.module.css';
import { filesApi, settingsApi } from '../api';
import { isImage } from '../attachments';
import { openDailyNote, templateFiles, applyTemplate } from '../templates';
import { insertIntoNote } from './Editor';
import { QuickOpenDialog } from './FileDialogs';
import { t, useT } from '../i18n';
import { notify } from '../toast';
import { noteTitle } from '../paths';
import {
  IconFolderOpen,
  IconSearch,
  IconCalendarDays,
  IconTemplate,
} from './Icons';

const openToday = () =>
  openDailyNote().catch((err) => notify('daily', t('daily.openError', { error: (err as Error).message }), 'error'));

// "Insertar plantilla": elige una nota de la carpeta de plantillas y la inserta en el cursor de la nota abierta
function useTemplatePicker() {
  const [picker, setPicker] = useState<{ folder: string; files: { path: string; name: string }[] } | null>(null);

  const open = async () => {
    const { activeTab, setTree } = useStore.getState();
    if (!activeTab || isImage(activeTab)) return notify('templates', t('templates.openNoteFirst'), 'info');
    try {
      const { templates } = await settingsApi.getNotes();
      if (!templates.folder) {
        return notify('templates', t('templates.configureFolder'), 'info');
      }
      const tree = await filesApi.getTree();
      setTree(tree);
      setPicker({ folder: templates.folder, files: templateFiles(tree, templates.folder) });
    } catch (err) {
      notify('templates', t('templates.loadError', { error: (err as Error).message }), 'error');
    }
  };

  const insert = async (path: string) => {
    const { activeTab } = useStore.getState();
    if (!activeTab) return;
    try {
      const [{ content }, { templates }] = await Promise.all([filesApi.readFile(path), settingsApi.getNotes()]);
      const title = noteTitle(activeTab);
      insertIntoNote(activeTab, applyTemplate(content, title, templates));
    } catch (err) {
      notify('templates', t('templates.insertError', { error: (err as Error).message }), 'error');
    }
  };

  const dialog = picker && (
    <QuickOpenDialog
      files={picker.files}
      title={t('templates.insert')}
      placeholder={t('templates.search')}
      emptyText={t('templates.none', { folder: picker.folder })}
      label={(path) => path.slice(picker.folder.replace(/^\/+|\/+$/g, '').length + 1).replace(/\.md$/i, '')}
      onSelect={insert}
      onClose={() => setPicker(null)}
    />
  );

  return { open, dialog };
}

export default function VaultTools({ vaultName }: { vaultName: string }) {
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const sidebarView = useStore((s) => s.sidebarView);
  const showSidebarView = useStore((s) => s.showSidebarView);
  const templates = useTemplatePicker();
  const t = useT();

  return (
    <header className={styles.toolbar}>
      <h1 title={vaultName}>{vaultName}</h1>
      <div role="group" aria-label="Vault tools" className={styles.tools}>
        <button type="button" className="icon-btn" title={t('sidebar.files')} aria-label={t('sidebar.files')}
          aria-pressed={sidebarOpen && sidebarView === 'files'} onClick={() => showSidebarView('files')}>
          <IconFolderOpen />
        </button>
        <button type="button" className="icon-btn" title={t('sidebar.search')} aria-label={t('sidebar.search')}
          aria-pressed={sidebarOpen && sidebarView === 'search'} onClick={() => showSidebarView('search')}>
          <IconSearch />
        </button>
        <button type="button" className="icon-btn" title={t('daily.open')} aria-label={t('daily.open')} onClick={openToday}>
          <IconCalendarDays />
        </button>
        <button type="button" className="icon-btn" title={t('templates.insert')} aria-label={t('templates.insert')} onClick={templates.open}>
          <IconTemplate />
        </button>
      </div>
      {templates.dialog}
    </header>
  );
}
