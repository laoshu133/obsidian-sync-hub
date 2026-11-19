import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Bookmark } from 'lucide-react';
import ribbon from '@/components/main-layout.module.css';
import { useStore } from '../store';
import styles from './VaultWorkspace.module.css';
import { filesApi, settingsApi } from '../api';
import { openDailyNote, templateFiles, applyTemplate } from '../templates';
import { insertIntoNote } from './Editor';
import { QuickOpenDialog } from './FileDialogs';
import { t, useT } from '../i18n';
import { notify } from '../toast';
import { isNote, noteTitle } from '../paths';
import {
  IconSidebar,
  IconFolderOpen,
  IconSearch,
  IconTag,
  IconTrash,
  IconLink,
  IconCalendarDays,
  IconTemplate,
} from './Icons';

const openToday = () =>
  openDailyNote().catch((err) => notify('daily', t('daily.openError', { error: (err as Error).message }), 'error'));

// "Insertar plantilla": elige una nota de la carpeta de plantillas y la inserta en el cursor de la nota abierta
function useTemplatePicker() {
  const [picker, setPicker] = useState<{ target: string; files: { path: string; name: string }[] } | null>(null);

  const open = async () => {
    const { activeTab, setTree } = useStore.getState();
    if (!activeTab || !isNote(activeTab)) return notify('templates', t('templates.openNoteFirst'), 'info');
    try {
      const { templates } = await settingsApi.getNotes();
      const tree = await filesApi.getTree();
      setTree(tree);
      const preferred = templateFiles(tree, templates.folder).filter(({ path }) => path !== activeTab);
      const files = preferred.length ? preferred : tree.filter(({ path, type }) => type === 'file' && path !== activeTab);
      setPicker({ target: activeTab, files });
    } catch (err) {
      notify('templates', t('templates.loadError', { error: (err as Error).message }), 'error');
    }
  };

  const insert = async (path: string) => {
    const activeTab = picker?.target;
    if (!activeTab || activeTab !== useStore.getState().activeTab) return;
    try {
      const [{ content }, { templates }] = await Promise.all([filesApi.readFile(path), settingsApi.getNotes()]);
      if (activeTab !== useStore.getState().activeTab) return;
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
      label={(path) => path.replace(/\.md$/i, '')}
      onSelect={insert}
      onClose={() => setPicker(null)}
    />
  );

  return { open, dialog };
}

export default function VaultTools({ vaultName }: { vaultName: string }) {
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const sidebarView = useStore((s) => s.sidebarView);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const showSidebarView = useStore((s) => s.showSidebarView);
  const templates = useTemplatePicker();
  const t = useT();
  const container = document.getElementById('vault-ribbon');
  const views = [
    { id: 'files', label: t('sidebar.files'), Icon: IconFolderOpen },
    { id: 'search', label: t('sidebar.search'), Icon: IconSearch },
    { id: 'tags', label: t('sidebar.tags'), Icon: IconTag },
    { id: 'trash', label: t('sidebar.trash'), Icon: IconTrash },
    { id: 'bookmarks', label: 'Bookmarks', Icon: Bookmark },
    { id: 'shortlinks', label: 'Short links', Icon: IconLink },
  ] as const;

  return (
    <header className={styles.toolbar}>
      <h1 title={vaultName}>{vaultName}</h1>
      {container && createPortal(<>
        <button type="button" className={ribbon.control} title={t('sidebar.toggle')} aria-label={t('sidebar.toggle')}
          aria-pressed={sidebarOpen} onClick={toggleSidebar}>
          <IconSidebar />
        </button>
        {views.map(({ id, label, Icon }) => <button key={id} type="button" className={ribbon.control} title={label} aria-label={label}
          aria-pressed={sidebarOpen && sidebarView === id} onClick={() => showSidebarView(id)}>
          <Icon size={19} />
        </button>)}
        <button type="button" className={ribbon.control} title={t('daily.open')} aria-label={t('daily.open')} onClick={openToday}>
          <IconCalendarDays />
        </button>
        <button type="button" className={ribbon.control} title={t('templates.insert')} aria-label={t('templates.insert')} onClick={templates.open}>
          <IconTemplate />
        </button>
      </>, container)}
      {templates.dialog}
    </header>
  );
}
