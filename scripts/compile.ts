import { rmSync } from "node:fs";
import { $ } from "bun";

const files = Array.from(new Bun.Glob("**/*").scanSync({ cwd: "dist/client" }))
  .filter(path => path !== "_headers");
const imports = files.map((path, i) =>
  `import file${i} from ${JSON.stringify("./client/" + path)} with { type: "file" };`);
const entries = files.map((path, i) => `[${JSON.stringify("/" + path)}, Bun.file(file${i})]`);
await Bun.write("dist/main.ts", `
  import { serve } from "../src/adapters/bun/index.ts";
  import start from "./server/server.js";
  ${imports.join("\n")}
  serve(start, new Map([${entries.join(",")}]));
`);

if (Bun.argv.includes("--all")) {
  // Remove the discontinued Intel Mac artifact from previous builds.
  rmSync("dist/release/secretshare-darwin-x64", { force: true });
  for (const os of ["linux", "darwin", "windows"]) {
    for (const arch of os === "darwin" ? ["arm64"] : ["x64", "arm64"]) {
      const target = `bun-${os}-${arch}`;
      const outfile = `dist/release/secretshare-${os}-${arch}${os === "windows" ? ".exe" : ""}`;
      await $`bun build --compile --target=${target} dist/main.ts --outfile ${outfile}`;
    }
  }
} else {
  await $`bun build --compile dist/main.ts --outfile dist/secretshare`;
}
