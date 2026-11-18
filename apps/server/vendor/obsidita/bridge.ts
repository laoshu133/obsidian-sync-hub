export interface VaultBridge {
  attachmentUrl: (path: string) => string;
  openWikilink: (target: string, currentPath: string) => void;
}
