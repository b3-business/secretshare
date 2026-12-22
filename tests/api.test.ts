import { encrypt, decrypt } from "../src/utils/crypt.ts";
import { test } from "bun:test";
import assert from "node:assert/strict";
import { testApi, waitForRateWindow } from "./test-runtime.ts";

const valid = {
  encryptedSecret: Buffer.alloc(17).toString("base64"),
  iv: { ...Uint8Array.from({ length: 12 }, (_, i) => i) },
  expireIn: -1,
  allowedViews: 1,
};

function check(response: Response, status: number) {
  assert.equal(response.status, status);
  for (const [name, value] of Object.entries({
    "cache-control": "no-store",
    "cloudflare-cdn-cache-control": "no-store",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "strict-transport-security": "max-age=31536000",
  })) assert.equal(response.headers.get(name), value, name);
}

async function fixture() {
  const { request, clientHeader } = await testApi();
  // Keep the per-IP limiter independent of the number of validation cases.
  let client = 0;
  const create = (body: unknown, type = "application/json") =>
    request("/api/create", {
      method: "POST",
      headers: { "content-type": type, [clientHeader]: "192.0.2." + ++client },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  return { request, create, clientHeader };
}

test("Creation validates media type, JSON and the inclusive 64 KiB body limit", async () => {
  const { create } = await fixture();
  check(await create(valid, "text/plain"), 415);
  check(await create("{"), 400);
  check(await create(""), 400);
  const body = JSON.stringify(valid).padEnd(65536);
  check(await create(body, "Application/JSON; charset=utf-8"), 201);
  check(await create(body + " "), 413);
  // Same character count as the accepted body, one extra UTF-8 byte.
  check(await create(body.replace("A", "Ä")), 413);
});

test("Creation rejects invalid fields before storing a record", async () => {
  const { create } = await fixture();
  const cases = {
    allowedViews: [0, 10001, 1.5, "1", undefined],
    expireIn: [-2, 0, 31536000001, 1.5, "1"],
    encryptedSecret: [
      Buffer.alloc(16).toString("base64"),
      "!".repeat(24),
      valid.encryptedSecret + "\n",
      "a2id-v2." + Buffer.alloc(16).toString("base64") + "." + valid.encryptedSecret,
      "a2id-v1." + Buffer.alloc(15).toString("base64") + "." + valid.encryptedSecret,
      "a2id-v1." + Buffer.alloc(16).toString("base64") + "." + valid.encryptedSecret + ".extra",
    ],
    iv: [
      ...[undefined, -1, 256, 1.5].map(value => ({ ...valid.iv, 0: value })),
      { ...valid.iv, 12: 0 },
    ],
    extra: [true],
  };
  for (const [field, values] of Object.entries(cases)) {
    for (const value of values) {
      const response = await create({ ...valid, [field]: value });
      assert.equal(response.status, 400, field + " = " + JSON.stringify(value));
      assert.equal(await response.text(), "");
    }
  }
});

test("Inclusive lifetime, view and IV bounds survive a round trip", async () => {
  const { create, request } = await fixture();
  check(await create({ ...valid, expireIn: 1 }), 201);
  const iv = { ...valid.iv, 11: 255 };
  const created = await create({ ...valid, iv, expireIn: 31536000000, allowedViews: 10000 });
  check(created, 201);
  const { link } = await created.json();
  const response = await request("/api/secret/" + link, { method: "POST" });
  check(response, 200);
  assert.deepEqual(await response.json(), {
    secret: valid.encryptedSecret, iv, viewsLeft: 9999,
  });
});

test("Only a POST to the exact API path consumes the single view", async () => {
  const { create, request } = await fixture();
  const { link } = await (await create(valid)).json();
  const path = "/api/secret/" + link;
  for (const method of ["GET", "HEAD", "OPTIONS", "PUT", "DELETE"]) {
    check(await request("/api/create", { method }), 405);
    check(await request(path, { method }), 405);
  }
  check(await request(path + "/", { method: "POST" }), 404);
  check(await request("/api/secret/invalid", { method: "POST" }), 404);
  check(await request("/secret/" + link, { method: "POST" }), 405);
  for (const route of ["/create", "/secret/" + link]) {
    const head = await request(route, { method: "HEAD" });
    check(head, 200);
    assert.equal(head.body, null);
    assert.ok(head.headers.has("content-security-policy"));
  }
  const root = await request("/", { method: "HEAD" });
  check(root, 303);
  assert.equal(root.headers.get("location"), "/create");
  const page = await request("/secret/" + link);
  assert.match(await page.text(), /<noscript>[^<]*JavaScript/);
  check(page, 200);
  assert.match(page.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
  check(await request(path, { method: "POST" }), 200);
  const spent = await request(path, { method: "POST" });
  check(spent, 404);
  assert.equal(await spent.text(), "");
});

test("HTTP redirects GET to HTTPS and refuses POST", async () => {
  const { request } = await testApi();
  // Exercise the non-local host policy over the same loopback connection.
  const headers = { Host: "example.test" };
  const redirect = await request("/create?x=1", { headers });
  check(redirect, 308);
  assert.equal(redirect.headers.get("location"), "https://example.test/create?x=1");
  check(await request("/api/create", { method: "POST", headers }), 400);
  const root = await request("/");
  check(root, 303);
  assert.equal(root.headers.get("location"), "/create");
});

test("A twelve-byte IV array is normalized to an indexed object", async () => {
  const { create, request } = await fixture();
  const { link } = await (await create({ ...valid, iv: Object.values(valid.iv) })).json();
  const response = await request("/api/secret/" + link, { method: "POST" });
  assert.deepEqual((await response.json()).iv, valid.iv);
});

test("A rate-limited retrieval leaves the last view available to another client", async () => {
  const { create, request, clientHeader } = await fixture();
  const { link } = await (await create(valid)).json();
  const path = "/api/secret/" + link;
  const missing = "/api/secret/" + crypto.randomUUID();
  await waitForRateWindow();
  for (let i = 0; i < 60; i++) check(await request(missing, { method: "POST" }), 404);
  check(await request(path, { method: "POST" }), 429);
  check(await request(path, { method: "POST", headers: { [clientHeader]: "192.0.2.42" } }), 200);
});

test("Concurrent retrieval respects the view limit and expired secrets are unavailable", async () => {
  const { request: get } = await testApi();
  const payload = await encrypt("test passphrase", "synthetic secret", "generated");
  async function create(expireIn: number, allowedViews: number) {
    const response = await get("/api/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, expireIn, allowedViews }),
    });
    assert.equal(response.status, 201);
    return "/api/secret/" + (await response.json()).link;
  }
  const consume = (path: string) => get(path, { method: "POST" });
  const path = await create(-1, 2);
  assert.equal((await get(path.slice(4))).status, 200);
  assert.equal((await get(path, { method: "HEAD" })).status, 405);
  const results = await Promise.all(Array.from({ length: 8 }, () => consume(path)));
  assert.equal(results.filter((r) => r.status === 404).length, 6);
  const views = [];
  for (const response of results.filter((r) => r.ok)) {
    assert.equal(response.headers.get("cache-control"), "no-store");
    const { secret, iv, viewsLeft } = await response.json();
    assert.equal(
      await decrypt(
        secret,
        new Uint8Array(Object.values(iv)),
        "test passphrase",
      ),
      "synthetic secret",
    );
    views.push(viewsLeft);
  }
  assert.deepEqual(views.sort(), [0, 1]);
  const expired = await create(50, 1);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal((await consume(expired)).status, 404);
});
