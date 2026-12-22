import { defineConfig, exports } from "cf/config";

export default defineConfig({
  worker: {
    name: "secretshare",
    domains: ["secretshare.bjesuiter.dev"],
    workersDev: false,
    entrypoint: "./worker.js",
    compatibilityDate: "2026-07-01",
    exports: { Secret: exports.durableObject({ storage: "sqlite" }) },
  },
});
