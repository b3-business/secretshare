import { safeParse, type InferOutput } from "valibot";
import { createInput, secretId } from "../api.ts";
import { readBody } from "./body.ts";

export type Action = "CREATE" | "FETCH";
type MaybePromise<T> = T | Promise<T>;
type View = { secret: string; iv: InferOutput<typeof createInput>["iv"]; viewsLeft: number };
export type SecretRecord = View & { expiresAt: number };
export interface Store {
  getByName(id: string): {
    create(record: SecretRecord): MaybePromise<void>;
    consume(): MaybePromise<View | null>;
  };
}
export type Renderer = { fetch(request: Request): MaybePromise<Response> };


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
const empty = (status: number) => new Response(null, { status, headers });

function rateLimited() {
  return new Response(null, {
    status: 429,
    headers: { ...headers, "Retry-After": "60" },
  });
}

async function create(request: Request, namespace: Store) {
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

export async function handle(
  request: Request,
  start: Renderer,
  namespace: Store,
  allowed: (action: Action) => MaybePromise<boolean>,
  assets?: ReadonlyMap<string, Blob>,
  secure = false,
) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!secure && url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    if (request.method !== "GET") return empty(400);
    url.protocol = "https:";
    return new Response(null, { status: 308, headers: { ...headers, Location: url.href } });
  }
  if (path === "/api/create") {
    if (request.method !== "POST") return empty(405);
    if (!(await allowed("CREATE"))) return rateLimited();
    return create(request, namespace);
  }
  const prefix = "/api/secret/";
  const uuid = path.slice(prefix.length);
  if (path.startsWith(prefix) && secretId.test(uuid)) {
    if (request.method !== "POST") return empty(405);
    if (!(await allowed("FETCH"))) return rateLimited();
    const result = await namespace.getByName(uuid).consume();
    return result ? Response.json(result, { headers }) : empty(404);
  }
  if (path.startsWith("/api/")) return empty(404);
  if (request.method !== "GET") return empty(405);
  const asset = assets?.get(path);
  if (asset) return new Response(asset, { headers: security });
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
