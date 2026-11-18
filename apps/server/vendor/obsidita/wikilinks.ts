import { useStore } from "./store";

export function parseWikilink(inner: string) {
  const [target, alias] = inner.split("|");
  return { target: target?.split("#")[0] ?? "", heading: target?.split("#")[1] ?? "", alias: alias ?? "" };
}
export const wikilinkLabel = (inner: string) => parseWikilink(inner).alias || inner.split("|")[0].trim();
export const isResolved = (inner: string, _notePath: string) => useStore.getState().tree.some((file) => file.path.replace(/\.md$/i, "").endsWith(parseWikilink(inner).target));
export function followWikilink(inner: string, notePath: string, _newTab = false) {
  useStore.getState().bridge.openWikilink(parseWikilink(inner).target, notePath);
}
