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
await $`bun build --compile dist/main.ts --outfile dist/secretshare`;
