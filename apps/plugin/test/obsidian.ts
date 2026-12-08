// Obsidian's npm package only provides types. The application supplies these
// classes at runtime.
export class ItemView {}
export class MarkdownView {}
export class Modal {}
export class Notice {}
export const Platform = { isDesktopApp: true };
export class Plugin {}
export class PluginSettingTab {}
export async function requestUrl() { throw new Error("Unexpected Obsidian HTTP request in test"); }
export class Setting {}
export class TFile {}
