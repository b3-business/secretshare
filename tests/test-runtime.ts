import { onTestFinished } from "bun:test";
import { localWorker } from "../scripts/local.ts";

export async function testWorker(source = "") {
  const runtime = localWorker(source);
  onTestFinished(() => runtime.dispose());
  const { origin } = await runtime.ready;
  const request = (path: string, options?: RequestInit) =>
    fetch(origin + path, { ...options, redirect: "manual" });
  return { runtime, request };
}

export async function waitForRateWindow() {
  // Miniflare resets counters at whole minutes. Keep the burst in one window.
  const remaining = 60_000 - (Date.now() % 60_000);
  if (remaining < 2_000) {
    await new Promise((resolve) => setTimeout(resolve, remaining + 10));
  }
}

export async function testApi() {
  if (process.env.TEST_RUNTIME !== "bun") {
    return { request: (await testWorker()).request, clientHeader: "CF-Connecting-IP" };
  }
  const child = Bun.spawn(["./dist/secretshare"], {
    env: { PORT: "0", DATABASE_PATH: ":memory:", TRUST_PROXY: "1" },
    stdout: "pipe", stderr: "inherit",
  });
  onTestFinished(async () => {
    child.kill();
    await child.exited;
  });
  const { value } = await child.stdout.getReader().read();
  const { origin } = new URL(new TextDecoder().decode(value).trim());
  const request = (path: string, options?: RequestInit) =>
    fetch(origin + path, { ...options, redirect: "manual" });
  return { request, clientHeader: "X-Real-IP" };
}
