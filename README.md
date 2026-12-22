# SecretShare

[Share a secret](https://secretshare.bjesuiter.dev/create) · [Read a secret](#read-a-secret) · [Run locally](#run-locally) · [Technical reference](#technical-reference)

SecretShare lets you send a password, token, or private message as a temporary
link. Your browser encrypts the text before uploading it. By default, the link
expires after **24 hours or one retrieval**, whichever comes first.

The app is in German. The steps below use the labels you’ll see on screen.

## Share a secret

1. [Open SecretShare](https://secretshare.bjesuiter.dev/create) and enter your
   text in **Secret** (up to about 48 KB).
2. Choose how long the link should work under **Gültig für**. For a custom
   duration, select **Eigene Dauer** and enter hours and minutes. You can set
   anything from one minute to 365 days.
3. Set **Maximale Abrufe** to the number of times the message can be retrieved
   (1 to 10,000).
   Everyone with the link shares this limit.
4. Choose how the recipient will unlock the message.
   - **Link alone** (default) — Anyone with the complete link can read the
     message. Treat the link like the secret itself.
   - **Link and passphrase** — Check **Eigene Passphrase verwenden** and enter
     a strong, unique passphrase. Send it through a different channel, for
     example by phone if you send the link by email.
5. Select **Link erstellen**. The app hides the link on screen and tries to
   copy it automatically. When you see **Link kopiert.**, paste it into a
   private message to the recipient.

If copying fails, try **Link kopieren**. You can also select the eye icon
(**Link anzeigen**) and copy the full link manually, including everything
after the `#` if present.

## Read a secret

**Opening the link does not use a retrieval.** You can open the page and
wait until you’re ready to read the message.

1. If you see **Passphrase**, enter the passphrase the sender gave you.
   If you weren’t expecting a passphrase, ask the sender for the full link
   before continuing. Part of the link may be missing.
2. Select **Secret abrufen**. The server counts the retrieval before your
   browser decrypts the message. **A wrong passphrase uses a retrieval**,
   and an interrupted download can use one too.
3. Use **Secret kopieren** if you need to save the message before closing
   the page. **Keine weiteren Abrufe möglich** means you’re looking at the
   last copy available through this link.

The limit controls how often SecretShare delivers the message. Recipients
can still save or forward what they’ve read. For details about what remains
in backups after expiry, see [Storage and view limits](#storage-and-view-limits).

### Having trouble?

| What you see | What to do |
| --- | --- |
| **Link unvollständig** | Ask the sender to copy and resend the complete link. |
| **Entschlüsselung fehlgeschlagen** | Check the link or passphrase with the sender. Look at **Verbleibende Abrufe** before trying again. |
| **Secret nicht verfügbar** | If the link has expired or all retrievals are used, ask the sender to create a new link. |
| **Zu viele Abrufe** | Wait a minute before trying again. This rate limit does not use a retrieval. |

## Run locally

Use Node.js 24.7+ and Bun 1.5.0. From the repository root, run

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local URL printed in your terminal. The command builds once and
starts Miniflare. Restart it after edits. Local secrets disappear on restart.

## Standalone server

After installing dependencies, run the following commands.

```sh
bun run build:bun
./dist/secretshare
```

Open http://127.0.0.1:3000/create. Copy just the executable to a machine
with the same OS and architecture. It embeds the UI and server and needs
no Bun installation or Cloudflare services. Run `bun run test:bun` to rebuild
and run the shared API suite plus a restart test against the isolated executable.

Set `HOST` and `PORT` to change the listener. Set `DATABASE_PATH` to a
persistent writable SQLite file (default `./secretshare.sqlite`). Use one
process. Reads enforce expiry immediately and remove the final view
atomically. Cleanup runs on startup and every minute. Per-IP limits
(10 creates and 60 reads per minute) reset on restart.

For public use, terminate HTTPS at a reverse proxy. Set `TRUST_PROXY=1`
only when the proxy is the sole client of the listener and overwrites
`X-Forwarded-Proto` and `X-Real-IP`. Preserve the original Host header.
Disable request logging for secret URLs at the proxy.

## Local checks

GitHub Actions is disabled for this repository. Run these checks locally
before deploying. Build first so the tests use the current Worker bundle.

```sh
bun run knip
bun run build
bun run typecheck
bun run test:install
bun run test
```

### Entry points

React components live in `src/components/`, with global styles in `src/styles.css`.
Shared HTTP logic lives in `src/server/`. The adapters in `src/adapters/` provide storage, rate limiting and runtime-specific request handling.
Both test suites and their shared test helpers live in `tests/`.

- The Cloudflare CLI runs Vite with TanStack Start and React. The build
  generates `src/routeTree.gen.ts` from `src/routes/`. Keep the generated tree
  in version control and rebuild after adding or renaming routes.
- `src/server/app.ts` handles HTTPS, the root redirect and the JSON API. It hands
  page requests to Start with a per-request nonce for the hydration scripts.
  `src/router.tsx` creates a router for each request. The secret page reads
  the fragment after hydration and only submits on user interaction.
- Vite builds the client and server bundles, processes Tailwind CSS v4 with
  `@tailwindcss/vite` and copies `public/` into the Worker assets directory.
  Define theme colors in the `@theme` block in `src/styles.css`.
- `scripts/local.ts` starts Miniflare and also provides the runtime for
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

Knip treats `scripts/local.ts` as a development entry point. It discovers tests
through `package.json` and the Worker
through the Cloudflare configuration. Its Vite integration discovers the
Start router and route tree. Run `bun run knip --debug` to inspect
discovery after build changes.

## Technical reference

[Encryption](#passphrase-format-and-compatibility) · [Storage and retention](#storage-and-view-limits) · [HTTP API](#http-api) · [Privacy](#privacy-and-transport) · [Deployment](#deployment)

TanStack Start renders the German React UI on Cloudflare Workers.
Encryption and decryption run in the browser. Both modes use AES-256-GCM
with a fresh random 12-byte IV and a 16-byte authentication tag.

By default, the browser generates a random 24-byte key, Base64-encodes it,
and hashes the encoded value with SHA-256. The link carries the key in the
URL fragment (`/secret/<uuid>#&encryptionKey=...`). Browsers omit the fragment
from HTTP requests. Keep complete links out of logs and analytics.

### Passphrase format and compatibility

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

### Storage and view limits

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

### HTTP API

#### `POST /api/create`

Send exactly four fields as `application/json`. The entire request body,
including JSON overhead, must fit in 64 KiB.

| Field | Accepted values |
| --- | --- |
| `encryptedSecret` | A [versioned envelope](#passphrase-format-and-compatibility) or canonical Base64 containing ciphertext and a 16-byte GCM tag. |
| `iv` | An object with keys `0` through `11` and byte values. The validator also converts a 12-byte array to this form. |
| `expireIn` | An integer from 1 to 31,536,000,000 milliseconds (365 days), or `-1` for one day. |
| `allowedViews` | An integer from 1 to 10,000. |

A successful request returns HTTP 201 with the UUID in `link`.

#### `POST /api/secret/:uuid`

A successful request returns `secret`, `iv`, and `viewsLeft`. An invalid,
expired, or exhausted link returns HTTP 404. GET and HEAD requests do
not consume a view.

#### Rate limits

Cloudflare limits POST attempts per IP and edge location to 10 creates
and 60 retrievals per minute using separate approximate counters. A shared
IP shares these limits. HTTP 429 includes Retry-After: 60. Rejected requests
do not consume a view. Page loads do not count.

### Privacy and transport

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

### Deployment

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
build with `bun run deploy:cloudflare`. Verify DNS, TLS and routing afterward.

Roll back code against the same namespace to preserve outstanding links.
If moving a hostname from a different store, freeze old writes and keep
reads available until all live links expire or are consumed. There is no
importer or fallback. Serving independent copies can reset view limits.

#### Footer build time

Vite embeds the build timestamp in both bundles. The footer displays it
in German local time (Europe/Berlin, MEZ or MESZ). Redeploying an existing
bundle or rolling back preserves its original build time. The footer
requires no Cloudflare credentials or runtime API requests.

## Release notes

Run `bun run changeset` with each release-worthy change. Select
`secretshare`, choose the version bump and commit the generated Markdown
file with the change. Review pending bumps with `bun run changeset status`.

When preparing a release, run `bun run changeset version` and review the
updated package version, changelog and removal of consumed changesets.
SecretShare is a private app. Deployment is a separate step.
