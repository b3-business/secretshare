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
