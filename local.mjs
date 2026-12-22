import { Miniflare } from "miniflare";
import { pathToFileURL } from "node:url";

export function localWorker(
  source = {
    scriptPath: ".cloudflare/output/v1/workers/default/bundle/index.js",
  },
) {
  return new Miniflare({
    host: "127.0.0.1",
    modules: true,
    ...source,
    compatibilityDate: "2026-07-01",
    durableObjects: { SECRET: { className: "Secret", useSQLite: true } },
    durableObjectsPersist: false,
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log((await localWorker().ready).href);
}
