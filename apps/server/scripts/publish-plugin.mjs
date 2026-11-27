import { copyFile, mkdir } from "node:fs/promises";

const plugin = new URL("../../plugin/", import.meta.url);
const downloads = new URL("../public/downloads/obsidian-sync-hub/", import.meta.url);
await mkdir(downloads, { recursive: true });
await Promise.all(["main.js", "manifest.json", "styles.css"].map((file) =>
  copyFile(new URL(file, plugin), new URL(file, downloads)),
));
