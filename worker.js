import { safeParse } from "valibot";
import { createInput, secretId } from "./src/api.ts";
import { readBody } from "./body.js";
import { DurableObject } from "cloudflare:workers";
import start from "@tanstack/react-start/server-entry";

export class Secret extends DurableObject {
  async create(record) {
    await this.ctx.storage.transaction(async (tx) => {
      await tx.put("record", record);
      await tx.setAlarm(record.expiresAt);
    });
  }

  async consume() {
    // No yield between checking and consuming a view.
    const kv = this.ctx.storage.kv;
    const record = kv.get("record");
    if (!record) return null;
    if (Date.now() >= record.expiresAt) {
      kv.delete("record");
      return null;
    }
    const { secret, iv } = record;
    const viewsLeft = --record.viewsLeft;
    if (viewsLeft === 0) await this.ctx.storage.deleteAll();
    else kv.put("record", record);
    return { secret, iv, viewsLeft };
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

const security = {
  "X-Content-Type-Options": "nosniff",
  "Strict-Transport-Security": "max-age=31536000",
};
const headers = {
  ...security,
  "Cloudflare-CDN-Cache-Control": "no-store",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};
const empty = (status) => new Response(null, { status, headers });
async function allowed(request, limiter) {
  const key = request.headers.get("CF-Connecting-IP") || "unknown";
  return (await limiter.limit({ key })).success;
}

function rateLimited() {
  return new Response(null, {
    status: 429,
    headers: { ...headers, "Retry-After": "60" },
  });
}

async function create(request, namespace) {
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return empty(415);
  const body = await readBody(request);
  if (body === null) return empty(413);
  let input;
  try {
    input = JSON.parse(body);
  } catch {
    return empty(400);
  }
  const parsed = safeParse(createInput, input);
  if (!parsed.success) return empty(400);
  const { encryptedSecret, iv, expireIn, allowedViews } = parsed.output;
  const expiresAt = Date.now() + (expireIn === -1 ? 86_400_000 : expireIn);
  const link = crypto.randomUUID();
  await namespace.getByName(link).create({
    secret: encryptedSecret,
    iv,
    expiresAt,
    viewsLeft: allowedViews,
  });
  return Response.json({ link }, { status: 201, headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      if (request.method !== "GET") return empty(400);
      url.protocol = "https:";
      return new Response(null, { status: 308, headers: { ...headers, Location: url.href } });
    }
    if (path === "/api/create") {
      if (request.method !== "POST") return empty(405);
      if (!(await allowed(request, env.CREATE_LIMIT))) return rateLimited();
      return create(request, ctx.exports.Secret);
    }
    const prefix = "/api/secret/";
    const uuid = path.slice(prefix.length);
    if (path.startsWith(prefix) && secretId.test(uuid)) {
      if (request.method !== "POST") return empty(405);
      if (!(await allowed(request, env.FETCH_LIMIT))) return rateLimited();
      const result = await ctx.exports.Secret.getByName(uuid).consume();
      return result ? Response.json(result, { headers }) : empty(404);
    }
    if (path.startsWith("/api/")) return empty(404);
    if (request.method !== "GET") return empty(405);
    if (path === "/")
      return new Response(null, {
        status: 303,
        headers: { ...headers, Location: "/create" },
      });
    const nonce = crypto.randomUUID();
    const page = new Request(request);
    page.headers.set("X-SSR-Nonce", nonce);
    const response = await start.fetch(page);
    const output = new Response(response.body, response);
    for (const [key, value] of Object.entries(headers)) output.headers.set(key, value);
    output.headers.set("Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'nonce-" + nonce + "'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    return output;
  },
};
