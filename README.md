# SecretShare on Cloudflare Workers

This demo shares temporary messages. The German Preact UI runs in the browser.
It uses the original AES-GCM format with a SHA-256-derived key. Generated
keys travel in the URL fragment (`/secret/<uuid>#&encryptionKey=...`).
Send custom passphrases separately. Use strong random passphrases because
the existing derivation permits fast offline guesses. Anyone with the full
generated link can read the message. Keep links out of logs and analytics.

## Storage and view limits

Deployed Workers persist encrypted records, as the Deno Deploy version
did with Deno KV. Requests for the same link must agree on who gets the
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
bun run build
bun run test
bun run dev
```

Build bundles Preact and Tailwind into the Worker, then runs cf build.
Tests use the built Worker in workerd through Miniflare and the client
crypto module with synthetic data. Dev rebuilds once and prints a loopback
URL. Restart after edits. Local Miniflare persistence is disabled.
CI only builds and tests.

- POST /api/create requires application/json and exactly four fields.
  encryptedSecret is canonical Base64 with ciphertext and a 16-byte GCM
  tag. iv is a JSON object with indices 0 through 11 and byte values.
  expireIn is an integer from 1 through 31,536,000,000 ms (365 days)
  or -1 for one day. allowedViews is an integer from 1 through 10,000.
  The streaming request limit is 64 KiB including JSON. Success returns
  201 with a link UUID.
- POST /api/secret/:uuid returns secret, iv and viewsLeft or 404.
  GET and HEAD cannot consume a view. Opening the page spends no view.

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
The legacy Deno hostname remains independent. The drain and rollback steps
below apply only if moving that hostname to this Worker.

## Rollout checklist

1. Confirm account, zone, billing limits and retention policy. Record
   the existing DNS target, TTL and Deno deployment. Keep the old service
   available. Check access logs, tracing and cache rules for URL or body
   capture. Disable request logging and caching for sensitive routes.
2. Use a separate staging Worker name and namespace first. Authenticate
   the project cf CLI, run the build and checks above and inspect the
   deployment plan. The [cf configuration](https://developers.cloudflare.com/cf/projects/cloudflare-config/)
   declares the SQLite class Secret. Verify the new class migration and
   same-Worker namespace before applying with `bun run cf deploy`.
   No external KV, D1, encryption key or manual service binding is needed.
   Preserve the Worker and class names across subsequent releases.
3. On staging, verify HTTPS, both key modes, clipboard, concurrent reads,
   expiry and no cache hits using synthetic links. Inspect requests for
   accidental plaintext or key transmission. Avoid real links.
4. Freeze old POSTs while leaving Deno reads available. Inspect remaining
   deadlines and counts privately without consuming views. Custom deadlines
   can exceed one day. Wait for all live links to drain. This Worker has
   no importer or fallback. If waiting is impractical, postpone cutover
   until a separately reviewed migration or legacy routing plan exists.
   Never serve independent copies of a live record from both stores.
5. Deploy the approved production build and attach the original hostname
   as a Workers Custom Domain in the active Cloudflare zone. Resolve any
   conflicting DNS record during the maintenance window. Verify DNS, TLS
   and routing before reopening writes. Keep old writes frozen through
   DNS propagation. Restrict alternate workers.dev and preview endpoints.
6. Before new writes, rollback can restore the recorded DNS and Deno
   service. After writes, roll back code against the same namespace or
   drain new links first. Switching stores strands outstanding links.
   Retire Deno data separately under the approved retention policy.
