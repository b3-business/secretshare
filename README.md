# SecretShare on Cloudflare Workers

This demo shares temporary messages. TanStack Start renders the German React UI.
Encryption and decryption run in the browser.
The default is a random 24-byte key, Base64-encoded and hashed with
SHA-256 as before. The key travels in the URL fragment
(`/secret/<uuid>#&encryptionKey=...`). Anyone with that link can read
the message. Keep links out of logs and analytics. Send strong custom
passphrases separately. Both modes use AES-256-GCM with a fresh random
12-byte IV and a 16-byte authentication tag.

## Passphrase format and compatibility

New custom passphrases use `a2id-v1.<salt>.<ciphertext-and-tag>`.
Both fields are canonical Base64. Each encryption generates an independent
16-byte random salt. Version 1 fixes Argon2id v19 over UTF-8 bytes with
65,536 KiB of memory, three passes, four lanes and 32 output bytes
([RFC 9106, section 4](https://www.rfc-editor.org/rfc/rfc9106.html#section-4),
second profile). Changing parameters requires a new format version.
The server sees the format and salt. It receives no key or passphrase.

Unprefixed canonical Base64 selects the original SHA-256 derivation for
generated keys and older passphrase links. Periods cannot occur in Base64.
Older passphrases remain susceptible to fast offline guessing. Unknown
versions and malformed envelopes fail validation. A rollback to a client
or API predating this format will break new passphrase links.

Vite bundles hash-wasm and its embedded WASM into a same-origin Web Worker.
Only a custom submission or a versioned retrieval starts it, off the UI
thread. Four lanes do not require four browser threads. CSP permits
same-origin workers. The document script policy keeps its nonce and
requires no eval permission. The separate worker asset must allow WASM
compilation if a CSP is added to its response. The worker terminates
after derivation or a 30-second timeout. Loading or memory failures stop
the operation without fallback. A retrieval has already spent a view
when the browser learns the format.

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

Use Node 24.7+ and Bun 1.5.0. Run from the repository root.

```sh
bun install --frozen-lockfile
bun run knip
bun run build
bun run typecheck
bun run test:install
bun run test
bun run dev
```

GitHub Actions is disabled for this repository. Run the checks above locally
before deploying. Run the build before testing so Miniflare
loads the current Worker bundle. For local development, `bun run dev`
builds once and prints a loopback URL. Restart after edits. Local data
does not persist across restarts.

### Entry points

React components live in `src/components/`, with global styles in `src/styles.css`.
The Cloudflare Worker and its request helpers live in `src/worker/`.
Both test suites and their shared test helpers live in `tests/`.

- The Cloudflare CLI runs Vite with TanStack Start and React. The build
  generates `src/routeTree.gen.ts` from `src/routes/`. Keep the generated tree
  in version control and rebuild after adding or renaming routes.
- `src/worker/index.js` handles HTTPS, the root redirect and the JSON API. It hands
  page requests to Start with a per-request nonce for the hydration scripts.
  `src/router.tsx` creates a router for each request. The secret page reads
  the fragment after hydration and only submits on user interaction.
- Vite builds the client and server bundles, processes Tailwind CSS v4 with
  `@tailwindcss/vite` and copies `public/` into the Worker assets directory.
  Define theme colors in the `@theme` block in `src/styles.css`.
- `scripts/local.mjs` starts Miniflare and also provides the runtime for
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
  Run it after updating Playwright. On fresh Linux systems, add
  `--with-deps` to install system libraries.
- `bun run test:e2e` runs Playwright separately under Node. It starts its own
  loopback Worker, exercises generated links and custom passphrases, and
  checks request URLs, headers and bodies for the synthetic values.
  It also checks worker loading, failure handling, salt freshness, an old
  link and interoperability with Node's native Argon2id.

Knip treats `scripts/local.mjs` as a development entry point. It discovers tests
through `package.json` and the Worker
through the Cloudflare configuration. Its Vite integration discovers the
Start router and route tree. Run `bun run knip --debug` to inspect
discovery after build changes.

## HTTP API

- POST /api/create requires application/json and exactly four fields.
  encryptedSecret contains either the versioned envelope above or canonical
  Base64 with ciphertext and a 16-byte GCM tag. iv is a JSON object with indices 0 through 11 and byte values.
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

### Footer build time

Vite embeds the build timestamp in both bundles. The footer displays it
in German local time (Europe/Berlin, MEZ or MESZ). Redeploying an existing
bundle or rolling back preserves its original build time. The footer
requires no Cloudflare credentials or runtime API requests.
