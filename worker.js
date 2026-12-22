import { safeParse } from "valibot";
import { createInput } from "./src/api.ts";
import { readBody } from "./body.js";
import { DurableObject } from "cloudflare:workers";
import assets from "./dist/assets.js";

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

const page = `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SecretShare</title><link rel="stylesheet" href="/styles.css">
<script type="module" src="/client.js"></script></head>
<body class="min-w-[220px] mb-8"></body></html>`;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      if (request.method !== "GET") return empty(400);
      url.protocol = "https:";
      return new Response(null, { status: 308, headers: { ...headers, Location: url.href } });
    }
    if (path === "/api/create")
      return request.method === "POST"
        ? create(request, ctx.exports.Secret)
        : empty(405);
    const match = path.match(/^\/api\/secret\/([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/);
    if (match) {
      if (request.method !== "POST") return empty(405);
      const result = await ctx.exports.Secret.getByName(match[1]).consume();
      return result ? Response.json(result, { headers }) : empty(404);
    }
    if (path.startsWith("/api/")) return empty(404);
    if (request.method !== "GET") return empty(405);
    if (path === "/")
      return new Response(null, {
        status: 303,
        headers: { ...headers, Location: "/create" },
      });
    if (assets[path]) {
      const [type, data] = assets[path];
      return new Response(
        Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
        {
          headers: { ...security, "Content-Type": type },
        },
      );
    }
    return new Response(page, {
      status: path === "/create" || /^\/secret\/[^/]+$/.test(path) ? 200 : 404,
      headers: {
        ...headers,
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      },
    });
  },
};
