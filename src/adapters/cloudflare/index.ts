import start from "@tanstack/react-start/server-entry";
import { createApp } from "../../server/app.ts";
import type { Secret } from "./secret.ts";
export { Secret } from "./secret.ts";

const app = createApp(start);
type Env = { CREATE_LIMIT: RateLimit; FETCH_LIMIT: RateLimit };
type Context = { exports: { Secret: DurableObjectNamespace<Secret> } };

export default {
  fetch(request: Request, env: Env, ctx: Context) {
    const key = request.headers.get("CF-Connecting-IP") || "unknown";
    const namespace = ctx.exports.Secret;
    return app.fetch(request, {
      secure: new URL(request.url).protocol === "https:",
      secrets: {
        create: (id, record) => namespace.getByName(id).create(record),
        consume: id => namespace.getByName(id).consume(),
      },
      async allow(action) {
        const limiter = action === "create" ? env.CREATE_LIMIT : env.FETCH_LIMIT;
        return (await limiter.limit({ key })).success;
      },
    });
  },
};
