# SecretShare release checklist

## Prepare the release

1. Start from current `main` in a clean release worktree. Use the Bun version
   pinned in `package.json` and Node.js 24.7+. Run `bun install --frozen-lockfile`.
2. Run `bun run changeset status`. Compare pending notes with the changes since
   the last release. For missing notes, run `bun run changeset`, select
   `secretshare`, choose the appropriate semver bump and describe user impact
   and migration steps. Avoid duplicate entries.
3. Run `bun run changeset version` once. Review the version in `package.json`,
   the generated `CHANGELOG.md` and the consumed files in `.changeset/`.
   Refresh the lockfile with `bun install` if needed. This is a private app.
   Skip npm publishing. Changesets does not tag this package automatically.
4. Run the checks below. Commit the version changes for review. Integrate and
   push to `main` only after explicit approval. Verify the remote SHA.
   Build both deliverables from the same clean, approved commit. Repeat checks
   if the integrated tree differs.

## Verify locally

```sh
bun install --frozen-lockfile
bun run knip
bun run build
bun run typecheck
bun run test:install
bun run test
bun run test:bun
bun run deploy:cloudflare --dry-run
bun run build:bun:all
```

The Cloudflare build supplies the Miniflare bundle for the API and browser
tests. The Bun tests compile and run a native executable, including the shared
API suite, asset loading, restart persistence and concurrent consumption.

## Cloudflare

- Follow the deployment and privacy checks in the README. Confirm the account,
  domain, cache bypass, TLS, logging policy, rate limits and existing SQLite
  Durable Object class `Secret` and namespace. Record the previous Worker
  version for rollback. Keep the namespace stable so outstanding links survive.
- With deployment approval, run `bun run deploy:cloudflare`. Verify
  https://secretshare.bjesuiter.dev/create, no-store headers and synthetic
  one-time and passphrase links. Check that the last view cannot be reused.
  On failure roll back the Worker code against the same namespace.

## Standalone binaries

- `bun run build:bun` builds for the host. `bun run build:bun:all` runs Vite
  once and cross-compiles all five targets. Allow network access for Bun to
  download missing target runtimes.
- Inspect `dist/release/` for Linux and Windows (x64 and ARM64) and macOS
  (ARM64 only). On macOS, run `codesign -v dist/release/secretshare-darwin-arm64`.
  Windows files end in `.exe`. Check each file's format
  and architecture. Smoke-test on matching hosts with a fresh temporary
  database, including restart and one-time retrieval. Record untested targets.
- Check `--licenses` on the native binary. Include `LICENSE` and
  `THIRD_PARTY_NOTICES.md` from `dist/release/` with the five binaries and
  generate SHA-256 checksums for all seven files. With publication approval,
  tag the verified commit as `<version>` (without a `v` prefix) and attach the binaries, license files, checksums
  and changelog notes to the GitHub release. Verify downloads and checksums.
  Never upload databases, environment files or the entire build directory.
- Record the release version, commit, Worker version, artifact links and
  verification results. Keep existing links on their original store.
