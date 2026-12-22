import { readFileSync, writeFileSync } from "node:fs";

const assets = {};
for (const [file, type] of Object.entries({
  "client.js": "text/javascript",
  "styles.css": "text/css",
  "favicon.ico": "image/x-icon",
  "logo.svg": "image/svg+xml",
})) {
  assets["/" + file] = [type, readFileSync("dist/" + file, "base64")];
}
writeFileSync("dist/assets.js", "export default " + JSON.stringify(assets));
