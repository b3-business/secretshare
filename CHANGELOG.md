# secretshare

## 2.0.1

### Patch Changes

- Fix the alignment and spacing of the language selector arrow on mobile and desktop. No migration is required.

## 2.0.0

### Major Changes

- 5fe4810: Move from Deno and Fresh to Cloudflare Workers with one SQLite Durable Object per secret. API clients must use POST instead of GET for /api/secret/:uuid. Before switching stores, stop new writes on the old deployment and keep it available for reads until outstanding links expire or are consumed.

  Send POST /api/create as application/json (64 KiB maximum including JSON overhead). Supply exactly encryptedSecret (Base64 ciphertext or supported passphrase envelope), iv (12 integer bytes as an array or an object keyed 0 through 11), expireIn (-1 for the 24-hour default or 1–31536000000 milliseconds, up to 365 days) and allowedViews (1–10000). Use JSON integers for both limits. Handle API errors by HTTP status because error bodies are empty.

### Minor Changes

- 5c04bb0: SecretShare supports German and English. A saved language choice overrides browser preferences. Unsupported languages fall back to German.
- 5fe4810: Derive custom passphrase keys with Argon2id in a browser worker loaded on demand. Link-only sharing continues to use a random key.
- 1708efc: Keep the standalone server on loopback (127.0.0.1) behind an HTTPS reverse proxy. Enable TRUST_PROXY=1 only if the proxy is the sole entry point and overwrites X-Real-IP and X-Forwarded-Proto. Set DATABASE_PATH to persistent SQLite storage in a private directory. New Unix databases use mode 0600. Restrict existing files and backups separately. Encrypt backups and limit retention because restoring an older snapshot can make consumed secrets available again.
- 5fe4810: Redesign the German sharing and retrieval screens for mobile and desktop. Mask generated links until revealed, keep copy and open actions available, and show the build time and source link in the footer. Update the favicon and document sharing, retrieval and troubleshooting.
- 9a6d7aa: Run SecretShare as a standalone Bun executable with embedded web assets and SQLite storage. Build Linux and Windows binaries for x64 and ARM64 and macOS binaries for Apple silicon with `bun run build:bun:all`. Cloudflare and standalone instances use separate stores, so existing links stay on their original deployment.

  Each executable includes license notices accessible with `--licenses`. The macOS build is ad hoc signed and not notarized. Gatekeeper may block downloaded copies.

### Patch Changes

- 5fe4810: Prevent submission before the app loads. Improve keyboard focus, accessible instructions, clipboard feedback and messages for exhausted secrets. Share form limits with the Worker.
- 5fe4810: Move the UI to React and TanStack Start with Vite and Tailwind CSS 4. Organize application, Worker and test code into dedicated directories, update hash-wasm and Miniflare, and convert local scripts and tests to TypeScript. Add Knip and expand CI coverage with Worker API and Chromium tests down to 300 CSS pixels.
- eb4dca4: Reject incomplete link fragments before requesting a secret so a truncated key does not spend a view. Links without a fragment still prompt for a passphrase.
- 0cf6c76: Use HEAD on /create for monitoring without consuming a secret. SecretShare now explains why JavaScript is required and warns that an interrupted retrieval may already have counted. The standalone server retries failed periodic SQLite cleanup on the next tick.
- 5fe4810: Validate request bodies and secret IDs, enforce HTTPS outside local development, disable response caching and Worker logging, and rate-limit creation and retrieval separately per IP.
- 5fe4810: Enforce view limits even during simultaneous reads. Delete secrets on the final retrieval and clean up expired records automatically.
