import { limits } from "./src/server/limits.ts";
import { bindings, defineConfig, exports } from "cf/config";

export default defineConfig({
  worker: {
    name: "secretshare",
    domains: ["secretshare.bjesuiter.dev"],
    workersDev: false,
    logpush: false,
    observability: {
      enabled: false,
      logs: { enabled: false, invocationLogs: false },
      traces: { enabled: false },
      issues: { enabled: false },
    },
    entrypoint: "./src/adapters/cloudflare/index.ts",
    compatibilityDate: "2026-07-01",
    compatibilityFlags: ["nodejs_compat"],
    env: {
      CREATE_LIMIT: bindings.rateLimit({
        namespace: "57391001",
        simple: limits.create,
      }),
      FETCH_LIMIT: bindings.rateLimit({
        namespace: "57391002",
        simple: limits.fetch,
      }),
    },
    exports: { Secret: exports.durableObject({ storage: "sqlite" }) },
  },
});
