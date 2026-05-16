# StackDesk

[![Release](https://img.shields.io/badge/release-v1.0.0-145f56)](docs/releases/v1.0.0.md)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Node.js >=22.13](https://img.shields.io/badge/node-%3E%3D22.13-43853d)](package.json)
[![pnpm 11.0.8](https://img.shields.io/badge/pnpm-11.0.8-f69220)](package.json)
[![Docker Compose](https://img.shields.io/badge/Docker%20Compose-required-2496ed)](docs/install.md)
[![Traefik](https://img.shields.io/badge/Traefik-local%20routing-24a1c1)](docs/technical-architecture.md)

Local admin for many Docker Compose stacks with Traefik.

StackDesk scans existing projects, registers them with a small manifest, prepares Traefik `.test` URLs, shows project state, and keeps common local actions behind a safer CLI and dashboard.

It is built for local machines or private admin servers that keep several project instances alive at once. The goal is operational clarity: which stacks are running, which URLs work, which ports or Traefik labels conflict, and how to start, stop, switch or verify a project without breaking its existing setup.

## Preview

### English

![StackDesk dashboard in English](docs/assets/screenshots/en/dashboard.png)

![StackDesk project detail in English](docs/assets/screenshots/en/project-detail.png)

![StackDesk environment view in English](docs/assets/screenshots/en/environment.png)

### Español

![Panel principal de StackDesk en español](docs/assets/screenshots/es/dashboard.png)

![Detalle de proyecto de StackDesk en español](docs/assets/screenshots/es/project-detail.png)

![Entorno local de StackDesk en español](docs/assets/screenshots/es/environment.png)

Additional committed evidence: [empty workspace](docs/assets/screenshots/empty-workspace.png), [onboarding preview](docs/assets/screenshots/onboarding-preview.png), [logs](docs/assets/screenshots/logs-desktop.png) and [mobile dashboard](docs/assets/screenshots/mobile-dashboard.png).

## What StackDesk Does

- One dashboard for many local Compose-backed projects.
- Published Docker ports outside the StackDesk registry are visible, so localhost collisions are explainable.
- Traefik `.test` URLs without hand-editing every project.
- Project onboarding previews before StackDesk writes files.
- Read-only mode-switch previews before Traefik/localhost changes are applied.
- Rollback for already-applied file writes if onboarding fails halfway.
- Backup history and actionable project insights in the dashboard.
- Manual backup and restore for StackDesk-managed config files.
- Local HTTPS with a stable local root CA workflow.
- Optional local AI analysis for risky setup scripts and onboarding hints.
- English and Spanish UI with a small in-app language switch.
- Recipes for common stack shapes instead of Laravel-only assumptions.
- CLI and portal share the same safety model.

## Scope

StackDesk is not a deployment platform, a SaaS control plane or a replacement for Docker Desktop/Portainer. It is a local/private operations console for development stacks. Demo users are explicit metadata declared by the admin; StackDesk does not inspect application databases or discover real users.

## Status

StackDesk `v1.0.0` is the first stable public release. It is ready for local machines and private admin hosts that manage development stacks, with a tested CLI/portal harness, safe previews, rollback, local HTTPS, a Docker socket proxy, bilingual UI and a sanitized audit log. It is not meant to be exposed directly to the public internet.

## Requirements

- Node.js `>=22.13`
- Corepack and pnpm `11.0.8`
- Docker with the Compose plugin, including Compose merge reset support. `./devctl doctor` verifies this capability locally.
- `make`
- `curl`
- Port `80` available for Traefik `.test` URLs
- Local DNS or hosts support for `.test` names, or the fallback portal URL below

## Platform Support

StackDesk `v1.0.0` supports:

- macOS with Docker Desktop or OrbStack.
- Linux with Docker Engine, Docker Desktop or a compatible Docker daemon.
- Windows through WSL2 with Docker Desktop WSL integration enabled.

Native Windows PowerShell/CMD is not a supported Docker runtime in `v1.0.0` because Traefik and the StackDesk Docker socket proxy expect the Linux Docker socket at `/var/run/docker.sock`. The CLI core is Node-based, but for Windows machines the recommended and tested path is to clone and run StackDesk inside WSL2, keep managed projects under a WSL-visible workspace, and browse through `http://127.0.0.1:7777` or the configured `.test` hosts.

## Quickstart

Guided install/preflight:

```sh
git clone https://github.com/Glifaus/stackdesk.git
cd stackdesk
./install.sh
```

The wizard checks Node, Corepack/pnpm, Docker CLI, Docker Compose, Docker daemon state, workspace state and local Docker providers such as Docker Desktop or OrbStack. It asks before running setup actions, can open Docker Desktop/OrbStack on macOS when the CLI exists but the daemon is stopped, and keeps `http://127.0.0.1:7777` as the fallback when `.test` DNS is not ready.

The installer can also add local commands:

```sh
stackdesk up
stackdesk doctor
stackdesk scan /path/to/project
stackdesk uninstall
```

`stackdesk up` starts Traefik plus the portal from any terminal. `stackdesk-devctl` is also installed as a direct CLI alias for lower-level commands.

Clean removal is also guided:

```sh
stackdesk uninstall
./uninstall.sh --dry-run
./uninstall.sh
```

The uninstaller shows what it will remove and keeps destructive cleanup, such as state, cert trust or dependencies, behind explicit prompts or flags.

Manual path:

```sh
corepack enable
corepack prepare pnpm@11.0.8 --activate
pnpm install --frozen-lockfile
./devctl init
./devctl tls init
./devctl doctor
make up
```

`./devctl doctor` returns structured JSON with install checks, environment metadata and `nextActions`. Errors mean StackDesk cannot reliably run yet; warnings cover things that may be expected before `make up`, such as the `web` Docker network not existing, `.test` names not resolving, direct host ports still published by a Traefik-mode legacy project, or ports already occupied by a running StackDesk instance. The portal also exposes a Diagnostico panel; it intentionally skips host port, DNS and host-tool probes when running from a container, so use the CLI doctor for complete host diagnostics.

Open:

- Portal fallback: `http://127.0.0.1:7777`
- Portal through HTTPS: `https://stackdesk.test`
- Portal HTTP fallback: `http://stackdesk.test`
- Traefik dashboard: `http://traefik.test/dashboard/`
- Traefik dashboard through HTTPS: `https://traefik.test/dashboard/`

For a clean browser padlock on local HTTPS, run `./devctl tls trust` after reviewing `./devctl tls trust --dry-run`. StackDesk installs a local root CA in the current OS/user trust store when supported and `./devctl tls untrust` removes it again. This is optional: HTTPS serves without it, but browsers warn because `.test` cannot use a public certificate authority. When new project hosts are added, `tls trust` refreshes the Traefik server certificate without rotating the trusted root CA.

Useful read-only checks:

```sh
./devctl --help
./devctl status
./devctl scan examples/fixtures/generic-compose
./devctl ai analyze examples/fixtures/node-api
./devctl preview examples/fixtures/node-api
./devctl backups <project-id>
./devctl backup <project-id>
./devctl recipes
```

## AI Assistant

StackDesk includes an assistant pass for onboarding. It is local by default:

- `./devctl ai analyze <path>` summarizes the detected stack, scripts, risks and suggested manifest.
- The portal exposes the same analysis from the scan preview with **Analyze with AI** / **Analizar con IA**.
- Default mode uses a deterministic local rule engine. It does not send project files to any external provider.
- It is designed to flag setup scripts that may run migrations, reset databases, remove Docker volumes or touch host permissions before an admin runs them.

OpenAI can be enabled explicitly for a second-opinion review:

```sh
./devctl ai analyze /path/to/project --provider openai
STACKDESK_AI_PROVIDER=openai ./devctl ai analyze /path/to/project
```

Set `OPENAI_API_KEY` in your shell or process environment before running those commands. OpenAI mode sends only a redacted StackDesk context pack: scan signals, detected services/ports, script metadata and local findings. It does not send `.env` contents, source files or the API key. Reading an API key from the scanned project's `.env` is disabled by default and should only be used for trusted local projects:

```sh
./devctl ai analyze /path/to/trusted-project --provider openai --allow-project-env-key
```

Use `STACKDESK_AI_MODEL` or `--model` for model selection, and `STACKDESK_AI_MAX_OUTPUT_TOKENS` or `--max-output-tokens` if a provider response is cut short.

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
stackdesk up
stackdesk doctor
stackdesk-devctl doctor
```

## Managing Another Workspace

StackDesk has two paths:

- the StackDesk install path: where this repository lives
- the managed workspace root: the folder that contains the projects StackDesk can see and modify

By default, both are the StackDesk repository. This is simple for demos, but most real setups already have projects somewhere like `/path/to/workspace/my-app`. In that case, install StackDesk anywhere you like and choose the parent folder as the workspace:

```sh
./install.sh --workspace /path/to/workspace
stackdesk workspace
stackdesk up
```

The installer writes `.stackdesk.env` in the StackDesk checkout so installed commands remember that workspace. This file is local-only and ignored by git.

All projects managed by the dashboard must live under `DEV_WORKSPACE_ROOT`. The folder picker intentionally cannot browse above that root, and scans outside it are rejected. If your projects are siblings of the StackDesk checkout, set the workspace root to their common parent:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl init
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl doctor
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl scan /path/to/workspace/my-app
```

For the dashboard against another workspace, run StackDesk with the same root:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace make up
```

Do not commit machine-specific workspace paths. Use `./install.sh --workspace ...`, `DEV_WORKSPACE_ROOT=...`, or the generated local `.stackdesk.env`.

## Adding A Project

Start with a dry run:

```sh
./devctl scan /path/to/project
./devctl preview /path/to/project
./devctl preview /path/to/project --https
./devctl onboard /path/to/project --mode traefik --start
./devctl onboard /path/to/project --mode traefik --https --start
./devctl add /path/to/project --dry-run
./devctl add /path/to/project
./devctl prepare <id> --dry-run
./devctl prepare <id>
./devctl switch <id> --mode traefik --dry-run
./devctl switch <id> --mode traefik --https --dry-run
./devctl switch <id> --mode traefik --start
./devctl remove <id> --dry-run
./devctl remove <id>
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
- Audit log: `.dev-workspace/portal-audit.jsonl`
- Backup history is visible through `./devctl backups <project-id>` and the project detail view. Manual snapshots can be created with `./devctl backup <project-id>` or the portal `Backup` action; restore copies only StackDesk-managed config files and first creates a `pre-restore-*` snapshot.
- Mode switch:
  - `legacy-override` copies the active mode into `docker-compose.override.yml`
  - `compose-file-chain` runs Docker Compose with `-f base -f mode` and avoids writing `docker-compose.override.yml`
- The portal opens a read-only mode-switch preview before applying Traefik/localhost changes and refuses stale apply requests.
- `.env` may be updated during mode switches, preserving known secret keys.

Use `preview` or `--dry-run` before `add`, `prepare`, `switch`, `remove`, `onboard` and `infra-up` when you want planned writes, commands, diffs, snapshots and rollback metadata without applying them. `remove` only unregisters a project from StackDesk; it does not stop containers, delete project files or remove Docker volumes.

## Safety Model

This is a powerful local tool. The dashboard can control Docker through StackDesk's local Docker socket proxy. Do not expose it to public networks.

Current safeguards:

- project paths must stay under `DEV_WORKSPACE_ROOT`
- symlink escapes are rejected
- mode files and env templates must be project-relative
- shell commands are not user-provided
- destructive Docker/database commands are not part of the default flow
- writes use backups, atomic file replacement and a workspace lock
- multi-file writes roll back already-applied file changes if a later file write fails
- dry-run plans include sanitized diffs and rollback metadata
- portal write actions require a local login session with role permissions, or the local admin token fallback from `DEV_PORTAL_WRITE_TOKEN` or `.dev-workspace/portal-write-token`
- shared/admin hosts can set `DEV_PORTAL_REQUIRE_READ_AUTH=1` to require login/token auth for read APIs too
- the containerized portal talks to Docker through a local `docker-socket-proxy` sidecar instead of mounting the Docker socket directly
- portal events are persisted to `.dev-workspace/portal-audit.jsonl` after sanitization
- demo users are declared StackDesk metadata, not database users discovered from the app
- demo user passwords are redacted from API/status output; prefer `passwordRef` or `credentialRef` over raw local passwords

Read [Security](SECURITY.md) before using the dashboard on a shared machine.

## Troubleshooting

- `stackdesk.test` does not open: use `http://127.0.0.1:7777` and check `.test` DNS/hosts.
- HTTPS shows a browser warning: run `./devctl tls init`, restart Traefik, then run `./devctl tls trust` if you want StackDesk to install its local root CA in the supported OS/user trust store. Use `./devctl tls untrust` to remove that trust entry.
- Port `80` is busy: stop the other web proxy, or use the local portal fallback.
- Port `443` is busy: stop the other HTTPS proxy before using Traefik HTTPS.
- Port `7777` is busy: stop the existing StackDesk portal, or change `DEV_PORTAL_PORT` before starting it. The portal fallback URL follows `DEV_PORTAL_PORT` unless you override `PUBLIC_FALLBACK_URL`.
- `doctor` reports missing runtime dependencies: run `pnpm install --frozen-lockfile` from the repository.
- `doctor` reports pnpm mismatch: run `corepack prepare pnpm@11.0.8 --activate`.
- Docker does not respond: open Docker Desktop and run `docker compose version`.
- Network `web` is missing: run `./devctl infra-up`.
- `scan` rejects a path: set `DEV_WORKSPACE_ROOT` to the parent workspace folder.
- `scan` returns `needsReview`: the project is missing a compose file, `.env`, or a detectable app service.
- A mode file is missing: run `./devctl prepare <id>`.
- A portal action asks for access: create/login with the local admin user, or use `cat .dev-workspace/portal-write-token` from the active workspace as the emergency admin token.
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
- [Release Notes v1.0.0](docs/releases/v1.0.0.md)
- [GitHub Project Plan](docs/github-project-plan.md)
- [Publish To GitHub](docs/publish-to-github.md)
- [Project Manifest Example](examples/dev.project.yaml)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Agent Operating Model](AGENTS.md)
