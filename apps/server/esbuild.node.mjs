import esbuild from "esbuild";
import path from "node:path";
const root = new URL(".", import.meta.url).pathname;

await esbuild.build({
  entryPoints: ["lib/realtime.ts", "lib/retention.ts", "lib/migrate.ts"],
  outdir: "dist",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  absWorkingDir: root,
  packages: "external",
  sourcemap: true,
  plugins: [{
    name: "typescript-source-extension",
    setup(build) {
      build.onResolve({ filter: /^@sync-hub\// }, async (args) => {
        const packageName = args.path === "@sync-hub/core/plugin" ? "core" : "protocol";
        const entry = args.path === "@sync-hub/core/plugin" ? "plugin.ts" : "index.ts";
        return { path: path.resolve(root, `../../packages/${packageName}/src/${entry}`) };
      });
      build.onResolve({ filter: /^\..*\.js$/ }, (args) => ({
        path: path.resolve(args.resolveDir, args.path.replace(/\.js$/, ".ts")),
      }));
    },
  }],
});
