import { defineConfig, exports } from "cf/config";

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
    entrypoint: "./worker.js",
    compatibilityDate: "2026-07-01",
    compatibilityFlags: ["nodejs_compat"],
    exports: { Secret: exports.durableObject({ storage: "sqlite" }) },
  },
});
