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
pnpm run compose:check
pnpm test
```

Core CLI smoke checks:

```sh
./devctl registry
./devctl status
./devctl scan examples/fixtures/generic-compose
./devctl preview examples/fixtures/node-api
```

Portal smoke checks:

```sh
make up
curl -fsS http://127.0.0.1:7777/api/overview
curl -fsSI http://127.0.0.1:7777/favicon.svg
```

Safety checks:

```sh
rg -n "down -v|migrate:fresh|db:wipe|DROP DATABASE" .
rg -n "sk-[A-Za-z0-9]{20,}|xox[baprs]-|ghp_[A-Za-z0-9]{20,}|github_pat_|OPENAI_API_KEY=.*[A-Za-z0-9]" --glob '!docs/release-quality-bar.md' .
```

Visual checks:

- desktop dashboard screenshot
- add-project wizard screenshot
- project detail screenshot
- logs view screenshot
- mobile dashboard screenshot

Current README evidence:

- `docs/assets/screenshots/dashboard.png`
- `docs/assets/screenshots/onboarding-preview.png`

## Fixture Matrix

The harness should include fixtures for:

| Fixture | Purpose | Required Mode |
| --- | --- | --- |
| generic-compose | plain web service with Compose | Traefik and localhost |
| node-vite | frontend dev server and HMR | Traefik and localhost |
| node-api | API service with Compose and framework dependency detection | Traefik and localhost |
| laravel-sail | Sail style app service, DB, Redis, Mailpit | Traefik and localhost |
| multi-service | app plus worker plus database | Traefik |
| misconfigured | validates warnings and safe failure | none |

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
- Traefik mode exposes direct app host ports unexpectedly
- localhost mode overwrites Traefik config without backup
- dashboard state disagrees with Docker state
- install docs are stale
- supply-chain policy is weakened or bypassed

## Release Evidence

Each release should include:

- version
- commit hash
- OS tested
- Docker version
- fixture results
- screenshots
- known limitations
- upgrade notes
- rollback notes
