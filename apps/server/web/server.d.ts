declare module "*/server/wikilinks.js" {
  export function resolveWikilink(target: string, notePath: string, paths: string[]): string | null;
}
declare module "*/server/noteContent.js" {
  export function findLinks(content: string): { target: string; embed: boolean; markdown: boolean }[];
  export function findTags(content: string[]): { line: number; idx: number; text: string }[];
  export function resolveLink(link: { target: string; markdown: boolean }, notePath: string, paths: string[]): string | null;
}
