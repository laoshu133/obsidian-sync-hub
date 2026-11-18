import { useState } from 'react';
import { useStore } from '../store';
import { AccountMenu } from '@/components/account-menu';
import { authApi, filesApi, settingsApi } from '../api';
import { isImage } from '../attachments';
import { openDailyNote, templateFiles, applyTemplate } from '../templates';
import { insertIntoNote } from './Editor';
import { QuickOpenDialog } from './FileDialogs';
import { t, useT } from '../i18n';
import { notify } from '../toast';
import { noteTitle } from '../paths';
import {
  IconSidebar,
  IconFolderOpen,
  IconSearch,
  IconTag,
  IconCalendarDays,
  IconTemplate,
  IconTrash,
  IconSettings,
  IconLogout,
} from './Icons';

export const logout = async () => {
  await authApi.logout();
  window.location.reload();
};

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

export default function Ribbon({ username, module }: { username: string; module?: 'vaults' | 'keys' | 'guide' }) {
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const sidebarView = useStore((s) => s.sidebarView);
  const showSidebarView = useStore((s) => s.showSidebarView);
  const setSettingsOpen = useStore((s) => s.setSettingsOpen);
  const templates = useTemplatePicker();
  const t = useT();

  return (
    <div className="ribbon">
      <a className="ribbon-brand" href="/" title="Obsidian Sync Hub" aria-label="Obsidian Sync Hub"><span>SH</span></a>
      <div className="ribbon-group">
        {!module && <button
          type="button"
          className="ribbon-item"
          title={t('sidebar.toggle')}
          aria-label={t('sidebar.toggle')}
          onClick={toggleSidebar}
        >
          <IconSidebar />
        </button>}
        {!module && <button
          type="button"
          className={`ribbon-item ${sidebarOpen && sidebarView === 'files' ? 'active' : ''}`}
          title={t('sidebar.files')}
          aria-label={t('sidebar.files')}
          aria-pressed={sidebarOpen && sidebarView === 'files'}
          onClick={() => showSidebarView('files')}
        >
          <IconFolderOpen />
        </button>}
        {!module && <button
          type="button"
          className={`ribbon-item ${sidebarOpen && sidebarView === 'search' ? 'active' : ''}`}
          title={`${t('sidebar.search')} (Ctrl+Shift+F)`}
          aria-label={`${t('sidebar.search')} (Ctrl+Shift+F)`}
          aria-pressed={sidebarOpen && sidebarView === 'search'}
          onClick={() => showSidebarView('search')}
        >
          <IconSearch />
        </button>}
        {!module && <button
          type="button"
          className="ribbon-item"
          title={t('daily.open')}
          aria-label={t('daily.open')}
          onClick={openToday}
        >
          <IconCalendarDays />
        </button>}
        {!module && <button
          type="button"
          className="ribbon-item"
          title={t('templates.insert')}
          aria-label={t('templates.insert')}
          onClick={templates.open}
        >
          <IconTemplate />
        </button>}
      </div>

      <div className="ribbon-group bottom">
        {module && <a className={`ribbon-item ${module === 'vaults' ? 'active' : ''}`} title="Vaults" aria-label="Vaults" href="/"><IconFolderOpen /></a>}
        {module && <a className={`ribbon-item ${module === 'guide' ? 'active' : ''}`} title="Guide" aria-label="Guide" href="/docs"><IconTemplate /></a>}
        {module && <a className={`ribbon-item ${module === 'keys' ? 'active' : ''}`} title="API keys" aria-label="API keys" href="/keys"><IconSettings /></a>}
        <AccountMenu username={username} />
      </div>
      {templates.dialog}
    </div>
  );
}

// Con la cinta oculta, sus botones pasan al pie de la barra lateral
export function SidebarFooter({ username }: { username: string }) {
  const sidebarView = useStore((s) => s.sidebarView);
  const showSidebarView = useStore((s) => s.showSidebarView);
  const setSettingsOpen = useStore((s) => s.setSettingsOpen);
  const templates = useTemplatePicker();
  const t = useT();

  return (
    <div className="sidebar-footer">
      <button
        className={`icon-btn ${sidebarView === 'files' ? 'active' : ''}`}
        title={t('sidebar.files')}
        onClick={() => showSidebarView('files')}
      >
        <IconFolderOpen size={16} />
      </button>
      <button
        className={`icon-btn ${sidebarView === 'search' ? 'active' : ''}`}
        title={`${t('sidebar.search')} (Ctrl+Shift+F)`}
        onClick={() => showSidebarView('search')}
      >
        <IconSearch size={16} />
      </button>
      <button className="icon-btn" title={t('daily.open')} onClick={openToday}>
        <IconCalendarDays size={16} />
      </button>
      <button className="icon-btn" title={t('templates.insert')} onClick={templates.open}>
        <IconTemplate size={16} />
      </button>
      <span className="sidebar-footer-spacer" />
      <a className="icon-btn" title="Vaults" aria-label="Vaults" href="/"><IconFolderOpen size={16} /></a>
      <a className="icon-btn" title="API keys" aria-label="API keys" href="/keys"><IconSettings size={16} /></a>
      <AccountMenu username={username} />
      {templates.dialog}
    </div>
  );
}
