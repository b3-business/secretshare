---
"secretshare": major
---

Move from Deno and Fresh to Cloudflare Workers with one SQLite Durable Object per secret. API clients must use POST instead of GET for /api/secret/:uuid. Before switching stores, stop new writes on the old deployment and keep it available for reads until outstanding links expire or are consumed.
