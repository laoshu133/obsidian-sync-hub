import { useCallback, useContext, useEffect, useState } from 'react';
import { VaultRibbonContext, isVaultCommand, isVaultPanel, type VaultCommand } from '@/components/vault-ribbon';
import { useStore } from '../store';
import styles from './VaultWorkspace.module.css';
import { filesApi, settingsApi } from '../api';
import { openDailyNote } from '../templates';
import { applyTemplate, templateFiles, type NotesConfig } from '@/lib/web/note-tools';
import { insertIntoNote } from './Editor';
import { QuickOpenDialog } from './FileDialogs';
import NoteToolsSettings from './NoteToolsSettings';
import { getLang, t, useT } from '../i18n';
import { notify } from '../toast';
import { isNote, noteTitle } from '../paths';

const openToday = () =>
  openDailyNote().catch((err) => notify('daily', t('daily.openError', { error: (err as Error).message }), 'error'));

// "Insertar plantilla": elige una nota de la carpeta de plantillas y la inserta en el cursor de la nota abierta
function useTemplatePicker(openSettings: () => void) {
  const [picker, setPicker] = useState<{
    target: string;
    files: { path: string; name: string }[];
    settings: NotesConfig['templates'];
  } | null>(null);

  const open = useCallback(async () => {
    const { activeTab, setTree } = useStore.getState();
    if (!activeTab || !isNote(activeTab)) return notify('templates', t('templates.openNoteFirst'), 'info');
    try {
      const [{ templates }, tree] = await Promise.all([settingsApi.getNotes(), filesApi.getTree()]);
      if (activeTab !== useStore.getState().activeTab) return;
      setTree(tree);
      if (!templates.folder) {
        notify('templates', t('templates.configureFolder'), 'info');
        openSettings();
        return;
      }
      const files = templateFiles(tree, templates.folder).filter(({ path }) => path !== activeTab);
      setPicker({ target: activeTab, files, settings: templates });
    } catch (err) {
      notify('templates', t('templates.loadError', { error: (err as Error).message }), 'error');
    }
  }, [openSettings]);

  const insert = async (path: string) => {
    if (!picker || picker.target !== useStore.getState().activeTab) return;
    const { target, settings } = picker;
    try {
      const { content } = await filesApi.readFile(path);
      if (target !== useStore.getState().activeTab) return;
      insertIntoNote(target, applyTemplate(content, noteTitle(target), settings, new Date(), getLang()));
    } catch (err) {
      notify('templates', t('templates.insertError', { error: (err as Error).message }), 'error');
    }
  };

  const dialog = picker && (
    <QuickOpenDialog
      files={picker.files}
      title={t('templates.insert')}
      placeholder={t('templates.search')}
      emptyText={picker.files.length === 0 ? t('templates.none', { folder: picker.settings.folder }) : undefined}
      onSelect={insert}
      onClose={() => setPicker(null)}
    />
  );

  return { open, dialog };
}

export default function VaultTools({ vaultId, vaultName }: { vaultId?: string; vaultName: string }) {
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const sidebarView = useStore((s) => s.sidebarView);
  const showSidebarView = useStore((s) => s.showSidebarView);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const { open: openTemplates, dialog } = useTemplatePicker(openSettings);
  const translate = useT();
  const registerEditor = useContext(VaultRibbonContext);

  const run = useCallback((command: VaultCommand) => {
    if (isVaultPanel(command)) showSidebarView(command);
    else if (command === 'daily') void openToday();
    else void openTemplates();
  }, [openTemplates, showSidebarView]);

  useEffect(() => {
    if (!vaultId) return;
    registerEditor({ vaultId, activePanel: sidebarOpen ? sidebarView : undefined, run, translate });
    return () => registerEditor(null);
  }, [registerEditor, run, sidebarOpen, sidebarView, translate, vaultId]);

  useEffect(() => {
    if (!vaultId) return;
    const url = new URL(window.location.href);
    const command = url.searchParams.get('tool');
    if (!command || !isVaultCommand(command)) return;

    url.searchParams.delete('tool');
    history.replaceState(null, '', url);
    if (isVaultPanel(command)) {
      useStore.setState({ sidebarOpen: true, sidebarView: command });
    } else {
      if (command === 'templates' && !useStore.getState().activeTab) {
        useStore.setState({ sidebarOpen: true, sidebarView: 'files' });
      }
      run(command);
    }
  }, [run, vaultId]);

  return (
    <header className={styles.toolbar}>
      <h1 title={vaultName}>{vaultName}</h1>
      {vaultId && <NoteToolsSettings open={settingsOpen} onOpenChange={setSettingsOpen} />}
      {dialog}
    </header>
  );
}
