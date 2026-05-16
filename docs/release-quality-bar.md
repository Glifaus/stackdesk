# Release Quality Bar

This is the minimum bar before calling any version stable.

## Stability Definition

A stable OSS release means:

- installs predictably on a clean machine
- starts Traefik and the portal reliably
- manages an empty workspace gracefully
- scans common projects without writing files first
- previews risky changes before applying them
- applies onboarding as one operation with rollback for partial file-write failures
- starts/stops projects without deleting data
- reports state accurately
- verifies URLs consistently
- documents known limitations honestly

## Required Checks

Local static checks:

```sh
pnpm run check
pnpm run supply-chain:check
pnpm run portal:evidence
pnpm run portal:interaction
pnpm run compose:check
pnpm test
```

Core CLI smoke checks:

```sh
./devctl --help
./devctl help switch
./devctl registry
./devctl status
./devctl scan examples/fixtures/generic-compose
./devctl preview examples/fixtures/node-api
```

Semantic Compose checks:

- generated Traefik mode resets inherited app `ports`
- generated Traefik mode attaches the routed service to external network `web`
- generated Traefik labels point at the expected internal service port
- generated localhost mode preserves the expected direct host port
- generated mode files pass `docker compose -f <base> -f <mode> config`
- multi-service fixtures route only the app service; workers and databases remain without published ports

Portal smoke checks:

```sh
make up
curl -fsS http://127.0.0.1:7777/api/overview
curl -fsSI http://127.0.0.1:7777/favicon.svg
```

The automated harness also covers the portal HTTP shell, static asset serving, traversal rejection, API `scan -> preview -> onboard -> overview` contract, read-only mode-switch previews, stale switch-plan rejection, localhost port-conflict evidence, Traefik-mode direct host-port warnings, event redaction, demo credential redaction, portal verification evidence contracts and the Workspace health interaction from `Comprobar` to `Ver reporte`.

Clean install rehearsal:

```sh
make install-rehearsal
```

The rehearsal copies the working tree into an isolated checkout, installs with `pnpm install --frozen-lockfile`, runs `./devctl init`, records `doctor` before/after init, exercises install/uninstall of the local CLI symlink and runs `make release-check` without inherited workspace environment variables. Raw logs stay under `.stackdesk-rehearsal/`.

For pre-release runtime evidence:

```sh
STACKDESK_REHEARSAL_RUNTIME=1 make install-rehearsal
```

Docker image smoke:

```sh
make image-smoke
```

The image smoke builds the root `Dockerfile`, starts the self-contained image without mounting the StackDesk checkout, verifies the portal API/assets/doctor report, onboards and starts a tiny Compose project through the Docker socket using host-compatible workspace paths, and removes the temporary project/container/image.

Safety checks:

```sh
rg -n "docker\\s+compose.*down.*(^|\\s)(-v|--volumes)(\\s|$)|migrate:fresh|db:wipe|DROP DATABASE" --glob '!docs/**' --glob '!.github/**' --glob '!scripts/check-supply-chain.mjs' .
rg -n "sk-[A-Za-z0-9]{20,}|xox[baprs]-|ghp_[A-Za-z0-9]{20,}|github_pat_|OPENAI_API_KEY=.*[A-Za-z0-9]" --glob '!docs/**' --glob '!.github/**' --glob '!pnpm-lock.yaml' .
```

Visual checks:

- `pnpm run portal:evidence`
- `pnpm run portal:screenshots` when detail, logs, environment or mobile screenshots need to be regenerated; this intentionally uses an external Playwright/Chrome path instead of adding browser downloads to the default dependency tree
- desktop dashboard screenshot
- add-project wizard screenshot
- project detail screenshot
- logs view screenshot
- environment view screenshot
- mobile dashboard screenshot
- mobile detail/logs/environment screenshots

Committed visual evidence:

- `docs/assets/screenshots/empty-workspace.png`
- `docs/assets/screenshots/dashboard.png`
- `docs/assets/screenshots/onboarding-preview.png`
- `docs/assets/screenshots/project-detail-desktop.png`
- `docs/assets/screenshots/project-detail-mobile.png`
- `docs/assets/screenshots/logs-desktop.png`
- `docs/assets/screenshots/logs-mobile.png`
- `docs/assets/screenshots/environment-desktop.png`
- `docs/assets/screenshots/environment-mobile.png`
- `docs/assets/screenshots/mobile-dashboard.png`

Maintainer screenshot refresh example:

```sh
STACKDESK_PLAYWRIGHT_PACKAGE=/path/to/node_modules/playwright \
STACKDESK_PLAYWRIGHT_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
pnpm run portal:screenshots
```

## Semantic Recipe Contract

Every supported recipe needs a fixture-level check for the observable Compose contract:

| Recipe | Required Semantics |
| --- | --- |
| generic-compose | app service routes through Traefik, inherited host ports reset, no Laravel/Sail/Mailpit assumptions |
| generic-compose multi-service | app service is selected over worker/database services, only the app is routed, auxiliary services remain internal |
| node-vite | Vite port `5173`, HMR/assets labels, inherited host ports reset in Traefik, localhost mode preserves direct Vite access |
| node-api | API service selected over database services, internal port `3000`, `APP_URL`/`PORT` env updates, inherited host ports reset |
| python-api | Python hints detected, internal port `8000`, host port preserved from `.env`, no install/migration commands |
| go-api | Go hints detected, internal port `8080`, host port preserved from `.env`, no `go mod tidy` or codegen |
| laravel-sail | Sail service `laravel.test`, Vite/HMR and Mailpit routes, legacy override compatibility, app/Mailpit host ports reset in Traefik |
| localhost port conflicts | registered project ports are reported as non-blocking warnings with suggested alternatives |
| misconfigured | warnings are surfaced and no files are written without an explicit force path |

## Fixture Matrix

Current fixtures:

| Fixture | Purpose | Required Mode |
| --- | --- | --- |
| generic-compose | plain web service with Compose | Traefik and localhost |
| node-vite | frontend dev server and HMR | Traefik and localhost |
| node-api | API service with Compose and framework dependency detection | Traefik and localhost |
| python-api | Python HTTP API service | Traefik and localhost |
| go-api | Go HTTP API service | Traefik and localhost |
| laravel-sail | Sail style app service, DB, Redis, Mailpit | Traefik and localhost |
| multi-service | app plus worker plus database | Traefik and localhost |
| misconfigured | validates warnings and safe failure | none |

## Dogfooding Lane

Before a public release, run at least one real local walkthrough:

```sh
make demo-init
make demo-preview
make portal-smoke
make runtime-smoke
make dogfood-sample
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl onboard hello-web --mode traefik --start
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl onboard node-health-api --mode traefik --start
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl status
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl verify
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl doctor
curl -fsS http://127.0.0.1:7777/api/overview
```

When reusing an already-running compatible StackDesk portal instead of the current checkout's container, make the exception explicit:

```sh
STACKDESK_PORTAL_SMOKE_ALLOW_EXTERNAL=1 make runtime-smoke
```

Evidence should note whether Traefik-routed services avoid direct inherited host port publishing.

## Regression Rules

Any change touching core project operations must include at least one fixture or smoke check.

Core project operations:

- scan
- add
- prepare
- switch
- start
- stop
- restart
- status
- verify
- logs

## Blockers

Do not release if:

- a destructive command can be triggered without an explicit danger flag
- a project outside allowed workspace roots can be modified
- secrets appear in API responses, logs or screenshots
- raw demo passwords appear in public portal API responses
- Traefik mode exposes direct app host ports unexpectedly
- localhost mode overwrites Traefik config without backup
- dashboard state disagrees with Docker state
- install docs are stale
- `doctor` cannot produce actionable install diagnostics
- supply-chain policy is weakened or bypassed

## Release Evidence

Each release should include:

- version
- commit hash
- OS tested
- Docker version
- image tag and image-smoke result
- fixture results
- screenshots
- known limitations
- upgrade notes
- rollback notes
