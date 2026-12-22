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

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};
const empty = (status) => new Response(null, { status, headers });
const bad = (error, details) =>
  Response.json({ error, details }, { status: 400, headers });

async function create(request, namespace) {
  const body = await request.text();
  if (new TextEncoder().encode(body).length > 65536) return empty(413);
  let input;
  try {
    input = JSON.parse(body);
  } catch {
    return bad("Ungültiges JSON");
  }
  const { encryptedSecret, expireIn, allowedViews, iv } = input ?? {};
  if (!encryptedSecret || expireIn === undefined || !allowedViews || !iv)
    return bad("Ein oder mehrere Felder fehlen");
  if (
    typeof encryptedSecret !== "string" ||
    typeof expireIn !== "number" ||
    typeof allowedViews !== "number"
  )
    return bad("Ungültige Feldtypen", {
      encryptedSecret: typeof encryptedSecret,
      expireIn: typeof expireIn,
      allowedViews: typeof allowedViews,
      iv: typeof iv,
    });
  const expiresAt = Date.now() + (expireIn < 0 ? 86400000 : expireIn);
  if (
    !expireIn ||
    !Number.isSafeInteger(expiresAt) ||
    expiresAt > 8640000000000000
  )
    return bad("Ungültiger Wert für die Ablaufzeit", { expireIn });
  if (!Number.isSafeInteger(allowedViews) || allowedViews < 1)
    return bad("Ungültiger Wert für die Anzahl der Ansichten", {
      allowedViews,
    });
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
    const path = new URL(request.url).pathname;
    if (path === "/api/create")
      return request.method === "POST"
        ? create(request, ctx.exports.Secret)
        : empty(405);
    if (request.method !== "GET") return empty(405);
    const match = path.match(/^\/api\/secret\/([a-f0-9-]{36})$/);
    if (match) {
      const result = await ctx.exports.Secret.getByName(match[1]).consume();
      return result ? Response.json(result, { headers }) : empty(404);
    }
    if (path.startsWith("/api/")) return empty(404);
    if (path === "/")
      return new Response(null, {
        status: 303,
        headers: { Location: "/create" },
      });
    if (assets[path]) {
      const [type, data] = assets[path];
      return new Response(
        Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
        {
          headers: { "Content-Type": type },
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
