# SecretShare on Cloudflare Workers

This demo shares temporary messages. TanStack Start renders the German React UI.
Encryption and decryption run in the browser.
It uses the original AES-GCM format with a SHA-256-derived key. Generated
keys travel in the URL fragment (`/secret/<uuid>#&encryptionKey=...`).
Send custom passphrases separately. Use strong random passphrases because
the existing derivation permits fast offline guesses. Anyone with the full
generated link can read the message. Keep links out of logs and analytics.

## Storage and view limits

The Worker persists encrypted records. Requests for the same link must agree on who gets the
last view, even when they arrive simultaneously in different regions.
Workers KV is eventually consistent, so two readers could both see one
view remaining. A Durable Object serializes that decision per link.

Each UUID selects one SQLite Durable Object via `ctx.exports.Secret`.
It stores ciphertext, IV, deadline and remaining views. The synchronous
read and decrement run together. The final permitted POST clears the record and cancels its expiry alarm
before returning the ciphertext. Failed decryption and interrupted delivery still spend
a view. Every read checks expiry even if the cleanup alarm runs late.
The service accepts lifetimes up to 365 days. Logical deletion removes
the active record. Cloudflare documents a 30-day point-in-time recovery
window for SQLite Durable Objects, including their key-value data.
Treat deleted ciphertext and metadata as potentially recoverable during
that window. This is not a guarantee of physical erasure on day 30.
Restoring an older state may also restore spent views. Review [SQLite storage and recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
and [alarm retries](https://developers.cloudflare.com/durable-objects/api/alarms/).

## Local checks

Use Node 24+ and Bun 1.5.0. Run from the repository root.

```sh
bun install --frozen-lockfile
bun run knip
bun run build
bun run typecheck
bun run test:install
bun run test
bun run dev
```

CI runs the install, Knip, build, typecheck and test commands on pushes and pull
requests. It does not deploy. Run the build before testing so Miniflare
loads the current Worker bundle. For local development, `bun run dev`
builds once and prints a loopback URL. Restart after edits. Local data
does not persist across restarts.

### Entry points

- The Cloudflare CLI runs Vite with TanStack Start and React. The build
  generates `src/routeTree.gen.ts` from `src/routes/`. Keep the generated tree
  in version control and rebuild after adding or renaming routes.
- `worker.js` handles HTTPS, the root redirect and the JSON API. It hands
  page requests to Start with a per-request nonce for the hydration scripts.
  `src/router.tsx` creates a router for each request. The secret page reads
  the fragment after hydration and only submits on user interaction.
- Vite builds the client and server bundles, processes Tailwind CSS via
  PostCSS and copies `public/` into the Worker assets directory.
- `local.mjs` starts Miniflare and also provides the runtime for
  both test suites. It reads the entry module, compatibility settings and SQLite
  storage mode from the built Worker configuration. Bun imports
  `src/utils/crypt.ts` directly to test existing links and new round trips
  with synthetic data.

### Test commands

- `bun run test` runs both suites.
- `bun run test:api` runs the Bun integration tests, including Durable Object
  alarms, concurrent reads, expiry and rate limits. Bun imports the TypeScript
  crypto module directly. Requests use HTTP on Miniflare’s loopback port
  with redirects disabled. The redirect test sets a non-local Host header
  and checks Location without making a TLS connection. This suite needs
  no browser installation.
- `bun run test:install` installs the Chromium headless shell for Playwright.
  Run it after updating Playwright. On fresh Linux runners CI adds
  `--with-deps` to install system libraries.
- `bun run test:e2e` runs Playwright separately under Node. It starts its own
  loopback Worker, exercises generated links and custom passphrases, and
  checks request URLs, headers and bodies for the synthetic values.

Knip treats `local.mjs` as a development entry point. It discovers tests
through `package.json` and the Worker
through the Cloudflare configuration. Its Vite integration discovers the
Start router and route tree. Run `bun run knip --debug` to inspect
discovery after build changes.

## HTTP API

- POST /api/create requires application/json and exactly four fields.
  encryptedSecret is canonical Base64 with ciphertext and a 16-byte GCM
  tag. iv is a JSON object with indices 0 through 11 and byte values.
  The current validator also normalizes a 12-byte array to this object.
  expireIn is an integer from 1 through 31,536,000,000 ms (365 days)
  or -1 for one day. allowedViews is an integer from 1 through 10,000.
  The streaming request limit is 64 KiB including JSON. Success returns
  201 with a link UUID.
- POST /api/secret/:uuid returns secret, iv and viewsLeft or 404.
  GET and HEAD cannot consume a view. Opening the page spends no view.

Cloudflare limits POST attempts per IP and edge location to 10 creates
and 60 retrievals per minute using separate approximate counters. A shared
IP shares these limits. HTTP 429 includes Retry-After: 60. Rejected requests
do not consume a view. Page loads do not count.

## Privacy and transport

The Worker disables Workers Logs, invocation logs, Issues, traces and
Workers Logpush for all routes. Keep request bodies out of telemetry.
HTML and API responses specify no-store for browsers and Cloudflare.
HTTPS responses set one year of HSTS for this host only. Except on
loopback, HTTP GET redirects to HTTPS and HTTP writes are rejected.
Always distribute HTTPS links from the start.

Before release, verify zone cache bypass for /create, /secret/* and /api/*
on the configured host, including any cache overrides. Exclude these paths
from zone logs, external analytics and request capture. Verify the TLS
certificate and HTTPS settings. The Worker config cannot enforce these
account and zone settings.

## Deployment

The Worker serves https://secretshare.bjesuiter.dev through the configured
custom domain with workers.dev disabled. Use the Cloudflare account that
owns bjesuiter.dev. For staging, change both the Worker name and domain.

Before deploying, confirm account limits, retention and the privacy
settings above. Inspect the deployment plan and verify the SQLite
Durable Object class `Secret` and its namespace against the
[cf configuration](https://developers.cloudflare.com/cf/projects/cloudflare-config/).
Keep the production Worker and class names stable across releases.
No external KV, D1 or manual service binding is needed.

On staging, check HTTPS, both key modes, clipboard access, concurrent
reads, expiry and cache bypass with synthetic links. Deploy an approved
build with `bun run cf deploy`. Verify DNS, TLS and routing afterward.

Roll back code against the same namespace to preserve outstanding links.
If moving a hostname from a different store, freeze old writes and keep
reads available until all live links expire or are consumed. There is no
importer or fallback. Serving independent copies can reset view limits.
