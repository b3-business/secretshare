# SecretShare

## Usage

[Open SecretShare](https://secretshare.bjesuiter.dev/create) to share a password,
token or private message. Your browser encrypts it before upload. By default,
the link expires after **24 hours or one retrieval**, whichever comes first.

Choose English or German in the language menu. The labels below are German.

**Send a secret**

1. Enter your message in **Secret**. Adjust the lifetime (**Gültig für**) and
   view limit (**Maximale Abrufe**) if needed.
2. By default, anyone with the full link can read the message. For extra
   protection, select **Eigene Passphrase verwenden** and send the passphrase
   through a separate channel.
3. Select **Link erstellen**. Once **Link kopiert** appears, paste the complete
   link into a private message. If copying fails, use **Link kopieren** or
   the eye icon. Include everything after `#` if present.

**Read a secret**

Open the link, enter the passphrase if agreed, then select **Secret abrufen**.
Opening the page costs no views. **A wrong passphrase uses a view.** If the
passphrase prompt is unexpected, ask for the full link before continuing.
Use **Secret kopieren** to save the message before closing the page.

**Build your own client**

The included frontend is a reference implementation. You can use the
[HTTP API](#http-api) directly from your own frontend, CLI or integration.
Encrypt the message locally before calling `POST /api/create` and decrypt
the response from `POST /api/secret/:uuid` locally. Keep keys and passphrases
out of API requests. Each successful retrieval counts as a view, so fetch
only when the recipient is ready to read.

## Deployment

Choose [Cloudflare Workers](#cloudflare-workers) for managed hosting or
[Standalone](#standalone) to run one executable on your own server.
Each deployment has its own storage. Existing links stay on the original server.

For either option, install [Bun](https://bun.sh/) 1.5.0 and
[Node.js](https://nodejs.org/) 24.7+ on the build machine. From the repository
root, run `bun install --frozen-lockfile`.

### Cloudflare Workers

1. Use a Cloudflare account with a domain managed by Cloudflare. In
   [cloudflare.config.ts](cloudflare.config.ts), set `worker.name` to your
   Worker name and replace `worker.domains` with your own hostname, for
   example `["secrets.example.com"]`. The default configuration disables
   `workers.dev`.
2. Sign in and preview the deployment. The configuration declares the SQLite
   Durable Object that stores secrets and the two rate limits.

   ```sh
   bun run cf auth login
   bun run deploy:cloudflare --dry-run
   ```

3. Check the target account, hostname and [privacy settings](#privacy-and-transport).
   Run `bun run deploy:cloudflare` and open `https://secrets.example.com/create`
   on your chosen hostname.

### Standalone

Build for the current machine and start the server from a private, writable
directory. From the repository root on macOS or Linux, run

```sh
bun run build:bun
./dist/secretshare
```

Open [the local app](http://127.0.0.1:3000/create). On Windows, run
`.\dist\secretshare.exe`. To build for another machine, run
`bun run build:bun:all` and copy the matching executable from `dist/release/`
(Linux and Windows on x64 or ARM64, macOS/Darwin on ARM64 only).
Use `--licenses` to print the MIT license and third-party notices. macOS builds
are ad hoc signed and not notarized. Gatekeeper may block downloads.
The executable includes the UI
and runtime. The server needs no separate Bun or Node.js installation.

The executable loads `.env` files automatically. Start it in a trusted working directory.

- **Storage:** Run one process. Set `DATABASE_PATH` to a persistent SQLite file
  accessible only to the service account. It defaults to `./secretshare.sqlite`
  in the working directory.
- **Network:** `HOST` and `PORT` default to `127.0.0.1` and `3000`. For public use,
  put an HTTPS reverse proxy in front. Set `TRUST_PROXY=1` only if the proxy
  is the sole client, preserves `Host` and overwrites `X-Forwarded-Proto` and
  `X-Real-IP`. Disable request logging for secret URLs.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| **Link unvollständig** | Ask the sender to copy and resend the complete link. |
| **Entschlüsselung fehlgeschlagen** | Check the link or passphrase with the sender. Look at **Verbleibende Abrufe** before trying again. |
| **Secret nicht verfügbar** | If the link has expired or all retrievals are used, ask the sender to create a new link. |
| **Zu viele Abrufe** | Wait a minute before trying again. This rate limit does not use a retrieval. |

## Development

Run `bun run dev` to build and start the Cloudflare Worker locally in Miniflare.
Open the printed URL. Restart after edits. Local secrets disappear on restart.

### Local checks

GitHub Actions is disabled for this repository. The workflow covers both adapters. Run these checks locally
before deploying. Build first so the tests use the current Worker bundle.

```sh
bun run knip
bun run build
bun run typecheck
bun run test:install
bun run test
bun run test:bun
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
- `bun run test:bun` builds the executable and runs the standalone, shared API
  and full browser suites against it.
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

TanStack Start renders the English and German React UI on both platforms.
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

The standalone server checks expiry on every read and removes the last view
atomically. It purges expired records at startup and every minute. Per-IP
limits reset on restart. SQLite backups can retain deleted records.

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

### Cloudflare operations and rollback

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

## License

[MIT](LICENSE)
