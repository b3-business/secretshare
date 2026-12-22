import { globSync, readFileSync } from "node:fs";
import { Miniflare, type ModuleDefinition } from "miniflare";
import { pathToFileURL } from "node:url";

const output = ".cloudflare/output/v1/workers/default";
const bundle = output + "/bundle";

type WorkerConfig = {
  manifest: { mainModule: string };
  env: Record<string, {
    type: "rate-limit";
    namespace: string;
    simple: { limit: number; period: 10 | 60 };
  }>;
  compatibilityFlags: string[];
  compatibilityDate: string;
  exports: { Secret: { storage: string } };
};

export function localWorker(entrySuffix = "") {
  const config: WorkerConfig = JSON.parse(readFileSync(output + "/worker.config.json", "utf8"));
  const entry = config.manifest.mainModule;
  const modules = [entry, ...globSync("assets/*.js", { cwd: bundle })].map((file) => {
    const path = bundle + "/" + file;
    const module: ModuleDefinition = { type: "ESModule", path };
    if (file === entry && entrySuffix) {
      module.contents = readFileSync(path, "utf8") + entrySuffix;
    }
    return module;
  });
  const ratelimits = Object.fromEntries(
    Object.entries(config.env)
      .filter(([, binding]) => binding.type === "rate-limit")
      .map(([name, { namespace, simple }]) => [name, { namespace_id: namespace, simple }]),
  );
  return new Miniflare({
    ratelimits,
    host: "127.0.0.1",
    modules,
    modulesRoot: bundle,
    assets: { directory: output + "/assets", routerConfig: { has_user_worker: true } },
    compatibilityFlags: config.compatibilityFlags,
    compatibilityDate: config.compatibilityDate,
    durableObjects: {
      SECRET: { className: "Secret", useSQLite: config.exports.Secret.storage === "sqlite" },
    },
    durableObjectsPersist: false,
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log((await localWorker().ready).href);
}
