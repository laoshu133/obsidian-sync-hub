import { useStore } from './store';
import { fileName, noteTitle } from './paths';
import { ApiError, filesApi, obsidianApi } from './api';
import { getLang, t } from './i18n';
import { applyTemplate, dailyNotePath } from '@/lib/web/note-tools';
import { readNoteTools } from '@/lib/web/obsidian-config';
import type { TreeItem } from './types';

function findDailyNote(tree: TreeItem[], path: string) {
  const exact = tree.find((item) => item.path === path);
  if (exact) return exact.type === 'file' ? exact : undefined;
  const matches = tree.filter((item) => item.type === 'file' && item.path.toLowerCase() === path.toLowerCase());
  return matches.length === 1 ? matches[0] : undefined;
}

export async function openDailyNote() {
  const { setTree, openFile, setEditMode } = useStore.getState();
  const now = new Date();
  const lang = getLang();
  const [files, tree] = await Promise.all([obsidianApi.getConfig(), filesApi.getTree()]);
  const config = readNoteTools(files);
  const path = dailyNotePath(config.dailyNotes, now, lang);
  setTree(tree);

  const existing = findDailyNote(tree, path);
  if (existing) {
    openFile(existing.path, existing.name);
    return;
  }

  let content = '';
  const templatePath = config.dailyNotes.template;
  if (templatePath) {
    try {
      const template = await filesApi.readFile(templatePath);
      content = applyTemplate(template.content, noteTitle(path), config.templates, now, lang);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        throw new Error(t('daily.templateMissing', { template: templatePath }));
      }
      throw error;
    }
  }

  try {
    await filesApi.createNote(path, content);
  } catch (error) {
    // Another client may have created today's note while we prepared its template.
    const refreshed = await filesApi.getTree().catch(() => null);
    const concurrent = refreshed && findDailyNote(refreshed, path);
    if (!concurrent) throw error;
    setTree(refreshed);
    openFile(concurrent.path, concurrent.name);
    return;
  }

  openFile(path, fileName(path));
  setEditMode(true);
  setTree(await filesApi.getTree());
}
