# Private Release v0.1.2

This document tracks the third private release candidate for StackDesk. It builds on `v0.1.1-private` and focuses on making the product easier to try, broader than Laravel/Node, and more trustworthy during project onboarding.

## Release Goal

`v0.1.2-private` should prove that StackDesk is becoming a useful local workspace product, not only a repo-specific automation:

- provide a safe sample workspace for demos and QA
- support additional Compose-backed stacks beyond Laravel and Node
- preserve existing localhost ports during onboarding
- show a readable portal onboarding preview before writing files
- keep the pnpm supply-chain hardening from `v0.1.1-private`
- pass local harness, runtime smoke and GitHub verification

## Current Scope

Included since `v0.1.1-private`:

- sample workspace at `examples/sample-workspace`
- sample projects:
  - `hello-web`
  - `node-health-api`
- Make targets for demo scanning and preview:
  - `make demo-init`
  - `make demo-scan`
  - `make demo-preview`
  - `make demo-status`
- scan-time port detection from `.env` and Compose mappings
- Traefik mode resets inherited Compose `ports` so localhost exposure stays opt-in per mode
- `python-api` recipe with fixture and tests
- `go-api` recipe with fixture and tests
- portal onboarding preview with:
  - detected recipe and confidence
  - app service and Compose file
  - URLs and detected ports
  - capabilities and warnings
  - write/command plan
  - rollback and redacted diff visibility
  - hidden raw JSON for debugging
- README and recipe documentation updated for the wider recipe baseline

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

Run smoke against the sample workspace:

```sh
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl init
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl infra-up
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl onboard hello-web --mode traefik --start
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl onboard node-health-api --mode traefik --start
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl status
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl verify
```

Check GitHub:

```sh
gh run list --repo Glifaus/stackdesk --branch main --limit 5
```

Required evidence:

- local `pnpm run verify` passes
- local `make release-check` passes
- local `pnpm audit --prod` has no known vulnerabilities
- sample workspace can be onboarded and managed through Traefik mode
- Traefik-mode sample projects route through `.test` without publishing their preserved localhost ports
- portal onboarding preview renders without console errors
- latest GitHub Actions `Verify` passes on the commit that will be tagged
- the release commit has a clean worktree

## Known Non-Blocking Items

- Branch protection is tracked in GitHub issue `#1` and is blocked by private repository plan limits.
- The browser screenshot capture path timed out during local QA, but DOM/layout assertions and console checks passed.
- `.test` DNS still depends on local machine setup; the portal fallback URL remains available.
- Public packaging remains undecided.
- The portal is a local development tool and should not be exposed to public networks.

## Local Evidence

- `pnpm audit --prod`: passed with no known vulnerabilities.
- `make release-check`: passed locally after adding Python/Go/sample-workspace checks.
- Runtime smoke: passed against a copied sample workspace with Traefik routing for `hello-web` and `node-health-api`.
- Automated Compose merge check: `doctor` and the test harness validate `!reset` support and confirm generated Traefik mode removes inherited host port publishing.
- Manual port isolation smoke: passed against running sample services through Traefik.

## Tagging

When the gate passes:

```sh
gh run list --repo Glifaus/stackdesk --branch main --limit 3
git tag -a v0.1.2-private -m "StackDesk v0.1.2 private release candidate"
git push origin v0.1.2-private
gh release create v0.1.2-private --repo Glifaus/stackdesk --title "StackDesk v0.1.2 private release candidate" --notes-file docs/releases/v0.1.2-private.md
```
