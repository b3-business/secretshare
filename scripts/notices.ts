import { readFileSync } from "node:fs";
import { packageManager } from "../package.json";

export function notices() {
  const read = (path: string) => readFileSync(path, "utf8").trim();
  const version = packageManager.split("@")[1];
  if (Bun.version !== version) throw new Error(`Build with Bun ${version} to match the runtime notices`);
  const sections = [
    "# SecretShare third-party notices",
    read("dist/client/.vite/license.md"),
    read("dist/server/.vite/license.md"),
  ];
  // Worker code, generated CSS and server externals are outside Vite's license reports.
  for (const name of ["hash-wasm", "tailwindcss", "cookie-es", "isbot"]) {
    const dir = `node_modules/${name}`;
    const pkg = JSON.parse(read(dir + "/package.json"));
    sections.push(`## ${name} - ${pkg.version}\n\n${read(dir + "/LICENSE")}`);
  }
  sections.push(read("public/github.svg").split("-->")[0].replace("<!-- ", "## "));
  sections.push(`## Bun ${version}\n\nhttps://github.com/oven-sh/bun/blob/bun-v${version}/LICENSE.md`,
    read(`licenses/bun-${version}.md`));
  return sections.join("\n\n") + "\n";
}
