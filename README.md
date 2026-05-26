# StackDesk

[![Release](https://img.shields.io/badge/release-v1.1.2-145f56)](docs/releases/v1.1.2.md)
[![Verify](https://github.com/Glifaus/stackdesk/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/Glifaus/stackdesk/actions/workflows/verify.yml)
[![Image](https://github.com/Glifaus/stackdesk/actions/workflows/image.yml/badge.svg?branch=main)](https://github.com/Glifaus/stackdesk/actions/workflows/image.yml)
[![Rehearsal](https://github.com/Glifaus/stackdesk/actions/workflows/rehearsal.yml/badge.svg?branch=main)](https://github.com/Glifaus/stackdesk/actions/workflows/rehearsal.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Node.js >=22.13](https://img.shields.io/badge/node-%3E%3D22.13-43853d)](package.json)
[![pnpm 11.0.8](https://img.shields.io/badge/pnpm-11.0.8-f69220)](package.json)
[![Docker Compose](https://img.shields.io/badge/Docker%20Compose-required-2496ed)](docs/install.md)
[![Traefik](https://img.shields.io/badge/Traefik-local%20routing-24a1c1)](docs/technical-architecture.md)
[![Security](https://img.shields.io/badge/security-policy-6f42c1)](SECURITY.md)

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

Additional committed evidence: [empty workspace](docs/assets/screenshots/empty-workspace.png), [onboarding preview](docs/assets/screenshots/onboarding-preview.png), [logs](docs/assets/screenshots/logs-desktop.png), [mobile dashboard](docs/assets/screenshots/mobile-dashboard.png), [narrow mobile dashboard](docs/assets/screenshots/mobile-narrow-dashboard.png), [tiny mobile dashboard](docs/assets/screenshots/mobile-tiny-dashboard.png), [mobile attention center](docs/assets/screenshots/action-center-mobile.png) and [tablet dashboard](docs/assets/screenshots/tablet-dashboard.png).

## Why StackDesk

StackDesk is for developers and small teams who run many Docker Compose projects on one laptop, workstation or private admin server and want the boring operational questions answered quickly:

- Which stacks are running, stopped or unhealthy?
- Which URLs should I open?
- Which ports or Traefik labels are conflicting?
- What will be written if I onboard this project?
- Can I start, stop, switch, verify or inspect logs without remembering every Compose command?
- Can an AI/TUI client operate the same workflow without shelling into the server by hand?

## What StackDesk Does

- Gives one dashboard for many local or private Compose-backed projects.
- Scans existing projects and suggests a small StackDesk manifest.
- Previews onboarding, mode switches, writes, diffs and rollback metadata before touching files.
- Prepares Traefik `.test` URLs and optional local HTTPS without hand-editing every project.
- Switches projects between Traefik routing and direct localhost ports.
- Shows published Docker ports outside the StackDesk registry so collisions are explainable.
- Starts, stops, restarts, verifies and tails logs for registered projects.
- Plans and runs safe recovery for stopped or partial stacks with `docker compose up -d`, useful after Docker daemon restarts.
- Persists sanitized HTTP verification evidence in the workspace so health checks survive portal reloads.
- Adds dashboard search, filters and compact list mode for larger workspaces.
- Provides backup history and manual restore for StackDesk-managed config files.
- Flags risky setup scripts with a local AI analysis pass before an admin runs them.
- Exposes the same safe core through CLI, portal and MCP tools for AI clients/TUIs.
- Keeps the product generic through recipes for common stack shapes, not Laravel-only assumptions.
- Includes English and Spanish UI with a small in-app language switch.

## Scope

StackDesk is not a deployment platform, a SaaS control plane or a replacement for Docker Desktop/Portainer. It is a local/private operations console for development stacks. Demo users are explicit metadata declared by the admin; StackDesk does not inspect application databases or discover real users.

## Status

StackDesk `v1.1.2` is the current stable release for local machines and private admin hosts that manage development stacks. It includes the v1.0 safety foundation plus Recovery Center, persisted HTTP evidence, compact project filters, safer metadata editing, MCP recovery tools, an actionable attention center, project activity timelines, focused task views for logs/verification/recovery, a guided onboarding wizard, stronger responsive evidence down to 300px, release workflow hardening for authenticated runtime smoke checks and a portal fix for protected project actions such as HTTP verification.

## Requirements

- Node.js `>=22.13`
- Corepack and pnpm `11.0.8`
- Docker with the Compose plugin, including Compose merge reset support. `./devctl doctor` verifies this capability locally.
- `make`
- `curl`
- Port `80` available for Traefik `.test` URLs
- Local DNS or hosts support for `.test` names, or the fallback portal URL below

## Platform Support

StackDesk `v1.1.2` supports:

- macOS with Docker Desktop or OrbStack.
- Linux with Docker Engine, Docker Desktop or a compatible Docker daemon.
- Windows through WSL2 with Docker Desktop WSL integration enabled.

Native Windows PowerShell/CMD is not a supported Docker runtime in `v1.1.2` because Traefik and the StackDesk Docker socket proxy expect the Linux Docker socket at `/var/run/docker.sock`. The CLI core is Node-based, but for Windows machines the recommended and tested path is to clone and run StackDesk inside WSL2, keep managed projects under a WSL-visible workspace, and browse through `http://127.0.0.1:7777` or the configured `.test` hosts.

## Choose Your Setup

| Scenario | Recommended path |
| --- | --- |
| Fast local start | `./start.sh`, choose a mode, then open `http://127.0.0.1:7777`. |
| Start and register one project | `./start.sh --project /path/to/app --mode traefik`. |
| Existing projects outside this checkout | `./start.sh --workspace /path/to/workspace` or `./install.sh --workspace /path/to/workspace`. |
| Conservative guided install | `./install.sh`, then `stackdesk up` or `make up`. |
| Manual/audited bootstrap | Corepack, `pnpm install --frozen-lockfile`, `./devctl init`, `make up`. |
| Private VPS/admin server | Install on the VPS with `--workspace`, then use SSH for portal/admin access and MCP stdio. |
| AI or TUI client on the same machine | `stackdesk mcp` or `stackdesk-mcp`. |
| AI or TUI client controlling a VPS | Generate an opencode SSH stdio config with `stackdesk mcp-opencode-config`. |
| Clean removal | `stackdesk uninstall`, `./uninstall.sh --dry-run`, then `./uninstall.sh`. |

## Quickstart

Fast path:

```sh
git clone https://github.com/Glifaus/stackdesk.git
cd stackdesk
./start.sh
```

`./start.sh` is the easiest first run. It wraps the guided installer, leaves the portal running, and can also scan/register a project in the same flow:

```sh
./start.sh --project /path/to/app --mode traefik
./start.sh --project /path/to/app --mode traefik-https
./start.sh --project /path/to/app --mode localhost --yes
```

Modes:

| Mode | What it starts | Use it when |
| --- | --- | --- |
| `traefik` | Traefik, portal and optional project start | You want stable `.test` URLs and fewer localhost port collisions. |
| `traefik-https` | Same as Traefik, with HTTPS labels | You want local HTTPS. Browsers still need `./devctl tls trust` for a clean padlock. |
| `localhost` | Portal plus optional project start | You want direct localhost ports and do not need StackDesk Traefik. |
| `portal` | Portal only | You only want the dashboard/MCP/admin surface running. |

Without `--yes`, project onboarding stops after the preview and asks before writing files or starting the project. With `--dry-run`, it prints the installer and onboarding plans without changing anything.

Conservative guided install/preflight:

```sh
git clone https://github.com/Glifaus/stackdesk.git
cd stackdesk
./install.sh
```

The wizard checks Node, Corepack/pnpm, Docker CLI, Docker Compose, Docker daemon state, workspace state and local Docker providers such as Docker Desktop or OrbStack. It asks before running setup actions, can open Docker Desktop/OrbStack on macOS when the CLI exists but the daemon is stopped, and keeps `http://127.0.0.1:7777` as the fallback when `.test` DNS is not ready.

Useful installer options:

| Option | Use it when |
| --- | --- |
| `--dry-run` | You want the environment report and planned actions only. |
| `--dry-run --json` | You want a machine-readable support/preflight report. |
| `--workspace /path/to/workspace` | Your projects live outside the StackDesk checkout. |
| `--no-start` | You want setup without starting Traefik or the portal yet. |
| `--trust-local-cert` | You want the installer to offer local HTTPS trust after review. |
| `--non-interactive` | You want CI/support diagnostics without prompts. |
| `--strict` | You want required-check failures to exit non-zero. |

The installer can also add local commands:

```sh
stackdesk up
stackdesk doctor
stackdesk mcp
stackdesk scan /path/to/project
stackdesk uninstall
```

`stackdesk up` starts Traefik plus the portal from any terminal. `stackdesk-devctl` is also installed as a direct CLI alias for lower-level commands, and `stackdesk-mcp` exposes the MCP server to AI clients.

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

Update an existing checkout:

```sh
git fetch --prune origin
git pull --ff-only
corepack prepare pnpm@11.0.8 --activate
pnpm install --frozen-lockfile
./devctl doctor
stackdesk up
```

`./devctl doctor` returns structured JSON with install checks, environment metadata and `nextActions`. Errors mean StackDesk cannot reliably run yet; warnings cover things that may be expected before `make up`, such as the `web` Docker network not existing, `.test` names not resolving, direct host ports still published by a Traefik-mode legacy project, or ports already occupied by a running StackDesk instance. The portal also exposes a Diagnostico panel; it intentionally skips host port, DNS and host-tool probes when running from a container, so use the CLI doctor for complete host diagnostics.

Open:

- Portal fallback: `http://127.0.0.1:7777`
- Portal through HTTPS: `https://stackdesk.test`
- Portal HTTP fallback: `http://stackdesk.test`
- Traefik dashboard: `http://traefik.test/dashboard/`
- Traefik dashboard through HTTPS: `https://traefik.test/dashboard/`

On first portal login, create the local `admin` user. If no users exist yet, StackDesk asks for the local admin token before creating that account; run `stackdesk token` to locate the token file on the machine that hosts StackDesk.

Daily commands:

| Command | Purpose |
| --- | --- |
| `stackdesk up` | Start Traefik and the containerized portal. |
| `stackdesk down` | Stop the portal and Traefik without deleting volumes. |
| `stackdesk restart` | Restart StackDesk services. |
| `stackdesk status` | Show infra, portal and registered project status. |
| `stackdesk doctor` | Check local runtime, Docker, Compose, registry and port readiness. |
| `stackdesk open` | Open the configured portal URL when the host supports it. |
| `stackdesk token` | Print the emergency local portal token path. |
| `stackdesk workspace` | Print the active managed workspace root. |
| `stackdesk devctl ...` | Run lower-level StackDesk CLI commands from the installed wrapper. |
| `stackdesk mcp` | Run the MCP stdio server for AI clients and TUIs. |
| `stackdesk uninstall` | Run guided cleanup. |

For a clean browser padlock on local HTTPS, run `./devctl tls trust` after reviewing `./devctl tls trust --dry-run`. StackDesk installs a local root CA in the current OS/user trust store when supported and `./devctl tls untrust` removes it again. This is optional: HTTPS serves without it, but browsers warn because `.test` cannot use a public certificate authority. When new project hosts are added, `tls trust` refreshes the Traefik server certificate without rotating the trusted root CA.

Useful checks and safe snapshots:

```sh
./devctl --help
./devctl status
./devctl scan examples/fixtures/generic-compose
./devctl ai analyze examples/fixtures/node-api
./devctl preview examples/fixtures/node-api
./devctl backups <project-id>
./devctl backup <project-id>
./devctl recover --dry-run
./devctl recover <project-id> --dry-run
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

The portal scan assistant always uses the local rule engine from the browser/API surface. Use the CLI or MCP stdio tools for explicit remote AI reviews so a read-only dashboard request cannot spend provider credits or read project environment keys.

## MCP Server

StackDesk can run as a stdio MCP server for AI clients and TUIs such as opencode, VS Code MCP clients and similar tools:

```sh
./stackdesk mcp
stackdesk-mcp
```

The MCP server exposes the same guarded flow as the CLI and portal:

- workspace info, doctor and runtime summary
- folder scan and onboarding preview
- add/onboard/prepare/switch/remove with dry-run defaults for writes
- start/stop/restart/logs/verify for registered projects
- recovery plan/recover tools and persisted HTTP verification history
- Traefik, portal and full StackDesk start/stop controls

File-writing and recovery tools default to `dryRun: true` where review matters; container start/stop tools run immediately and never delete Docker volumes.

For a VPS or private admin host, keep MCP on stdio over SSH instead of opening an HTTP endpoint:

```sh
stackdesk mcp-opencode-config deploy@example.com --remote-path /opt/stackdesk --workspace /srv/projects
```

That prints an opencode config where `ssh` is the local process and `./stackdesk mcp` runs on the VPS. This keeps Docker and filesystem access on the server without exposing a public MCP HTTP endpoint.

See [MCP Server](docs/mcp.md) for local config examples, the SSH smoke test, opencode details and the full tool list.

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
stackdesk-mcp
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

## Private VPS Or Admin Server

StackDesk can manage projects on a VPS or private admin host. Keep it private: do not expose the portal or MCP directly to the public internet.

On the VPS:

```sh
git clone https://github.com/Glifaus/stackdesk.git /opt/stackdesk
cd /opt/stackdesk
./install.sh --workspace /srv/projects --no-start
make install-local
stackdesk doctor
stackdesk up
```

Use a normal deploy/admin user with SSH key auth. That user needs access to `/srv/projects` and the Docker daemon, usually through the `docker` group on Linux. Avoid `root` unless your server is already managed that way.

For portal access from your laptop, prefer an SSH tunnel:

```sh
ssh -L 7777:127.0.0.1:7777 deploy@example.com
```

Then open `http://127.0.0.1:7777` locally. If you place StackDesk behind a reverse proxy anyway, require HTTPS and strong authentication.

For opencode or another local AI/TUI client, use SSH stdio MCP:

```sh
stackdesk mcp-opencode-config deploy@example.com \
  --remote-path /opt/stackdesk \
  --workspace /srv/projects \
  --name stackdesk-vps
```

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

## Operating Projects

After a project is registered:

```sh
./devctl status
./devctl status <project-id>
./devctl start <project-id>
./devctl stop <project-id>
./devctl restart <project-id>
./devctl logs <project-id> --tail 100
./devctl logs <project-id> --service web --tail 100
./devctl verify <project-id> --persist
./devctl recover --dry-run
./devctl recover <project-id>
./devctl backups <project-id>
./devctl backup <project-id> --label before-change
./devctl restore <project-id> <backup-id> --dry-run
```

Use `stackdesk devctl ...` for the same commands when you installed the friendly wrapper.

## Recovery And Evidence

Recovery is explicit and reviewable. StackDesk detects stopped or partial projects, missing expected services, Traefik/network drift and mode mismatch, then proposes a plan before running anything. Recovery uses `docker compose up -d` so missing dependencies can come back after a Docker restart without deleting volumes.

```sh
./devctl recover --dry-run --json
./devctl recover <project-id> --dry-run --json
./devctl recover <project-id>
./devctl verify <project-id> --persist
```

The portal shows the same Recovery Center and exposes these local/private APIs for dashboard and client integrations:

- `GET /api/recovery`
- `POST /api/recovery`
- `POST /api/projects/:id/recover`
- `GET /api/projects/:id/activity`
- `GET /api/projects/:id/verification`
- `GET /api/projects?compact=1&q=&state=&recipe=&attention=`

HTTP checks persisted with `--persist`, the portal verify action, or MCP are stored as sanitized JSON Lines in `.dev-workspace/http-verification.jsonl`. URLs are stripped of embedded credentials before storage, and summaries survive portal reloads.

The dashboard also includes an **Atencion** center that groups recovery actions, project drift, HTTP failures, Docker port conflicts and doctor findings into one actionable list. Project detail pages include an activity timeline built from `.dev-workspace/portal-audit.jsonl`, plus focused task views for logs, verification, mode previews and recovery so daily actions do not bury the user in the full project detail view.

Recovery from the portal is intentionally two-step: **Recuperar workspace** or **Recuperar proyecto** opens a preview that lists scoped actions and the `docker compose up -d` commands first. Nothing is executed until the admin presses **Ejecutar recovery** in that preview.

The **Anadir** flow uses a guided onboarding wizard after a folder scan. It keeps the recommended Traefik start path visible, but also offers **Traefik HTTPS** and **Registrar sin preparar** for safer incremental adoption.

Auto-recovery is available, but disabled by default. The recommended path is the portal: open **Recovery Center -> Configurar auto**, enable it, choose the check interval and save. The portal persists that choice in `.dev-workspace/portal-settings.json`, so it survives container restarts without editing shell files.

Use environment variables only when you want deployment-time defaults on a trusted local/private admin host where StackDesk is allowed to start missing containers without a click:

```sh
DEV_PORTAL_AUTO_RECOVERY=1 stackdesk up
DEV_PORTAL_AUTO_RECOVERY=1 DEV_PORTAL_AUTO_RECOVERY_INTERVAL_MS=60000 stackdesk up
```

Configuration:

| Variable | Default | Purpose |
| --- | --- | --- |
| `DEV_PORTAL_AUTO_RECOVERY` or `STACKDESK_AUTO_RECOVERY` | `0` | Enables automatic workspace recovery from the portal process. |
| `DEV_PORTAL_AUTO_RECOVERY_INTERVAL_MS` or `STACKDESK_AUTO_RECOVERY_INTERVAL_MS` | `60000` | Interval between recovery checks, clamped between 10 seconds and 1 hour. |
| `DEV_PORTAL_AUTO_RECOVERY_START_DELAY_MS` or `STACKDESK_AUTO_RECOVERY_START_DELAY_MS` | `15000` | Delay before the first automatic check after portal startup. |

If a saved UI setting exists, it wins over the environment defaults. Switching it off from the portal returns StackDesk to manual recovery without changing any project.

When `DEV_PORTAL_READ_ONLY=1`, auto-recovery is reported as blocked and does not execute actions. Auto-recovery still uses the same safe recovery plan as manual recovery and never runs `down -v` or deletes volumes.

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
- Portal settings: `.dev-workspace/portal-settings.json`
- HTTP verification evidence: `.dev-workspace/http-verification.jsonl`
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
- portal read APIs require a local login session or local admin token by default; the first browser login can create the initial `admin` user only after presenting the local admin token
- the portal UI clears and hides project names, URLs, ports, services and attention items until a valid local session or admin token is present
- portal write actions require a local login session with role permissions, or the local admin token fallback from `DEV_PORTAL_WRITE_TOKEN` or `.dev-workspace/portal-write-token`
- single-user local installs can opt out of read login explicitly with `DEV_PORTAL_REQUIRE_READ_AUTH=0`; first-admin token bootstrap can also be relaxed with `DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED=0`
- the portal sends restrictive browser security headers, uses `HttpOnly`/`SameSite=Strict` session cookies and rate-limits failed login/token attempts
- the containerized portal talks to Docker through a local `docker-socket-proxy` sidecar instead of mounting the Docker socket directly
- portal events are persisted to `.dev-workspace/portal-audit.jsonl` after sanitization
- shared/admin hosts can set `DEV_PORTAL_READ_ONLY=1` to disable portal write actions while keeping monitoring available
- auto-recovery is disabled by default and must be enabled explicitly from the portal or with `DEV_PORTAL_AUTO_RECOVERY=1` / `STACKDESK_AUTO_RECOVERY=1`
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
- A portal button reports `Unknown project action`: restart the portal after updating StackDesk with `stackdesk restart` or `docker compose -p stackdesk -f dev-portal/compose.yaml restart dev-portal` so the running Node process reloads the current routes.
- A project start shows an error but containers keep appearing: check `.dev-workspace/portal-audit.jsonl` and the project logs. StackDesk waits longer for lifecycle commands now; for very slow pulls/builds you can raise `STACKDESK_START_TIMEOUT_MS`, `STACKDESK_STOP_TIMEOUT_MS` or `STACKDESK_RESTART_TIMEOUT_MS` before starting the portal.
- Recovery shows pending actions: open the Recovery Center preview first, review the listed project/actions/commands, then press **Ejecutar recovery** only if the plan matches what you want.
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
- [MCP Server](docs/mcp.md)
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
- [Release Notes v1.1.2](docs/releases/v1.1.2.md)
- [Release Notes v1.1.1](docs/releases/v1.1.1.md)
- [Release Notes v1.1.0](docs/releases/v1.1.0.md)
- [Release Notes v1.0.0](docs/releases/v1.0.0.md)
- [GitHub Project Plan](docs/github-project-plan.md)
- [Publish To GitHub](docs/publish-to-github.md)
- [Project Manifest Example](examples/dev.project.yaml)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Agent Operating Model](AGENTS.md)
