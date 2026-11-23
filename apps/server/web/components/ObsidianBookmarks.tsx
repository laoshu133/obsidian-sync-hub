import { useEffect, useState } from 'react';
import { configObject, normalizeVaultPath, type ObsidianConfig } from '@sync-hub/protocol';
import { obsidianApi } from '../api';
import { fileName } from '../paths';
import { useStore } from '../store';
import styles from './ShortcutsPanel.module.css';

function BookmarkItems({ items }: { items: ObsidianConfig[] }) {
  const tree = useStore((state) => state.tree);
  const open = (item: ObsidianConfig) => {
    const state = useStore.getState();
    if (item.type === 'search' && typeof item.query === 'string') {
      useStore.setState({ sidebarView: 'search', sidebarOpen: true, searchQuery: item.query });
    } else if (item.type === 'tag' && typeof item.tag === 'string') {
      state.searchTag(item.tag);
    }
  };

  return <ul className={styles.bookmarkItems}>
    {items.map((item, index) => {
      if (item.type === 'group') {
        const children = bookmarkItems(item.items);
        return children.length > 0 && <li key={index}><details open>
          <summary>{String(item.title || 'Group')}</summary>
          <BookmarkItems items={children} />
        </details></li>;
      }
      if (item.type === 'search' || item.type === 'tag') {
        const value = item.type === 'search' ? item.query : item.tag;
        return typeof value === 'string' && <li key={index}>
          <button className={styles.nativeBookmark} type="button" onClick={() => open(item)}>{String(item.title || value)}</button>
        </li>;
      }
      if (typeof item.path !== 'string') return null;
      let path: string;
      try { path = normalizeVaultPath(item.path); } catch { return null; }
      const hit = tree.find((file) => file.path === path && (item.type === 'folder' ? file.type === 'folder' : file.type !== 'folder'));
      const name = fileName(path);
      return <li key={index}>
        <button className={styles.nativeBookmark} type="button" disabled={!hit} title={path}
          onClick={() => {
            const state = useStore.getState();
            if (item.type === 'folder') state.revealFolder(path);
            else state.openFile(path, name);
          }}>{String(item.title || name)}</button>
      </li>;
    })}
  </ul>;
}

function bookmarkItems(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map(configObject).filter((item) => item !== undefined);
}

export default function ObsidianBookmarks() {
  const [items, setItems] = useState<ObsidianConfig[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void obsidianApi.getConfig().then(
      (files) => { if (active) setItems(bookmarkItems(files['bookmarks.json']?.items)); },
      () => { if (active) setError(true); },
    );
    return () => { active = false; };
  }, []);
  if (error) return <p role="alert" className={styles.error}>Could not load Obsidian bookmarks.</p>;
  if (!items.length) return null;
  return <section>
    <h3 className={styles.bookmarkHeading}>From Obsidian</h3>
    <BookmarkItems items={items} />
  </section>;
}
