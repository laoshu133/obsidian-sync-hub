import esbuild from "esbuild";
import { builtinModules } from "node:module";
import path from "node:path";

const production = process.argv[2] === "production";
const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/state", "@codemirror/view", ...builtinModules],
  format: "cjs",
  target: "es2022",
  sourcemap: production ? false : "inline",
  outfile: "main.js",
  minify: production,
  treeShaking: true,
  plugins: [{
    name: "portable-loro",
    setup(build) {
      build.onResolve({ filter: /^\.\/runtime\.js$/ }, (args) => ({
        path: path.resolve(args.resolveDir, "runtime-plugin.ts"),
      }));
    },
  }],
});

if (production) {
  await context.rebuild();
  await context.dispose();
} else {
  await context.watch();
}
