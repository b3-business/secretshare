import test from "node:test";
import assert from "node:assert/strict";
import { localWorker } from "./local.mjs";
import { encrypt, decrypt } from "./src/utils/crypt.ts";

test("Start renders pages and serves assets with a fresh script nonce", async (t) => {
  const runtime = localWorker();
  t.after(() => runtime.dispose());
  const get = (path) => runtime.dispatchFetch("https://example.test" + path);
  const create = await get("/create");
  assert.equal(create.status, 200);
  assert.equal(create.headers.get("cache-control"), "no-store");
  const policy = create.headers.get("content-security-policy");
  const nonce = policy.match(/'nonce-([^']+)'/)[1];
  assert.match(policy, /form-action 'none'/);
  const html = await create.text();
  assert.match(html, /<title>Secret teilen – SecretShare<\/title>/);
  assert.match(html, /<textarea[^>]*aria-describedby="size"/);
  assert.match(html, /<small id="size">Bis zu etwa 48 KB/);
  assert.match(html, /<span[^>]*role="status"/);
  assert.match(html, /<fieldset[^>]* disabled/);
  assert.match(html, /<button[^>]*type="submit"[^>]* disabled/);
  const scripts = html.match(/<script[^>]*>/g);
  assert.ok(scripts.length > 0);
  for (const tag of scripts) assert.ok(tag.includes(`nonce="${nonce}"`));
  for (const [, path] of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
    const asset = await get(path);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get("content-type"), /javascript|css/);
    await asset.body.cancel();
  }
  const secret = await get("/secret/example");
  assert.equal(secret.status, 200);
  assert.ok(!secret.headers.get("content-security-policy").includes(nonce));
  assert.match(await secret.text(), /<title>Secret abrufen – SecretShare<\/title>/);
  const missing = await get("/missing");
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /<title>Seite nicht gefunden – SecretShare<\/title>/);
});

test("Decrypt existing links and reject incorrect passphrases", async () => {
  // Captured with the previous client using synthetic data.
  const ciphertext = "4W0Xy/B8apgK5S5yKi+2tM8f5KyzJVUxW18U4/6FPN4nBITUtg==";
  const iv = new Uint8Array([4, 90, 0, 12, 145, 204, 215, 241, 93, 169, 136, 130]);
  assert.equal(await decrypt(ciphertext, iv, "test passphrase"), "synthetic secret 🔑");
  assert.equal(await decrypt(ciphertext, iv, "wrong passphrase"), false);
});

test("Worker round trip, concurrent views and expiry", async (t) => {
  // Inspect alarm state only in the test runtime.
  const runtime = localWorker(`
    Secret.prototype.fetch = async function () {
      return Response.json(await this.ctx.storage.getAlarm());
    };
  `);
  t.after(() => runtime.dispose());
  const get = (path, options) =>
    runtime.dispatchFetch("https://example.test" + path, options);
  const payload = await encrypt("test passphrase", "synthetic secret");
  async function create(expireIn, allowedViews) {
    const response = await get("/api/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, expireIn, allowedViews }),
    });
    assert.equal(response.status, 201);
    return "/api/secret/" + (await response.json()).link;
  }
  const consume = (path) => get(path, { method: "POST" });
  const single = await create(-1, 1);
  const namespace = await runtime.getDurableObjectNamespace("SECRET");
  const stub = namespace.get(namespace.idFromName(single.split("/").pop()));
  const alarm = async () => (await stub.fetch("https://test.local/")).json();
  assert.ok((await alarm()) > Date.now());
  assert.equal((await consume(single)).status, 200);
  assert.equal(await alarm(), null);
  assert.equal((await consume(single)).status, 404);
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
