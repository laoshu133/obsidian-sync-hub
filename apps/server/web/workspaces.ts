import { type ObsidianConfig } from '@sync-hub/protocol';
import { readWorkspace } from '@/lib/web/obsidian-workspaces';
import { isMobile } from './mobile';
import { fileName } from './paths';
import { useStore } from './store';

export function applyWorkspace(layout: ObsidianConfig, preferredPath?: string) {
  const state = useStore.getState();
  const available = new Set(state.tree.filter(({ type }) => type !== 'folder').map(({ path }) => path));
  const workspace = readWorkspace(layout, available);
  const path = preferredPath ?? workspace.active?.path;
  const paths = [...new Set([...workspace.paths, ...(path ? [path] : [])])];
  const active = path === workspace.active?.path ? workspace.active : undefined;
  const editMode = active?.editMode ?? state.defaultEditMode;
  useStore.setState({
    tabs: paths.map((path) => ({ path, name: fileName(path), isDirty: false })),
    activeTab: path ?? null,
    editMode,
    rawMode: editMode && (active?.editMode !== undefined ? active.rawMode : state.defaultRawMode),
    sidebarView: workspace.sidebarView ?? state.sidebarView,
    sidebarOpen: !isMobile() && (workspace.sidebarOpen ?? state.sidebarOpen),
    searchQuery: workspace.query ?? '',
  });
  if (workspace.sidebarWidth !== undefined) state.setSidebarWidth(workspace.sidebarWidth);
}
