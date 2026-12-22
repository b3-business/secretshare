import { createApp, empty, security } from "../../server/app.ts";
import type { Renderer } from "../../server/contracts.ts";
import { storage } from "./sqlite.ts";
import { createLimiter } from "./rate-limit.ts";

/** @public Called by the generated Bun entry point. */
export function serve(start: Renderer, assets: ReadonlyMap<string, Blob>) {
  const secrets = storage(process.env.DATABASE_PATH || "secretshare.sqlite");
  const app = createApp(start);
  const allow = createLimiter();
  const server = Bun.serve({
    hostname: process.env.HOST || "127.0.0.1",
    port: Number(process.env.PORT ?? 3000),
    development: false,
    error(error) {
      return empty("code" in error && error.code === "SQLITE_BUSY" ? 503 : 500);
    },
    fetch(request, server) {
      const proxy = process.env.TRUST_PROXY === "1";
      const ip = (proxy && request.headers.get("x-real-ip")) || server.requestIP(request)?.address || "unknown";
      const secure = proxy && request.headers.get("x-forwarded-proto") === "https";
      return app.fetch(request, {
        secrets,
        secure,
        allow: action => allow(ip, action),
        asset(path) {
          const file = assets.get(path);
          return file && new Response(file, { headers: security });
        },
      });
    },
  });
  console.log(server.url.href);
}
