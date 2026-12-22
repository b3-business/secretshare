import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { localWorker } from "./local.mjs";
import { build } from "esbuild";

test("Worker round trip, concurrent views and expiry", async (t) => {
  const bundle = await build({
    entryPoints: ["src/utils/crypt.ts"],
    bundle: true,
    write: false,
    format: "esm",
  });
  const { encrypt, decrypt } = await import(
    "data:text/javascript;base64," +
      Buffer.from(bundle.outputFiles[0].contents).toString("base64")
  );
  // Inspect alarm state only in the test runtime.
  const script = readFileSync(
    ".cloudflare/output/v1/workers/default/bundle/index.js",
    "utf8",
  );
  const runtime = localWorker({
    script:
      script +
      `
    Secret.prototype.fetch = async function () {
      return Response.json(await this.ctx.storage.getAlarm());
    };
  `,
  });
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
