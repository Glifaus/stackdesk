# Private Release v0.1.4

This document tracks the fifth private release candidate for StackDesk. It builds on `v0.1.3-private` and focuses on upgrading older private workspaces into the current StackDesk state layout without re-onboarding working projects.

## Release Goal

`v0.1.4-private` should prove that StackDesk can recover a legacy workspace that used `_dev/projects.yaml`, migrate it into `.dev-workspace/projects.yaml`, keep existing project startup scripts and Compose modes intact, and run the current StackDesk portal against that workspace.

## Current Scope

Included since `v0.1.3-private`:

- Added `./devctl migrate-legacy`:
  - dry-run by default
  - `--apply` required before writing
  - imports older `_dev/projects.yaml` registries into `.dev-workspace/projects.yaml`
  - writes normalized portable `dev.project.yaml` manifests
  - preserves `legacy-override` mode behavior by default
  - leaves legacy files in place as historical source
- Hardened migration safety:
  - blocks same id with different path
  - blocks same path under a different id
  - blocks conflicting `compose` and `composeFile` aliases unless `--force`
  - validates referenced project files before writing
  - rolls back partial writes on write failure
  - redacts secret-like fields in dry-run diffs, including YAML multiline block scalars
- Added upgrade documentation for older private workspaces that appear empty after upgrading.
- Dogfooded the migration against `/Users/glifaus/Code/Testing`:
  - migrated `testcraft`, `contract-api` and `mergelane`
  - confirmed all three stayed `running` in Traefik mode
  - replaced the old workspace-local portal with the current StackDesk portal mounted against the migrated workspace
  - verified the current portal identity, recipes, doctor endpoint and scan endpoint

Excluded:

- public package publishing
- published Docker images
- automatic rewrite of legacy project Compose files
- automatic removal of `_dev/projects.yaml`
- migration of arbitrary custom scripts into StackDesk-owned recipes
- public launch docs

## Quality Gate

Run locally:

```sh
pnpm install --frozen-lockfile
pnpm run verify
pnpm audit --prod
make release-check
```

Run the migration-focused checks:

```sh
node --test --test-name-pattern migrate-legacy tests/cli-smoke.test.mjs
DEV_WORKSPACE_ROOT=/path/to/legacy-workspace ./devctl migrate-legacy
DEV_WORKSPACE_ROOT=/path/to/legacy-workspace ./devctl migrate-legacy --apply
DEV_WORKSPACE_ROOT=/path/to/legacy-workspace ./devctl status
```

Run the portal identity smoke against the migrated workspace:

```sh
STACKDESK_PORTAL_URL=http://127.0.0.1:7777 node scripts/portal-smoke.mjs
curl -fsS http://127.0.0.1:7777/api/system
curl -fsS http://127.0.0.1:7777/api/doctor
curl -fsS http://127.0.0.1:7777/api/recipes
```

For migrated external workspaces, confirm that `/api/system` reports the migrated workspace path in `registry.root` and the expected project count.

Check GitHub:

```sh
gh run list --repo Glifaus/stackdesk --branch main --limit 5
```

Required evidence:

- local `pnpm run verify` passes
- local migration tests pass
- local `pnpm audit --prod` has no known vulnerabilities
- latest GitHub Actions `Verify` passes on the commit that will be tagged
- legacy migration dry-run redacts demo passwords
- legacy migration apply writes `.dev-workspace/projects.yaml`
- current StackDesk portal reports `name: StackDesk`, package name and version
- real workspace projects remain running after migration
- the release commit has a clean worktree

## Known Non-Blocking Items

- Older workspace-local tooling can remain beside StackDesk after migration. Use the StackDesk repo as the source of truth for future portal and CLI runs.
- `migrate-legacy` intentionally migrates metadata only; it does not rewrite Compose modes, stop containers, run migrations, or remove volumes.
- Legacy project configs may still expose direct localhost ports even when their recorded active mode is Traefik. This release preserves those configs to avoid breaking working projects.
- The containerized portal can report a warning if `pnpm` is not installed inside the runtime image. That does not block normal portal operation.
- `.test` DNS still depends on local machine setup; the portal fallback URL remains available.
- Public packaging remains undecided.

## Local Evidence

- `node --test --test-name-pattern migrate-legacy tests/cli-smoke.test.mjs`: passed with migration coverage for dry-run, apply, conflict detection, rollback and multiline secret redaction.
- `pnpm run verify`: passed locally after the migration work.
- `pnpm audit --prod`: passed with no known vulnerabilities.
- `make release-check`: passed locally with real Docker access; a sandboxed run failed earlier because it could not access the Docker socket or `.test` DNS.
- Real dry-run against `/Users/glifaus/Code/Testing`: detected 3 projects and planned 4 metadata writes with no conflicts.
- Real apply against `/Users/glifaus/Code/Testing`: wrote `.dev-workspace/projects.yaml` plus normalized manifests for `testcraft`, `contract-api` and `mergelane`.
- Real status against `/Users/glifaus/Code/Testing`: all 3 registered projects reported `running`, active mode `traefik`, and matching mode files.
- `http://127.0.0.1:7777/api/overview`: current portal reports `StackDesk` `0.1.4` and 3 running projects.
- `http://dev-portal.test/`: reachable through the existing Traefik instance.
- Compatibility exception accepted for this private release: `testcraft` still publishes some direct localhost ports while recorded as Traefik mode. `migrate-legacy` preserves legacy Compose behavior to avoid breaking a working project; cleanup belongs in a separate project-specific hardening pass.

## Tagging

When the gate passes:

```sh
gh run list --repo Glifaus/stackdesk --branch main --limit 3
git tag -a v0.1.4-private -m "StackDesk v0.1.4 private release candidate"
git push origin v0.1.4-private
gh release create v0.1.4-private --repo Glifaus/stackdesk --title "StackDesk v0.1.4 private release candidate" --notes-file docs/releases/v0.1.4-private.md
```
