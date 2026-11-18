import { fileName } from "./paths";
import { useStore } from "./store";

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif|ico)$/i;
export const isImage = (path: string) => IMAGE_EXT.test(path);
export const isPlainText = (path: string) => /\.(txt|json|canvas|csv|ya?ml|css|js|ts|xml)$/i.test(path);
export const isPdf = (path: string) => /\.pdf$/i.test(path);
const isExternal = (src: string) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(src);

export function resolveAttachment(link: string, notePath: string): string {
  const target = decodeURI(link.split("#")[0] ?? "").replace(/^\/+/, "");
  const directory = notePath.split("/").slice(0, -1);
  const segments = [...directory, ...target.split("/")];
  const relative: string[] = [];
  for (const segment of segments) {
    if (!segment || segment === ".") continue;
    if (segment === "..") relative.pop();
    else relative.push(segment);
  }
  const candidate = relative.join("/");
  const files = useStore.getState().tree;
  const lower = (value: string) => value.toLowerCase();
  if (files.some((file) => lower(file.path) === lower(candidate))) return candidate;
  if (files.some((file) => lower(file.path) === lower(target))) return target;
  return files.find((file) => lower(file.path).endsWith(`/${lower(target)}`))?.path ?? candidate;
}

export function attachmentUrl(src: string, notePath: string): string {
  return isExternal(src) ? src : useStore.getState().bridge.attachmentUrl(resolveAttachment(src, notePath));
}

export const rawFileUrl = (path: string) => useStore.getState().bridge.attachmentUrl(path);
export function parseSize(text: string): { text: string; width?: number; height?: number } {
  const match = /\|\s*(\d+)(?:\s*x\s*(\d+))?\s*$/.exec(text);
  if (!match) return { text };
  return { text: text.slice(0, match.index), width: Number(match[1]), height: match[2] ? Number(match[2]) : undefined };
}
export function noteImages(content: string, notePath: string): string[] {
  return [...content.matchAll(/!\[\[([^\]\n]+?)\]\]/g)].map((match) => resolveAttachment(match[1].split("|")[0], notePath)).filter(isImage);
}
export { fileName };
