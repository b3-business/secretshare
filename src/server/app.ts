import { safeParse } from "valibot";
import { createInput, secretId } from "../api.ts";
import { readBody } from "./body.ts";
import type { AppContext, Renderer, SecretStore } from "./contracts.ts";
import { limits } from "./limits.ts";

export const security = {
  "X-Content-Type-Options": "nosniff",
  "Strict-Transport-Security": "max-age=31536000",
};
const headers = {
  ...security,
  "Cloudflare-CDN-Cache-Control": "no-store",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};
export const empty = (status: number) => new Response(null, { status, headers });

function rateLimited(seconds: number) {
  return new Response(null, {
    status: 429,
    headers: { ...headers, "Retry-After": String(seconds) },
  });
}

async function create(request: Request, secrets: SecretStore) {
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
  await secrets.create(link, {
    secret: encryptedSecret,
    iv,
    expiresAt,
    viewsLeft: allowedViews,
  });
  return Response.json({ link }, { status: 201, headers });
}

async function handle(request: Request, start: Renderer, context: AppContext) {
  const { secure, secrets, allow } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  if (!secure && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    if (request.method !== "GET" && request.method !== "HEAD") return empty(400);
    url.protocol = "https:";
    return new Response(null, { status: 308, headers: { ...headers, Location: url.href } });
  }
  if (path === "/api/create") {
    if (request.method !== "POST") return empty(405);
    if (!(await allow("create"))) return rateLimited(limits.create.period);
    return create(request, secrets);
  }
  const prefix = "/api/secret/";
  const uuid = path.slice(prefix.length);
  if (path.startsWith(prefix) && secretId.test(uuid)) {
    if (request.method !== "POST") return empty(405);
    if (!(await allow("fetch"))) return rateLimited(limits.fetch.period);
    const result = await secrets.consume(uuid);
    return result ? Response.json(result, { headers }) : empty(404);
  }
  if (path.startsWith("/api/")) return empty(404);
  if (request.method !== "GET" && request.method !== "HEAD") return empty(405);
  const head = request.method === "HEAD";
  const response = await renderPage(head ? new Request(request, { method: "GET" }) : request, start, context, path);
  if (!head) return response;
  void response.body?.cancel().catch(() => {});
  return new Response(null, response);
}

async function renderPage(request: Request, start: Renderer, context: AppContext, path: string) {
  const asset = context.asset?.(path);
  if (asset) return asset;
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
}

export function createApp(renderer: Renderer) {
  return {
    fetch: (request: Request, context: AppContext) => handle(request, renderer, context),
  };
}
