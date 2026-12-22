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
read and decrement run together. The final permitted GET clears the record and cancels its expiry alarm
before returning the ciphertext. Failed decryption and interrupted delivery still spend
a view. Every read checks expiry even if the cleanup alarm runs late.
Logical deletion does not guarantee immediate physical erasure from
provider recovery history. Review [SQLite storage and recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
and [alarm retries](https://developers.cloudflare.com/durable-objects/api/alarms/).

## Local checks

Use Node 24+ and Bun. Run from the repository root.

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

- POST /api/create accepts JSON with encryptedSecret, iv, expireIn (ms,
  negative defaults to one day) and allowedViews (positive integer).
  The request limit is 64 KiB. Success returns 201 with a link UUID.
- GET /api/secret/:uuid returns secret, iv and viewsLeft or 404.
  Opening the page alone spends no view. Never use the API as a health check.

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
   deadlines and counts privately without performing GETs. Custom deadlines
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
