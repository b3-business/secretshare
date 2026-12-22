import { Database } from "bun:sqlite";
import { test } from "bun:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("isolated binary serves assets and persists a single atomic view across restart", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "secretshare-"));
  const binary = join(cwd, "secretshare");
  copyFileSync("dist/secretshare", binary);
  async function run(check: (origin: string) => Promise<void>) {
    const child = Bun.spawn([binary], {
      cwd, env: { PORT: "0" }, stdout: "pipe", stderr: "inherit",
    });
    try {
      const { value } = await child.stdout.getReader().read();
      await check(new TextDecoder().decode(value).trim());
    } finally {
      child.kill();
      await child.exited;
    }
  }
  let link = "";
  try {
    const result = Bun.spawnSync([binary, "--licenses"], { cwd, timeout: 5000 });
    assert.equal(result.exitCode, 0);
    const notices = result.stdout.toString();
    for (const name of ["SecretShare contributors", "Bun " + Bun.version, "hash-wasm", "react-dom", "valibot", "i18next", "@tanstack/react-router"]) {
      assert.ok(notices.includes(name), name);
    }
    await run(async origin => {
      if (process.platform !== "win32") {
        assert.equal(statSync(join(cwd, "secretshare.sqlite")).mode & 0o777, 0o600);
      }
      const page = await fetch(origin + "create");
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.ok(html.includes("<textarea"));
      const paths = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)];
      assert.ok(paths.length);
      for (const [, path] of paths) {
        const asset = await fetch(new URL(path, origin));
        assert.match(asset.headers.get("content-type") ?? "", path.endsWith(".css") ? /css/ : /javascript/);
        assert.ok((await asset.text()).length);
      }
      const result = await fetch(origin + "api/create", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          encryptedSecret: Buffer.alloc(17).toString("base64"),
          iv: { ...new Uint8Array(12) }, expireIn: -1, allowedViews: 1,
        }),
      });
      assert.equal(result.status, 201);
      link = (await result.json() as { link: string }).link;
    });
    await run(async origin => {
      const take = () => fetch(origin + "api/secret/" + link, { method: "POST" });
      const lock = new Database(join(cwd, "secretshare.sqlite"));
      try {
        lock.exec("BEGIN IMMEDIATE");
        const busy = await take();
        assert.equal(busy.status, 503);
        assert.equal(busy.headers.get("cache-control"), "no-store");
      } finally {
        lock.close();
      }
      const responses = await Promise.all([take(), take()]);
      assert.deepEqual(responses.map(r => r.status).sort(), [200, 404]);
    });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}, 20000);
