---
"secretshare": minor
---

Keep the standalone server on loopback (127.0.0.1) behind an HTTPS reverse proxy. Enable TRUST_PROXY=1 only if the proxy is the sole entry point and overwrites X-Real-IP and X-Forwarded-Proto. Set DATABASE_PATH to persistent SQLite storage in a private directory. New Unix databases use mode 0600. Restrict existing files and backups separately. Encrypt backups and limit retention because restoring an older snapshot can make consumed secrets available again.
