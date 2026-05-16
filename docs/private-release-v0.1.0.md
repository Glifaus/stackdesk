# Private Release v0.1.0

This document tracks the first private release candidate for StackDesk. It is not a public OSS release checklist yet; it is the gate before wider testing.

## Release Goal

`v0.1.0-private` should prove that StackDesk can:

- initialize a workspace
- scan and preview common project types
- prepare Traefik and localhost modes
- onboard a project through CLI and portal
- roll back file writes on partial failure
- show useful project state in the dashboard
- pass the local and GitHub harness

## Current Scope

Included:

- CLI: `init`, `doctor`, `scan`, `preview`, `onboard`, `add`, `prepare`, `switch`, `remove`, `unregister`, `start`, `stop`, `restart`, `status`, `logs`, `verify`, `recipes`
- Portal: overview, project cards, status, logs, verify, scan, preview, onboard, safe mode switch preview, safe unregister preview
- Recipes: `generic-compose`, `laravel-sail`, `node-vite`, `node-api`
- Safety: workspace path boundaries, symlink protection, local auth plus token fallback, sanitized diffs, backups, rollback on file-write failure
- Harness: syntax checks, Compose config checks, CLI smoke tests, portal API tests, GitHub Actions
- Install path: repo-clone install docs, local CLI symlink installer and conservative uninstaller

Excluded:

- public package publishing
- published Docker images
- OS-specific installer
- DNS helper installation
- plugin/recipe registry
- production security model for exposed network use

## Quality Gate

Run locally:

```sh
pnpm run verify
./devctl doctor
./devctl preview examples/fixtures/node-api
```

Check GitHub:

```sh
gh run list --repo Glifaus/stackdesk --limit 5
gh issue list --repo Glifaus/stackdesk --state open
```

Required evidence:

- local `pnpm run verify` passes
- latest GitHub Actions `Verify` passes on the commit that will be tagged
- README screenshots exist and do not expose secrets
- open issues are understood and not release-blocking
- `SECURITY.md` reflects the current portal auth and token-fallback model

## Known Non-Blocking Items

- Branch protection is tracked in GitHub issue `#1` and is blocked by private repository plan limits.
- README screenshots currently use fixture/demo workspaces.
- Installation is repo-clone based, with `make install-local` for an optional local command.
- Dependency install uses pinned pnpm with supply-chain guardrails.
- Portal auth UX now supports local users, with the token prompt kept as an admin fallback.

## Tagging

When the gate passes:

```sh
gh run list --repo Glifaus/stackdesk --branch main --limit 3
git tag -a v0.1.0-private -m "StackDesk v0.1.0 private release candidate"
git push origin v0.1.0-private
gh release create v0.1.0-private --repo Glifaus/stackdesk --title "StackDesk v0.1.0 private release candidate" --notes-file docs/releases/v0.1.0-private.md
```

Do not create a public `v0.1.0` tag until install and package docs are complete.
