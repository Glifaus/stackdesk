# StackDesk

Run, route and manage local development stacks from one dashboard.

StackDesk scans existing projects, registers them with a small manifest, prepares Traefik `.test` URLs, shows project state, and keeps common local actions behind a safer CLI and dashboard.

It is built for developers who keep several local projects alive at once and want clean URLs, consistent project state, safer start/stop actions, and less "which command starts this one again?" energy.

## Product Preview

![StackDesk empty workspace](docs/assets/screenshots/empty-workspace.png)

![StackDesk dashboard](docs/assets/screenshots/dashboard.png)

![StackDesk onboarding preview](docs/assets/screenshots/onboarding-preview.png)

![StackDesk project detail](docs/assets/screenshots/project-detail-desktop.png)

![StackDesk logs view](docs/assets/screenshots/logs-desktop.png)

![StackDesk mobile dashboard](docs/assets/screenshots/mobile-dashboard.png)

## Why StackDesk

- One dashboard for many local Compose-backed projects.
- Traefik `.test` URLs without hand-editing every project.
- Project onboarding previews before StackDesk writes files.
- Read-only mode-switch previews before Traefik/localhost changes are applied.
- Rollback for already-applied file writes if onboarding fails halfway.
- Backup history and actionable project insights in the dashboard.
- Recipes for common stack shapes instead of Laravel-only assumptions.
- CLI and portal share the same safety model.

## Status

This repository is an early open-source foundation, not a stable release yet. The core CLI, registry format, safety checks, Docker Compose recipes, onboarding preview and Traefik baseline are now covered by a local harness.

## Requirements

- Node.js `>=22.13`
- Corepack and pnpm `11.0.8`
- Docker with the Compose plugin, including Compose merge reset support. `./devctl doctor` verifies this capability locally.
- `make`
- `curl`
- Port `80` available for Traefik `.test` URLs
- Local DNS or hosts support for `.test` names, or the fallback portal URL below

## Quickstart

```sh
corepack enable
corepack prepare pnpm@11.0.8 --activate
pnpm install --frozen-lockfile
./devctl init
./devctl doctor
make up
```

`./devctl doctor` returns structured JSON with install checks, environment metadata and `nextActions`. Errors mean StackDesk cannot reliably run yet; warnings cover things that may be expected before `make up`, such as the `web` Docker network not existing, `.test` names not resolving, direct host ports still published by a Traefik-mode legacy project, or ports already occupied by a running StackDesk instance. The portal also exposes a Workspace health check; it intentionally skips host port, DNS and host-tool probes when running from a container, so use the CLI doctor for complete host diagnostics.

Open:

- Portal fallback: `http://127.0.0.1:7777`
- Portal through Traefik: `http://stackdesk.test`
- Traefik dashboard: `http://traefik.test/dashboard/`

Useful read-only checks:

```sh
./devctl --help
./devctl status
./devctl scan examples/fixtures/generic-compose
./devctl preview examples/fixtures/node-api
./devctl backups <project-id>
./devctl recipes
```

Try the built-in sample workspace when you want a real no-risk demo:

```sh
make demo-init
make demo-scan
make demo-preview
```

See [Sample Workspace](docs/sample-workspace.md) for the full Traefik walkthrough.

Optional local CLI:

```sh
make install-local
stackdesk-devctl doctor
```

## Managing Another Workspace

By default, the workspace root is this repository. To manage projects in another folder:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl init
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl doctor
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl scan /path/to/workspace/my-app
```

For the dashboard against another workspace, run StackDesk with the same root:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace make up
```

## Adding A Project

Start with a dry run:

```sh
./devctl scan /path/to/project
./devctl preview /path/to/project
./devctl onboard /path/to/project --mode traefik --start
./devctl add /path/to/project --dry-run
./devctl add /path/to/project
./devctl prepare <id> --dry-run
./devctl prepare <id>
./devctl switch <id> --mode traefik --dry-run
./devctl switch <id> --mode traefik --start
```

See [Adding Projects](docs/adding-projects.md) and [Recipes](docs/recipes.md) for the project contract.

## Supported Project Types

| Recipe | Status | Notes |
| --- | --- | --- |
| `generic-compose` | Working | Conservative Docker Compose routing without framework assumptions. |
| `laravel-sail` | Working | Sail-compatible mode generation with Vite and Mailpit conventions. |
| `node-vite` | Working | Compose-backed Vite dev server with HMR-friendly Traefik routing. |
| `node-api` | Working | Compose-backed Express/Fastify/Koa/Nest-style API services on port `3000`. |
| `python-api` | Working | Compose-backed Python API services on port `8000`, including FastAPI/Flask/Django-style apps. |
| `go-api` | Working | Compose-backed Go HTTP API services on port `8080`. |

## What Gets Written

- Workspace registry: `.dev-workspace/projects.yaml`
- Project manifest: `dev.project.yaml`
- Mode files: `compose.modes/compose.traefik.yaml` and `compose.modes/compose.localhost.yaml`
- Backups: `.dev-workspace/backups`
- Backup history is visible read-only through `./devctl backups <project-id>` and the project detail view.
- Mode switch:
  - `legacy-override` copies the active mode into `docker-compose.override.yml`
  - `compose-file-chain` runs Docker Compose with `-f base -f mode` and avoids writing `docker-compose.override.yml`
- The portal opens a read-only mode-switch preview before applying Traefik/localhost changes and refuses stale apply requests.
- `.env` may be updated during mode switches, preserving known secret keys.

Use `preview` or `--dry-run` before `add`, `prepare`, `switch`, `onboard` and `infra-up` when you want planned writes, commands, diffs, snapshots and rollback metadata without applying them.

## Safety Model

This is a powerful local tool. The dashboard can control Docker, and the containerized portal mounts the Docker socket. Do not expose it to public networks.

Current safeguards:

- project paths must stay under `DEV_WORKSPACE_ROOT`
- symlink escapes are rejected
- mode files and env templates must be project-relative
- shell commands are not user-provided
- destructive Docker/database commands are not part of the default flow
- writes use backups, atomic file replacement and a workspace lock
- multi-file writes roll back already-applied file changes if a later file write fails
- dry-run plans include sanitized diffs and rollback metadata
- portal write actions require a local token from `DEV_PORTAL_WRITE_TOKEN` or `.dev-workspace/portal-write-token`
- demo user passwords are redacted from API/status output

Read [Security](SECURITY.md) before using the dashboard on a shared machine.

## Troubleshooting

- `stackdesk.test` does not open: use `http://127.0.0.1:7777` and check `.test` DNS/hosts.
- Port `80` is busy: stop the other web proxy, or use the local portal fallback.
- Port `7777` is busy: stop the existing StackDesk portal, or change `DEV_PORTAL_PORT` before starting it. The portal fallback URL follows `DEV_PORTAL_PORT` unless you override `PUBLIC_FALLBACK_URL`.
- `doctor` reports missing runtime dependencies: run `pnpm install --frozen-lockfile` from the repository.
- `doctor` reports pnpm mismatch: run `corepack prepare pnpm@11.0.8 --activate`.
- Docker does not respond: open Docker Desktop and run `docker compose version`.
- Network `web` is missing: run `./devctl infra-up`.
- `scan` rejects a path: set `DEV_WORKSPACE_ROOT` to the parent workspace folder.
- `scan` returns `needsReview`: the project is missing a compose file, `.env`, or a detectable app service.
- A mode file is missing: run `./devctl prepare <id>`.
- A portal action asks for a token: use `cat .dev-workspace/portal-write-token` from the active workspace, or set `DEV_PORTAL_WRITE_TOKEN`.
- A project looks out of sync: run `./devctl doctor`.

## Verification

```sh
pnpm run verify
```

The harness checks JavaScript syntax, supply-chain policy, portal visual evidence, portal interaction evidence, Compose config, registry safety, project scanning, dry runs, schema validation, path boundaries, recipes and mode switching behavior.

The same harness runs in GitHub Actions for pushes and pull requests.

Maintainers can also rehearse the install path from an isolated clean copy:

```sh
make install-rehearsal
```

The self-contained Docker image lane can be checked without publishing:

```sh
make image-smoke
```

## Project Docs

- [Install](docs/install.md)
- [Clean Install Rehearsal](docs/install-rehearsal.md)
- [Docker Image And Release Flow](docs/docker-image-release.md)
- [Uninstall](docs/uninstall.md)
- [Adding Projects](docs/adding-projects.md)
- [Recipes](docs/recipes.md)
- [Recipe Authoring Guide](docs/recipe-authoring.md)
- [Sample Workspace](docs/sample-workspace.md)
- [Supply Chain Security](docs/supply-chain-security.md)
- [Product Plan](docs/product-plan.md)
- [OSS Roadmap](docs/roadmap-oss.md)
- [Open Source Strategy](docs/open-source-strategy.md)
- [Competitive Positioning](docs/competitive-positioning.md)
- [Harness Engineering](docs/harness-engineering.md)
- [Technical Architecture](docs/technical-architecture.md)
- [UX Product Direction](docs/ux-product-direction.md)
- [Brand System](docs/brand.md)
- [Milestone 1 Core Foundation](docs/milestone-1-core-foundation.md)
- [Release Quality Bar](docs/release-quality-bar.md)
- [Release Readiness](docs/release-readiness.md)
- [Private Release v0.1.4](docs/private-release-v0.1.4.md)
- [Release Notes v0.1.4 Private](docs/releases/v0.1.4-private.md)
- [Private Release v0.1.3](docs/private-release-v0.1.3.md)
- [Release Notes v0.1.3 Private](docs/releases/v0.1.3-private.md)
- [Private Release v0.1.2](docs/private-release-v0.1.2.md)
- [Release Notes v0.1.2 Private](docs/releases/v0.1.2-private.md)
- [Private Release v0.1.1](docs/private-release-v0.1.1.md)
- [Release Notes v0.1.1 Private](docs/releases/v0.1.1-private.md)
- [Private Release v0.1.0](docs/private-release-v0.1.0.md)
- [Release Notes v0.1.0 Private](docs/releases/v0.1.0-private.md)
- [GitHub Project Plan](docs/github-project-plan.md)
- [Publish To GitHub](docs/publish-to-github.md)
- [Project Manifest Example](examples/dev.project.yaml)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Agent Operating Model](AGENTS.md)
