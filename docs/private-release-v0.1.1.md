# Private Release v0.1.1

This document tracks the second private release candidate for StackDesk. It builds on `v0.1.0-private` and focuses on package-install hardening after recent npm registry supply-chain incidents.

## Release Goal

`v0.1.1-private` should prove that StackDesk can keep the working `v0.1.0-private` product loop while using a safer package-management baseline:

- install with pinned pnpm instead of npm
- keep dependency versions exact
- delay newly published packages
- block unapproved dependency install scripts
- keep CI from executing project scripts before the safety scan
- document dependency-update policy clearly
- pass local and GitHub verification

## Current Scope

Included since `v0.1.0-private`:

- Package manager pinned to `pnpm@11.0.8`
- Node.js minimum aligned to pnpm: `>=22.13`
- `pnpm-lock.yaml` committed and `package-lock.json` removed
- `yaml` pinned to the mature version `2.8.4`
- `pnpm-workspace.yaml` with strict supply-chain policy
- `pnpm run supply-chain:check` added to the harness
- GitHub Actions uses pnpm and runs the safety scan before `Verify`
- GitHub Actions uses `pnpm/action-setup` pinned to a commit SHA
- Install, release and contribution docs updated from npm to pnpm

Excluded:

- public package publishing
- published Docker images
- binary packaging
- Homebrew tap
- signed artifacts
- full action SHA pinning for all GitHub Actions

## Quality Gate

Run locally:

```sh
pnpm install --frozen-lockfile
pnpm run verify
pnpm audit --prod
make release-check
```

Check GitHub:

```sh
gh run list --repo Glifaus/stackdesk --branch main --limit 5
```

Required evidence:

- local `pnpm run verify` passes
- local `make release-check` passes
- local `pnpm audit --prod` has no known vulnerabilities
- latest GitHub Actions `Verify` passes on the commit that will be tagged
- the release commit has a clean worktree

## Known Non-Blocking Items

- `v0.1.0-private` remains as the first private release tag and does not include pnpm hardening.
- Branch protection is tracked in GitHub issue `#1` and is blocked by private repository plan limits.
- `actions/checkout` and `actions/setup-node` still use version tags; `pnpm/action-setup` is pinned by SHA in this release.
- Public packaging remains undecided.

## Tagging

When the gate passes:

```sh
gh run list --repo Glifaus/stackdesk --branch main --limit 3
git tag -a v0.1.1-private -m "StackDesk v0.1.1 private release candidate"
git push origin v0.1.1-private
gh release create v0.1.1-private --repo Glifaus/stackdesk --title "StackDesk v0.1.1 private release candidate" --notes-file docs/releases/v0.1.1-private.md
```
