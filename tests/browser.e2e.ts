import { spawn } from "node:child_process";
import { once } from "node:events";
import { argon2Sync, createDecipheriv } from "node:crypto";
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { chromium, type BrowserContextOptions, type Page } from "playwright";
import { localWorker } from "../scripts/local.ts";

const secret = "synthetic-message-93b1";
const passphrase = "synthetic-passphrase-41cf";
const wrong = "synthetic-wrong-82ac";

type CreatePayload = { encryptedSecret: string; iv: Record<string, number> };

declare global {
  interface Window {
    copies: string[];
  }
}

async function startServer(t: TestContext) {
  if (process.env.TEST_RUNTIME === "bun") {
    const child = spawn("./dist/secretshare", {
      env: { PORT: "0", DATABASE_PATH: ":memory:" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    t.after(async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const closed = once(child, "close");
      child.kill();
      await closed;
    });
    for await (const chunk of child.stdout) return new URL(chunk.toString().trim()).origin;
    throw new Error("Standalone server exited before announcing its URL");
  }
  const runtime = localWorker();
  t.after(() => runtime.dispose());
  const { origin } = await runtime.ready;
  return origin;
}

async function fixture(t: TestContext, options: BrowserContextOptions = {}) {
  const origin = await startServer(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ locale: "de-DE", ...options, serviceWorkers: "block" });
  context.setDefaultTimeout(10000);
  const requests: {
    url: string;
    method: string;
    headers: Record<string, string>;
    body: string | null;
  }[] = [];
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
    const masked = page.getByRole("textbox", { name: "Link verborgen" });
    assert.match(await masked.inputValue(), /^\*+$/);
    const open = page.getByRole("link", { name: "Link öffnen (neuer Tab)" });
    const hint = page.getByText(/Der Link ist verborgen/);
    async function checkDisabled() {
      assert.ok(await open.isDisabled());
      assert.ok(await open.locator("svg").isVisible());
      assert.equal(await open.getAttribute("href"), null);
      assert.ok(await hint.isVisible());
      assert.equal(await open.getAttribute("aria-describedby"), await hint.getAttribute("id"));
    }
    await checkDisabled();
    const toggle = page.getByRole("button", { name: "Link anzeigen" });
    assert.ok(await toggle.locator("svg").isVisible());
    async function checkLayout() {
      const field = await page.locator(".link-field").boundingBox();
      const text = await page.locator("#result-value").boundingBox();
      const eye = await page.locator(".link-field button").boundingBox();
      assert.ok(field && text && eye);
      assert.ok(text.x + text.width + 6 <= eye.x, "Keep the scrollbar clear of the focus ring");
      assert.ok(eye.x + eye.width + 16 <= field.x + field.width);
      assert.ok(eye.y >= field.y && eye.y + eye.height <= field.y + field.height);
    }
    assert.ok(await masked.evaluate(el => el instanceof HTMLTextAreaElement && el.rows >= 5));
    await checkLayout();
    await toggle.click();
    await checkLayout();
    const link = new URL(await page.getByRole("textbox", { name: "Link", exact: true }).inputValue());
    assert.ok(await open.isEnabled());
    assert.ok(await open.locator("svg").isVisible());
    assert.equal(await open.getAttribute("href"), link.href);
    assert.equal(await open.getAttribute("target"), "_blank");
    assert.ok(await hint.isHidden());
    await page.getByRole("button", { name: "Link verbergen" }).click();
    await checkDisabled();
    assert.match(await masked.inputValue(), /^\*+$/);
    assert.equal(link.origin, origin);
    assert.match(link.pathname, /^\/secret\/[a-f0-9-]+$/);
    return link;
  }

  function checkRequests(link: URL, views: number, ...keys: string[]) {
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
    assert.ok(api[0].body);
    assert.deepEqual(Object.keys(JSON.parse(api[0].body)).sort(),
      ["allowedViews", "encryptedSecret", "expireIn", "iv"]);
    for (const request of api.slice(1)) assert.equal(request.body, null);
  }

  const retrieve = () => page.getByRole("button", { name: "Secret abrufen" }).click();
  const workerLoads = () => requests.filter(r => /argon2\.worker-|\.wasm$/.test(r.url)).length;
  function payload(): CreatePayload {
    const body = requests.filter(r => r.url.endsWith("/api/create")).at(-1)?.body;
    assert.ok(body);
    return JSON.parse(body);
  }
  return { page, create, retrieve, checkRequests, workerLoads, payload, origin };
}

async function checkBackLink(page: Page) {
  const card = page.getByRole("main");
  const back = card.getByRole("link", { name: "Neues Secret erstellen", exact: true });
  assert.equal(await back.getAttribute("href"), "/create");
  assert.ok(await back.locator("svg").isVisible());
  const link = await back.boundingBox();
  const heading = await card.getByRole("heading", { level: 1 }).boundingBox();
  assert.ok(link && heading);
  assert.ok(link.y + link.height <= heading.y);
  assert.ok(Math.abs(link.x - heading.x) < 2);
}

test("Generated link decrypts once and then shows the exhausted-link error", async (t) => {
  const { page, create, retrieve, checkRequests, workerLoads, payload } = await fixture(t);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => {
    window.copies = [];
    Object.defineProperty(navigator.clipboard, "writeText", {
      value: async (value: string) => { window.copies.push(value); },
    });
  });
  const link = await create();
  assert.deepEqual(await page.evaluate(() => window.copies), [link.href]);
  await page.getByText("Link kopiert.").waitFor();
  await checkResponsiveLayout(page, "copy success");
  await checkBackLink(page);
  const copy = page.getByRole("button", { name: "Link kopieren", exact: true });
  assert.ok(await copy.locator("svg").isVisible());
  await copy.click();
  assert.deepEqual(await page.evaluate(() => window.copies), [link.href, link.href]);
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
  await checkBackLink(page);
  checkRequests(link, 2, key);
  assert.equal(workerLoads(), 0);
  assert.ok(!payload().encryptedSecret.includes("."));
});

test("Wrong passphrase spends one view and the correct passphrase decrypts the last", async (t) => {
  const { page, create, retrieve, checkRequests, workerLoads, payload } = await fixture(t);
  await page.getByLabel("Maximale Abrufe").fill("2");
  await page.getByLabel("Eigene Passphrase verwenden").check();
  const password = page.getByLabel("Passphrase", { exact: true });
  await password.fill(passphrase);
  const link = await create();
  assert.equal(link.hash, "");
  assert.equal(workerLoads(), 1);
  verifyArgon(payload());
  await page.goto(link.href);
  await password.fill(wrong);
  assert.equal(workerLoads(), 1);
  await retrieve();
  assert.match(await page.getByRole("alert").innerText(),
    /Entschlüsselung fehlgeschlagen.*Verbleibende Abrufe: 1/);
  await password.fill(passphrase);
  await retrieve();
  assert.equal(await page.getByRole("textbox", { name: "Secret", exact: true }).inputValue(), secret);
  await page.getByText("Keine weiteren Abrufe möglich.").waitFor();
  checkRequests(link, 2, passphrase, wrong);
  assert.equal(workerLoads(), 3);
});

// Cross-check the browser output with Node's independent implementation.
function verifyArgon({ encryptedSecret, iv }: CreatePayload) {
  const [version, salt, body] = encryptedSecret.split(".");
  assert.equal(version, "a2id-v1");
  const nonce = Buffer.from(salt, "base64");
  assert.equal(nonce.length, 16);
  const key = argon2Sync("argon2id", {
    message: passphrase, nonce, memory: 65536, passes: 3, parallelism: 4, tagLength: 32,
  });
  const bytes = Buffer.from(body, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(Object.values(iv)));
  decipher.setAuthTag(bytes.subarray(-16));
  const result = Buffer.concat([decipher.update(bytes.subarray(0, -16)), decipher.final()]);
  assert.ok(result.toString() === secret);
}

test("Passphrase mode loads only on submit and generates fresh salts", async (t) => {
  const { page, create, payload, workerLoads, origin } = await fixture(t);
  const salts = new Set();
  for (let i = 0; i < 2; i++) {
    if (i) {
      await page.goto(origin + "/create");
      await page.getByRole("textbox", { name: "Secret", exact: true }).fill(secret);
    }
    await page.getByLabel("Eigene Passphrase verwenden").check();
    await page.getByLabel("Passphrase", { exact: true }).fill(passphrase);
    assert.equal(workerLoads(), i);
    await create();
    salts.add(payload().encryptedSecret.split(".")[1]);
  }
  assert.equal(salts.size, 2);
});

test("Blocked Argon2 worker prevents creation and explains a consumed view", async (t) => {
  const { page, create, retrieve, checkRequests } = await fixture(t);
  await page.getByLabel("Eigene Passphrase verwenden").check();
  const password = page.getByLabel("Passphrase", { exact: true });
  await password.fill(passphrase);
  const pattern = "**/argon2.worker-*.js";
  await page.route(pattern, route => route.abort());
  await page.getByRole("button", { name: "Link erstellen" }).click();
  assert.match(await page.getByRole("alert").innerText(), /Argon2id.*WebAssembly/);
  await page.unroute(pattern);
  const link = await create();
  await page.goto(link.href);
  await page.route(pattern, route => route.abort());
  await password.fill(passphrase);
  await retrieve();
  assert.match(await page.getByRole("alert").innerText(), /Argon2id.*Keine weiteren Abrufe/);
  checkRequests(link, 1, passphrase);
});

test("Pre-Argon2 passphrase link decrypts without a worker", async (t) => {
  const { page, origin, retrieve, workerLoads } = await fixture(t);
  const response = await page.request.post(origin + "/api/create", { data: {
    encryptedSecret: "4W0Xy/B8apgK5S5yKi+2tM8f5KyzJVUxW18U4/6FPN4nBITUtg==",
    iv: [4, 90, 0, 12, 145, 204, 215, 241, 93, 169, 136, 130],
    allowedViews: 1, expireIn: -1,
  } });
  await page.goto(origin + "/secret/" + (await response.json()).link);
  await page.getByLabel("Passphrase", { exact: true }).fill("test passphrase");
  await retrieve();
  assert.ok(await page.getByRole("textbox", { name: "Secret", exact: true }).inputValue() === "synthetic secret 🔑");
  assert.equal(workerLoads(), 0);
});

test("Blocked clipboard leaves the link masked and allows manual reveal", async (t) => {
  const { page } = await fixture(t);
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await page.getByRole("button", { name: "Link erstellen" }).click();
  await page.getByText(/Blende den Link ein/).waitFor();
  assert.match(await page.getByLabel("Link verborgen").inputValue(), /^\*+$/);
  await page.getByRole("button", { name: "Link anzeigen" }).press("Enter");
  await page.getByText(/Markiere den Text/).waitFor();
  assert.match(await page.getByRole("textbox", { name: "Link", exact: true }).inputValue(), /#&encryptionKey=/);
});

async function checkResponsiveLayout(page: Page, state: string) {
  for (const width of [1440, 768, 501, 500, 414, 390, 375, 366, 365, 320, 300]) {
    await page.setViewportSize({ width, height: 720 });
    const problems = await page.evaluate((width) => {
      const issues = [];
      const trigger = document.querySelector("header [role=combobox]")?.getBoundingClientRect();
      const icon = document.querySelector("header [role=combobox] svg")?.getBoundingClientRect();
      if (!trigger || !icon || trigger.right - icon.right < 12 ||
          Math.abs(trigger.top + trigger.height / 2 - icon.top - icon.height / 2) > 0.5) {
        issues.push("language icon alignment");
      }
      const root = document.documentElement;
      if (root.clientWidth !== width || root.scrollWidth > width) issues.push("viewport");
      const main = document.querySelector("main")?.getBoundingClientRect();
      const footer = document.querySelector("footer");
      if (!main || !footer) return ["missing main or footer"];
      if (footer.getBoundingClientRect().top < main.bottom) {
        issues.push("footer overlaps card");
      }
      for (const el of document.querySelectorAll("header a, main > *, input, select, textarea, button, main a, footer > *")) {
        const rect = el.getBoundingClientRect();
        const inside = el.closest("main");
        if (rect.left < (inside ? main.left : 0) || rect.right > (inside ? main.right : width)) {
          issues.push(el.tagName + " outside container");
        }
        if (!el.matches("input") && el.scrollWidth > el.clientWidth + 1) {
          issues.push(el.tagName + " horizontal overflow");
        }
        if (el.matches("button, a, select, input:not([type=checkbox])") && rect.height < 44) {
          issues.push(el.tagName + " small target");
        }
      }
      for (const pair of document.querySelectorAll(".pair")) {
        const [a, b] = Array.from(pair.children, el => el.getBoundingClientRect());
        if (width < 366 ? a.bottom > b.top : a.right > b.left || a.top !== b.top) {
          issues.push("field alignment");
        }
      }
      const link = document.querySelector(".link-field textarea");
      if (link) {
        if (link.scrollHeight > link.clientHeight + 1) issues.push("link clipped");
        if (!link.parentElement || !link.nextElementSibling) return ["missing link controls"];
        const field = link.parentElement.getBoundingClientRect();
        const eye = link.nextElementSibling.getBoundingClientRect();
        if (eye.left < link.getBoundingClientRect().right + 6 ||
            eye.right + 16 > field.right || eye.top < field.top || eye.bottom > field.bottom) {
          issues.push("visibility toggle overlaps text or escapes field");
        }
      }
      return issues;
    }, width);
    assert.deepEqual(problems, [], state + " at " + width + "px: " + problems.join(", "));
  }
}

test("Responsive layout from 300px through desktop with touch and keyboard", async (t) => {
  const { page, origin, retrieve } = await fixture(t, {
    isMobile: true, hasTouch: true, viewport: { width: 300, height: 640 },
  });
  const longSecret = secret.repeat(100);
  await page.getByLabel("Secret", { exact: true }).fill(longSecret);
  await checkResponsiveLayout(page, "create");
  await page.getByLabel("Gültig für").selectOption("custom");
  const checkbox = page.getByRole("checkbox");
  await checkbox.tap();
  await page.locator("input[type=password]").fill(passphrase.repeat(5));
  await page.getByLabel("Minuten").fill("0");
  const submit = page.getByRole("button", { name: "Link erstellen" });
  await submit.press("Enter");
  await page.getByRole("alert").waitFor();
  assert.ok(await page.getByLabel("Stunden", { exact: true }).evaluate(el => el.matches(":focus-visible")));
  await checkResponsiveLayout(page, "optional fields and validation");
  await page.getByLabel("Minuten").fill("30");
  await checkbox.tap();
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await submit.tap();
  await page.getByText(/Blende den Link ein/).waitFor();
  await checkResponsiveLayout(page, "masked link and copy hint");
  await checkBackLink(page);
  await page.getByRole("button", { name: "Link anzeigen" }).tap();
  await page.getByText(/Markiere den Text/).waitFor();
  await checkResponsiveLayout(page, "visible link and copy hint");
  const url = await page.getByLabel("Link", { exact: true }).inputValue();
  await page.goto(url);
  await page.getByRole("button", { name: "Secret abrufen" }).waitFor();
  await checkResponsiveLayout(page, "retrieve");
  await retrieve();
  assert.equal(await page.locator("#result-value").inputValue(), longSecret);
  await checkResponsiveLayout(page, "long result");
  await page.reload();
  await retrieve();
  await page.getByRole("alert").waitFor();
  await checkResponsiveLayout(page, "exhausted link");
  await page.goto(url.split("#")[0]);
  await page.getByLabel("Passphrase", { exact: true }).waitFor();
  await checkResponsiveLayout(page, "passphrase");
  await page.goto(origin + "/secret/00000000-0000-4000-8000-000000000000#encryptionKey=!");
  await page.getByRole("heading", { name: "Link unvollständig" }).waitFor();
  await checkResponsiveLayout(page, "incomplete link");
  await page.goto(origin + "/missing");
  await page.getByRole("heading", { name: "Seite nicht gefunden" }).waitFor();
  await checkResponsiveLayout(page, "404");
  await checkBackLink(page);
  await page.getByRole("link", { name: "Neues Secret erstellen" }).tap();
  await page.waitForURL(origin + "/create");
});

test("Language changes preserve inputs, results and the decryption fragment", async (t) => {
  const { page } = await fixture(t);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.getByLabel("Maximale Abrufe").fill("2");
  await page.getByRole("combobox", { name: "Sprache" }).click();
  await page.getByRole("option", { name: "English" }).click();
  await page.getByRole("heading", { name: "Share a secret" }).waitFor();
  assert.equal(await page.title(), "Share a secret – SecretShare");
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  assert.equal(await page.getByLabel("Maximum views").inputValue(), "2");
  assert.equal(await page.locator("textarea").inputValue(), secret);
  await page.getByRole("button", { name: "Create link" }).click();
  await page.getByText(/24 hours.*2 views/).waitFor();
  await page.getByRole("button", { name: "Show link" }).click();
  const link = await page.locator("textarea").inputValue();
  assert.match(link, /#&encryptionKey=/);
  await page.goto(link);
  await page.getByRole("combobox", { name: "Language" }).click();
  await page.getByRole("option", { name: "Deutsch" }).click();
  assert.equal(page.url(), link);
  await page.getByRole("button", { name: "Secret abrufen" }).click();
  await page.getByText("Verbleibende Abrufe: 1").waitFor();
  await page.getByRole("combobox", { name: "Sprache" }).click();
  await page.getByRole("option", { name: "English" }).click();
  await page.getByText("1 view left.").waitFor();
  assert.equal(await page.locator("textarea").inputValue(), secret);
  await page.goto(link.split("#")[0] + "#&encryptionKey=!");
  await page.reload();
  await page.getByRole("heading", { name: "Incomplete link" }).waitFor();
  await page.getByRole("link", { name: "SecretShare" }).click();
  await page.getByRole("heading", { name: "Share a secret" }).waitFor();
  assert.deepEqual(errors, []);
});

test("Browser language applies until a manual choice overrides it", async (t) => {
  const { page } = await fixture(t, { locale: "en-GB" });
  await page.getByRole("heading", { name: "Share a secret" }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("language")), null);
  await page.getByRole("combobox", { name: "Language" }).click();
  await page.getByRole("option", { name: "Deutsch" }).click();
  await page.reload();
  await page.getByRole("heading", { name: "Secret teilen" }).waitFor();
  assert.equal(await page.getByLabel("Sprache").innerText(), "Deutsch");
});

test("Unsupported browser languages fall back to German", async (t) => {
  const { page } = await fixture(t, { locale: "fr-FR" });
  assert.equal(await page.getByLabel("Sprache").innerText(), "Deutsch");
});

test("Truncated keys cost no view and correcting the fragment resets the form", async (t) => {
  const { page, create, retrieve, checkRequests } = await fixture(t);
  const link = await create();
  const base = link.origin + link.pathname;

  const incomplete = page.getByRole("heading", { name: "Link unvollständig" });
  for (const url of [link.href.slice(0, -4), base + "#&encryptio", base + "#&"]) {
    await page.goto(url);
    await incomplete.waitFor();
    assert.equal(await page.getByRole("button", { name: "Secret abrufen" }).count(), 0);
    assert.equal(await page.locator('input[type="password"]').count(), 0);
  }
  await page.goto(base);
  const password = page.getByLabel("Passphrase", { exact: true });
  await password.fill(wrong);
  await page.goto(base + "#encryptionKey=" + btoa("!".repeat(32)));
  await incomplete.waitFor();
  await page.goto(base);
  await password.waitFor();
  await page.goto(link.href.slice(0, -1));
  await incomplete.waitFor();
  checkRequests(link, 0);
  await page.goto(link.href);
  await retrieve();
  await page.getByText("Keine weiteren Abrufe möglich.").waitFor();
  await page.goto(base);
  await password.waitFor();
  assert.equal(await password.inputValue(), "");
  assert.equal(await page.getByText("Keine weiteren Abrufe möglich.").count(), 0);
  checkRequests(link, 1);
});

test("A retrieval error follows the selected language", async (t) => {
  const { page, create } = await fixture(t);
  const link = await create();
  await page.goto(link.href);
  await page.route("**/api/secret/*", route => route.abort());
  await page.getByRole("button", { name: "Secret abrufen" }).click();
  await page.getByText(/Abruf fehlgeschlagen/).waitFor();
  await page.getByRole("combobox", { name: "Sprache" }).click();
  await page.getByRole("option", { name: "English" }).click();
  await page.getByText(/Retrieval failed/).waitFor();
});
