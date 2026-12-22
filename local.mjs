import { globSync } from "node:fs";
import { Miniflare } from "miniflare";
import { pathToFileURL } from "node:url";

const output = ".cloudflare/output/v1/workers/default";
const bundle = output + "/bundle";

export function localWorker(entrySource) {
  const modules = ["index.js", ...globSync("assets/*.js", { cwd: bundle })]
    .map((file) => ({
      type: "ESModule",
      path: bundle + "/" + file,
      contents: file === "index.js" ? entrySource : undefined,
    }));
  return new Miniflare({
    host: "127.0.0.1",
    modules,
    modulesRoot: bundle,
    assets: { directory: output + "/assets", routerConfig: { has_user_worker: true } },
    compatibilityFlags: ["nodejs_compat"],
    compatibilityDate: "2026-07-01",
    durableObjects: { SECRET: { className: "Secret", useSQLite: true } },
    durableObjectsPersist: false,
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log((await localWorker().ready).href);
}
