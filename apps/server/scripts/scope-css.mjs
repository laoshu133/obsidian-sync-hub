import { readFile, writeFile } from "node:fs/promises";
import { scopeObsidianStyles } from "../lib/scope-obsidian-styles.mjs";

const source = new URL("../web/styles/obsidian.css", import.meta.url);
const output = new URL("../web/styles/obsidian.scoped.css", import.meta.url);
await writeFile(output, scopeObsidianStyles(await readFile(source, "utf8")));
