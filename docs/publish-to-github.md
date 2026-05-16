# Publish To GitHub

The repository exists on GitHub:

- `https://github.com/Glifaus/stackdesk`

Current local state:

- repository path: local checkout path, for example `~/Code/stackdesk`
- base branch: `main`
- default working branch: `main`
- remote: `origin`
- visibility: maintainer-controlled. Keep it private until the owner explicitly decides to publish it.

## Current GitHub Setup

- GitHub Actions runs `pnpm run verify` for pushes and pull requests.
- GitHub Actions runs a non-publishing Docker image smoke for pushes and pull requests.
- Labels, milestones and issue templates are configured.
- Branch protection is tracked in issue `#1`.
- Branch protection should be reviewed before public announcement or broader contributor access.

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

Create a public release tag when the quality bar is green:

```sh
git tag -a v1.0.0 -m "StackDesk v1.0.0"
git push origin v1.0.0
gh release create v1.0.0 --repo Glifaus/stackdesk --title "StackDesk v1.0.0" --notes-file docs/releases/v1.0.0.md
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
gh workflow run "Publish Image" --field publish=true --field release_tag=1.0.0
```

The workflow always prepares an immutable `sha-<short-sha>` image tag and rejects `latest`.

## Public/Open-Source Switch

Before changing visibility:

- run the public release checklist
- remove local/private screenshots if any contain machine-specific details
- confirm branch protection or equivalent CI gating
- review `SECURITY.md`
- confirm the first public tag, currently planned as `v1.0.0`

Do not change repository visibility from automation unless the owner has explicitly approved that final switch.
