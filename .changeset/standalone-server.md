---
"secretshare": minor
---

Run SecretShare as a standalone Bun executable with embedded web assets and SQLite storage. Build Linux and Windows binaries for x64 and ARM64 and macOS binaries for Apple silicon with `bun run build:bun:all`. Cloudflare and standalone instances use separate stores, so existing links stay on their original deployment.

Each executable includes license notices accessible with `--licenses`. The macOS build is ad hoc signed and not notarized. Gatekeeper may block downloaded copies.
