import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Miniflare, type MiniflareWorkerConfig } from "miniflare";

const output = ".cloudflare/output/v1/workers/default";
const bundle = resolve(output, "bundle");

type WorkerConfig = Pick<MiniflareWorkerConfig,
  "name" | "compatibilityFlags" | "compatibilityDate" | "env" | "exports"
> & { manifest: { mainModule: string } };

export function localWorker(entrySuffix = "") {
  const config: WorkerConfig = JSON.parse(readFileSync(output + "/worker.config.json", "utf8"));
  const { name, compatibilityDate, compatibilityFlags, env, exports } = config;
  const { mainModule } = config.manifest;
  const files = [mainModule, ...globSync("assets/*.js", { cwd: bundle })];
  const modules = Object.fromEntries(files.map((file) => {
    const contents = readFileSync(resolve(bundle, file), "utf8");
    return [file, { type: "esm" as const, contents: file === mainModule ? contents + entrySuffix : contents }];
  }));

  return new Miniflare({
    host: "127.0.0.1",
    workers: [{
      config: {
        name,
        compatibilityDate,
        compatibilityFlags,
        manifest: { mainModule, modulesRoot: bundle, modules },
        assets: { directory: output + "/assets", hasUserWorker: true },
        exports,
        env: {
          ...env,
          SECRET: { type: "durable-object", worker: name, exportName: "Secret" },
        },
      },
    }],
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log((await localWorker().ready).href);
}
