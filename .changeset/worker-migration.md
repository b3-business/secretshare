---
"secretshare": major
---

Move from Deno and Fresh to Cloudflare Workers with one SQLite Durable Object per secret. API clients must use POST instead of GET for /api/secret/:uuid. Before switching stores, stop new writes on the old deployment and keep it available for reads until outstanding links expire or are consumed.

Send POST /api/create as application/json (64 KiB maximum including JSON overhead). Supply exactly encryptedSecret (Base64 ciphertext or supported passphrase envelope), iv (12 integer bytes as an array or an object keyed 0 through 11), expireIn (-1 for the 24-hour default or 1–31536000000 milliseconds, up to 365 days) and allowedViews (1–10000). Use JSON integers for both limits. Handle API errors by HTTP status because error bodies are empty.
