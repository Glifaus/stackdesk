# Publish To GitHub

The repository already exists on GitHub as a private repository:

- `https://github.com/Glifaus/stackdesk`

Current local state:

- repository path: local checkout path, for example `~/Code/stackdesk`
- base branch: `main`
- default working branch: `main`
- remote: `origin`
- visibility: private

## Current GitHub Setup

- GitHub Actions runs `pnpm run verify` for pushes and pull requests.
- GitHub Actions runs a non-publishing Docker image smoke for pushes and pull requests.
- Labels, milestones and issue templates are configured.
- Branch protection is tracked in issue `#1`.
- Full branch protection is currently blocked by GitHub private-repo plan limits unless the repo is made public or upgraded.

## Useful Commands

Check remote state:

```sh
git status --short --branch
gh run list --repo Glifaus/stackdesk --limit 5
gh issue list --repo Glifaus/stackdesk --state open
```

Push current work:

```sh
git push origin main
```

Create a private release tag when the quality bar is green:

```sh
git tag -a v0.1.4-private -m "StackDesk v0.1.4 private release candidate"
git push origin v0.1.4-private
gh release create v0.1.4-private --repo Glifaus/stackdesk --title "StackDesk v0.1.4 private release candidate" --notes-file docs/releases/v0.1.4-private.md
```

The Docker image publish workflow is manual-only and dry-run by default. The image name is:

```text
ghcr.io/glifaus/stackdesk
```

Before publishing, `make image-smoke`, the `Image` workflow and the `Rehearsal` workflow should pass on the release commit.

Dry-run the GHCR lane without pushing:

```sh
gh workflow run "Publish Image" --field publish=false
```

Publish only after reviewing the release checklist:

```sh
gh workflow run "Publish Image" --field publish=true --field release_tag=0.1.5-private
```

The workflow always prepares an immutable `sha-<short-sha>` image tag and rejects `latest`.

## Public/Open-Source Later

Before changing visibility:

- run the private release checklist
- remove local/private screenshots if any contain machine-specific details
- confirm branch protection or equivalent CI gating
- review `SECURITY.md`
- decide whether the first public tag should be `v0.1.0` or a later release

The private repo should remain the proving ground until installation and release docs are repeatable on a clean machine.
