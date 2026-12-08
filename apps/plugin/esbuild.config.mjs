import esbuild from "esbuild";
import { readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

export function pluginBuildOptions(production) {
  const wasm = readFileSync(new URL(import.meta.resolve("loro-crdt/web/loro_wasm_bg.wasm")));
  const wasmGzip = gzipSync(wasm, { level: 9 }).toString("base64");
  return {
    absWorkingDir: fileURLToPath(new URL("./", import.meta.url)),
    entryPoints: ["src/main.ts"],
    bundle: true,
    external: ["obsidian", "electron", "@codemirror/state", "@codemirror/view", ...builtinModules],
    format: "cjs",
    target: "es2022",
    sourcemap: production ? false : "inline",
    outfile: "main.js",
    minify: production,
    treeShaking: true,
    define: { LORO_WASM_GZIP_BASE64: JSON.stringify(wasmGzip) },
    plugins: [{
      name: "portable-loro",
      setup(build) {
        build.onResolve({ filter: /^\.\/runtime\.js$/ }, (args) => ({
          path: path.resolve(args.resolveDir, "runtime-plugin.ts"),
        }));
      },
    }],
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const production = process.argv[2] === "production";
  const context = await esbuild.context(pluginBuildOptions(production));
  if (production) {
    try {
      await context.rebuild();
    } finally {
      await context.dispose();
    }
  } else {
    await context.watch();
  }
}
