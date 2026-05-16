# Docker Image And Release Flow

StackDesk has two Docker lanes:

- **Dev lane**: `make up` builds `dev-portal/Dockerfile` and bind-mounts the checkout into `/app` for fast local iteration.
- **Image lane**: the root `Dockerfile` builds a self-contained product image with StackDesk code and production dependencies inside the image.

The image lane exists so releases can be tested without relying on host `node_modules` or a mounted StackDesk source checkout.

## Image Name

Private and future OSS image name:

```text
ghcr.io/glifaus/stackdesk
```

Local/CI tags:

```text
stackdesk:local
stackdesk:self-contained
stackdesk:smoke-<timestamp>
stackdesk:ci-<short-sha>
```

If StackDesk moves to its own GitHub organization later, the preferred public name becomes:

```text
ghcr.io/stackdesk/stackdesk
```

## Tag Policy

Use immutable tags first:

```text
ghcr.io/glifaus/stackdesk:sha-<short-sha>
ghcr.io/glifaus/stackdesk:0.1.5-private
ghcr.io/glifaus/stackdesk:0.1.0-beta.1
```

Do not use `latest` before a stable public release. If a rolling channel is needed after CI and image smoke are reliable, use:

```text
ghcr.io/glifaus/stackdesk:edge
```

## Local Build

Build the self-contained image:

```sh
STACKDESK_IMAGE=stackdesk:local make image-build
```

Without `STACKDESK_IMAGE`, the Makefile uses `stackdesk:self-contained` so it does not overwrite the dev-lane `stackdesk:local` image by accident.

Smoke-test a temporary self-contained image:

```sh
make image-smoke
```

The smoke test:

- builds the root `Dockerfile`
- starts the image without mounting the StackDesk source checkout
- mounts a temporary workspace at the same absolute path inside and outside the container so Docker Compose sees host-compatible paths through the Docker socket
- runs the portal as the image default non-root user
- applies `--read-only`, `--cap-drop ALL`, `no-new-privileges` and `tmpfs /tmp`
- checks `/api/system`, `/api/overview`, `/api/doctor` and `/favicon.svg`
- onboards and starts a tiny Compose project in localhost mode
- verifies that the managed project reaches `running`
- removes the temporary container and image by default

Keep artifacts only for debugging:

```sh
STACKDESK_IMAGE_KEEP=1 STACKDESK_CONTAINER_KEEP=1 make image-smoke
```

## CI

`.github/workflows/image.yml` runs the image smoke on pull requests and protected branch pushes. It builds locally and does not publish.

`.github/workflows/publish-image.yml` is the manual GHCR publish lane. It is `workflow_dispatch` only and defaults to `publish=false`, so maintainers can dry-run the release image smoke without pushing anything.

The publish workflow uses:

- `contents: read`
- `packages: write`
- no `pull_request_target`
- no publishing from pull requests
- explicit `workflow_dispatch`
- image smoke before push
- immutable `sha-<short-sha>` tag for every published image
- optional release tag such as `0.1.5-private` or `0.1.0-beta.1`
- no `latest` tag before a stable public release

Dry-run the publish lane:

```sh
gh workflow run "Publish Image" --field publish=false
```

Publish a private release image intentionally:

```sh
gh workflow run "Publish Image" --field publish=true --field release_tag=0.1.5-private
```

## Runtime Model

The release image contains:

- Node.js 22 Alpine runtime
- `curl`
- Docker CLI and Docker Compose plugin
- StackDesk CLI/core
- StackDesk portal
- production `pnpm` dependencies

The image defaults to `USER node`. When using the portal to control Docker, run it with Docker socket access and the right host group, usually through Compose. Do not expose the portal to public networks.

The Docker socket gives the portal effective control over local Docker. This is a deliberate local-development tradeoff and remains the main security limitation of the containerized portal.

## Dev Lane Compatibility

`make up`, `make portal-up` and the current `dev-portal/compose.yaml` remain development-oriented. They build the lightweight dev runtime and bind-mount the checkout into `/app`.

That is intentional:

- dev mode updates immediately as files change
- release image smoke proves the packaged artifact independently
- future install docs can choose between source checkout and published image without mixing the two flows

## Release Acceptance

Before publishing any image:

- `pnpm run verify` passes
- `make image-smoke` passes
- `STACKDESK_REHEARSAL_RUNTIME=1 make install-rehearsal` passes
- the image workflow is green on the release commit
- the release notes include image tag, commit SHA, OS/Docker versions and known Docker socket limitation
- no `.env`, `.dev-workspace`, backups, rehearsal logs, local project folders or screenshots with private data are included in the image context

## Current Decision

StackDesk now has a tested self-contained image lane and a manual GHCR workflow that defaults to dry-run. Actual image publication remains an explicit maintainer action while the repository is a private proving ground.

Next release step: run the manual publish lane as a dry-run on the release commit, then publish only if the private release checklist is green.
