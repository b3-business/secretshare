import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { localWorker } from "./local.mjs";

const secret = "synthetic-message-93b1";
const passphrase = "synthetic-passphrase-41cf";
const wrong = "synthetic-wrong-82ac";

async function fixture(t) {
  const runtime = localWorker();
  t.after(() => runtime.dispose());
  const { origin } = await runtime.ready;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: "block" });
  context.setDefaultTimeout(10000);
  const requests = [];
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push({
      url: url.href,
      method: request.method(),
      headers: await request.allHeaders(),
      body: request.postData(),
    });
    if (url.origin !== origin) return route.abort();
    await route.continue();
  });
  const page = await context.newPage();
  await page.goto(origin + "/create");
  await page.getByRole("textbox", { name: "Secret", exact: true }).fill(secret);

  async function create() {
    await page.getByRole("button", { name: "Link erstellen" }).click();
    const link = new URL(await page.getByRole("textbox", { name: "Link", exact: true }).inputValue());
    assert.equal(link.origin, origin);
    assert.match(link.pathname, /^\/secret\/[a-f0-9-]+$/);
    return link;
  }

  function checkRequests(link, views, ...keys) {
    for (const request of requests) {
      assert.equal(new URL(request.url).origin, origin);
      const data = JSON.stringify(request);
      for (const value of [secret, ...keys]) {
        for (const token of [value, btoa(value)]) {
          assert.ok(!data.includes(token) && !data.includes(encodeURIComponent(token)),
            "Sensitive value found in browser request");
        }
      }
    }
    const api = requests.filter(r => new URL(r.url).pathname.startsWith("/api/"));
    assert.deepEqual(api.map(r => [r.method, r.url]), [
      ["POST", origin + "/api/create"],
      ...Array(views).fill(["POST", origin + "/api" + link.pathname]),
    ]);
    assert.deepEqual(Object.keys(JSON.parse(api[0].body)).sort(),
      ["allowedViews", "encryptedSecret", "expireIn", "iv"]);
    for (const request of api.slice(1)) assert.equal(request.body, null);
  }

  const retrieve = () => page.getByRole("button", { name: "Secret abrufen" }).click();
  return { page, create, retrieve, checkRequests };
}

test("Generated link decrypts once and then shows the exhausted-link error", async (t) => {
  const { page, create, retrieve, checkRequests } = await fixture(t);
  const link = await create();
  const encoded = new URLSearchParams(link.hash.slice(1)).get("encryptionKey");
  assert.ok(encoded);
  const key = atob(encoded);
  assert.ok(key);
  await page.goto(link.href);
  await retrieve();
  assert.equal(await page.getByRole("textbox", { name: "Secret", exact: true }).inputValue(), secret);
  await page.getByText("Keine weiteren Abrufe möglich.").waitFor();
  await page.reload();
  await retrieve();
  assert.match(await page.getByRole("alert").innerText(), /aufgebraucht/);
  checkRequests(link, 2, key);
});

test("Wrong passphrase spends one view and the correct passphrase decrypts the last", async (t) => {
  const { page, create, retrieve, checkRequests } = await fixture(t);
  await page.getByLabel("Maximale Abrufe").fill("2");
  await page.getByLabel("Eigene Passphrase verwenden").check();
  const password = page.getByLabel("Passphrase", { exact: true });
  await password.fill(passphrase);
  const link = await create();
  assert.equal(link.hash, "");
  await page.goto(link.href);
  await password.fill(wrong);
  await retrieve();
  assert.match(await page.getByRole("alert").innerText(),
    /Entschlüsselung fehlgeschlagen.*Verbleibende Abrufe: 1/);
  await password.fill(passphrase);
  await retrieve();
  assert.equal(await page.getByRole("textbox", { name: "Secret", exact: true }).inputValue(), secret);
  await page.getByText("Keine weiteren Abrufe möglich.").waitFor();
  checkRequests(link, 2, passphrase, wrong);
});
