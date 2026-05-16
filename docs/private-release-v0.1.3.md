# Private Release v0.1.3

This document tracks the fourth private release candidate for StackDesk. It builds on `v0.1.2-private` and focuses on making the portal safer and more useful once projects are already registered.

## Release Goal

`v0.1.3-private` should prove that StackDesk can manage an active local workspace with more confidence:

- show project state with clearer dashboard insights
- expose backup history without leaking file contents or absolute private paths
- preview Traefik/localhost mode switches before writing files
- reject stale portal mode-switch apply requests
- surface localhost port conflicts during switch previews
- keep the generic Compose, Laravel Sail, Node, Python and Go recipe baseline from `v0.1.2-private`
- pass local harness, portal interaction evidence and GitHub verification

## Current Scope

Included since `v0.1.2-private`:

- Portal backup history in project detail:
  - labels
  - timestamps
  - file names
  - byte counts
  - relative backup paths only
- Project insights on cards and detail:
  - stopped/running/misconfigured hints
  - backup availability
  - service and URL signals
  - HTTP verification evidence
- Safer verification evidence:
  - skipped inactive-mode checks stay out of the attention inbox
  - stale HTTP evidence clears when state, mode or URLs change
  - stopped projects without URLs avoid noisy URL warnings
- Safe mode-switch preview in the portal:
  - read-only `GET` preview endpoint
  - CLI dry-run/apply commands shown in the modal
  - planned writes, commands, rollback metadata and redacted diffs
  - localhost port-conflict evidence
  - `planDigest` required before applying the preview
  - stale preview apply requests rejected before writes
- Release harness improvements:
  - install/uninstall smoke for the local CLI symlink
  - stricter GitHub Actions SHA pinning
  - portal smoke with StackDesk package/version identity checks
  - runtime smoke target for portal and sample workspace dogfooding
- Documentation updates for the private release path and current safety model.

Excluded:

- public package publishing
- published Docker images
- Homebrew tap
- automatic DNS/dnsmasq setup
- external recipe plugin packs
- signed artifacts
- full public launch docs

## Quality Gate

Run locally:

```sh
pnpm install --frozen-lockfile
pnpm run verify
pnpm audit --prod
make release-check
```

Run the portal-focused smoke:

```sh
pnpm run portal:evidence
pnpm run portal:interaction
node --test tests/portal-preview.test.mjs tests/portal-http-smoke.test.mjs tests/portal-security.test.mjs
pnpm run install-local:smoke
```

Run the runtime smoke when Docker and port `80` are available:

```sh
make runtime-smoke
```

If an existing compatible StackDesk portal is intentionally reused for dogfooding, make that explicit:

```sh
STACKDESK_PORTAL_SMOKE_ALLOW_EXTERNAL=1 make runtime-smoke
```

Check GitHub:

```sh
gh run list --repo Glifaus/stackdesk --branch main --limit 5
```

Required evidence:

- local `pnpm run verify` passes
- local `make release-check` passes
- local `pnpm audit --prod` has no known vulnerabilities
- local CLI install/uninstall smoke passes
- latest GitHub Actions `Verify` passes on the commit that will be tagged
- runtime smoke passes when Docker and local `.test` routing are available, or any local blocker is documented
- portal mode-switch preview opens before apply
- stale mode-switch apply requests are rejected
- backup history does not expose file contents or sensitive local paths
- the release commit has a clean worktree

## Known Non-Blocking Items

- Branch protection is tracked in GitHub issue `#1` and is blocked by private repository plan limits.
- `.test` DNS still depends on local machine setup; the portal fallback URL remains available.
- `planDigest` validates that the reviewed plan still matches current files and registry state, but it is not yet session-bound or time-limited.
- Localhost port conflicts are warnings, not blockers. StackDesk reports them and suggests alternatives while still leaving the operator in control.
- Public packaging remains undecided.
- The portal is a local development tool and should not be exposed to public networks.

## Local Evidence

- `pnpm install --frozen-lockfile`: passed after restoring local `node_modules` for the `0.1.3` package version.
- `pnpm run verify`: passed locally with 76 tests.
- `pnpm audit --prod`: passed with no known vulnerabilities.
- `make release-check`: passed locally.
- `./devctl doctor`: returned `ok: true`; it reported two non-blocking host warnings in this environment:
  - port `80` check denied for the current user, while Docker/Traefik can still publish it
  - port `7777` already in use by an existing local portal from the Testing workspace
- `make runtime-smoke DEV_PORTAL_PORT=17777 STACKDESK_PORTAL_URL=http://127.0.0.1:17777`: passed using a temporary portal from this branch and the already-active local Traefik.
- Runtime dogfood onboarded `hello-web` and `node-health-api` in a temporary copied workspace, verified Traefik HTTP routing, and confirmed direct host ports were not published in Traefik mode.
- `node scripts/portal-smoke.mjs` passed against the temporary branch portal on `127.0.0.1:17777`.
- `node scripts/portal-smoke.mjs` correctly rejected the existing portal on `127.0.0.1:7777` because it did not identify as the current StackDesk package/version.

## Tagging

When the gate passes:

```sh
gh run list --repo Glifaus/stackdesk --branch main --limit 3
git tag -a v0.1.3-private -m "StackDesk v0.1.3 private release candidate"
git push origin v0.1.3-private
gh release create v0.1.3-private --repo Glifaus/stackdesk --title "StackDesk v0.1.3 private release candidate" --notes-file docs/releases/v0.1.3-private.md
```
