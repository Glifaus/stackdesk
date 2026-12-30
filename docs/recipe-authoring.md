# Recipe Authoring Guide

Recipes are how StackDesk turns an ordinary Docker Compose folder into a project that can be scanned, previewed, routed through Traefik, started, stopped and explained from the dashboard.

This guide documents the contract that core recipes follow today. External recipe packs are not available yet, so new recipes currently live in the core module. The goal is to keep the behavior stable enough that a future plugin API can reuse the same shape.

## Current Core Recipes

StackDesk currently supports:

- `generic-compose`
- `laravel-sail`
- `node-vite`
- `node-api`
- `python-api`
- `go-api`

The source of truth is the recipe list in `_dev/lib/devctl-core.mjs`, the fixtures under `examples/fixtures/`, and the harness assertions in `tests/cli-smoke.test.mjs`.

## Recipe Contract

A recipe must make four things clear:

- what it can detect
- which service is the application service
- which ports belong to Traefik mode and localhost mode
- which files it may generate without surprising the project owner

The observable lifecycle is:

```text
scan -> preview -> onboard
              \-> add -> prepare -> switch
```

`scan` is read-only. It should return a conservative result with:

- `recipe`
- `confidence`
- `capabilities`
- `composeFile`
- `composeServices`
- `appService`
- `detectedPorts`
- `needsReview`
- `warnings`
- `portConflicts`
- `suggestedLocalhostPorts`

If StackDesk cannot find a Compose file, an app service or a `.env` file, the project should be marked `needsReview`. Write-capable commands must refuse to mutate it unless the caller explicitly forces the path.

`preview` is also read-only. It builds the planned `add`, `prepare` and `switch` operations and returns planned writes, sanitized diffs, snapshots and rollback metadata. The dashboard uses this plan before showing a destructive-looking button.

`prepare` may create:

- `compose.modes/compose.traefik.yaml`
- `compose.modes/compose.localhost.yaml`
- `dev.project.yaml`

`prepare` must take a backup before real writes. Mode files should be small, readable and limited to the app-facing differences needed by StackDesk.

`switch` may activate only:

- `traefik`
- `localhost`

The selected strategy decides how the mode is applied:

- `compose-file-chain`: run Compose with the base file plus the selected mode file.
- `legacy-override`: copy the selected mode into `docker-compose.override.yml` for tools that auto-load that file, such as Laravel Sail.

## Detection Rules

All recipes start with the generic Compose baseline:

- detect `compose.yaml`, `compose.yml`, `docker-compose.yml` or `docker-compose.yaml`
- read `.env` when present
- run `docker compose config --services`
- pick the app service conservatively

Service selection prefers:

```text
laravel.test
app
api
web
server
backend
php
nginx
```

If no preferred service exists, StackDesk falls back to the first Compose service and lowers confidence through warnings when other required signals are missing.

Framework detection should use cheap local evidence only:

- package manifests
- Compose service names, image names and commands
- small source-file hints
- `.env` port values

A recipe must not run package managers, framework CLIs, migrations, seeders, code generators or build commands during detection.

## Mode Semantics

Traefik mode must:

- reset inherited app `ports` with Compose `!reset []`
- expose the internal app port
- add `traefik.enable=true`
- set `traefik.docker.network=web`
- create a router for the local host name (`.localhost` by default)
- point the Traefik service at the app's internal port
- attach the routed app service to the external `web` network

Localhost mode must:

- preserve a direct local workflow
- prefer detected `.env` or Compose host ports
- avoid assumptions from unrelated frameworks
- keep the generated file as small as possible

For generic Compose projects, localhost mode can be intentionally minimal because the base Compose file may already publish the local port.

## Port Rules

Recipes should preserve existing port intent in this order:

1. explicit CLI options such as `--app-port`, `--web-port` or `--vite-host-port`
2. `.env` values
3. Compose `ports`
4. recipe defaults

Currently recognized env values include:

- `APP_PORT`
- `PORT`
- `VITE_PORT`
- `FORWARD_VITE_PORT`
- `FORWARD_MAILPIT_PORT`
- `FORWARD_MAILPIT_DASHBOARD_PORT`

Default internal ports:

| Recipe | Internal app port | Default localhost port |
| --- | ---: | ---: |
| `generic-compose` | `80` | `8080` |
| `laravel-sail` | `80` | `8080` |
| `node-vite` | `5173` | `5173` |
| `node-api` | `3000` | `3000` |
| `python-api` | `8000` | `8000` |
| `go-api` | `8080` | `8080` |

Port conflicts are warnings, not automatic blockers. The recipe should surface enough structure for the portal to explain the collision and suggest a free alternative.

## Manifest Contract

`prepare` writes a portable project manifest:

```yaml
schemaVersion: 1
id: my-api
name: My Api
type: node-api
recipe: node-api
composeFile: compose.yaml
composeProject: my-api
appService: api
activeMode: traefik
modeStrategy: compose-file-chain
webPort: 3000
urls:
  traefik: http://my-api.localhost
  localhost: http://localhost:3000
localhostPorts:
  app: 3000
modes:
  traefik:
    composeFile: compose.modes/compose.traefik.yaml
  localhost:
    composeFile: compose.modes/compose.localhost.yaml
```

Do not put machine-specific absolute paths in `dev.project.yaml`. Local paths belong in the workspace registry under `.dev-workspace/projects.yaml`.

## Safety Invariants

Every recipe must preserve these guarantees:

- no writes outside `DEV_WORKSPACE_ROOT`
- no absolute `composeFile` or `envTemplate` paths
- no symlink escapes
- no destructive Docker commands such as `down -v`
- no database wipes, migrations or seeders by default
- no package installs or dependency rewrites during scan or prepare
- no raw secret values in plan diffs, API responses, screenshots or event logs
- dry-run and preview plans available before writes
- backup before real writes
- rollback on partial write failure
- workspace lock around mutations

If a recipe cannot decide safely, it should return `needsReview` and explain why.

## Adding A Core Recipe

Until external recipe packs exist, adding a recipe means changing core code and tests.

1. Add the recipe metadata to `RECIPE_DEFINITIONS` in `_dev/lib/devctl-core.mjs`.
2. Add detection helpers near the existing `detect*Project` functions.
3. Update `inferRecipe` with a conservative priority.
4. Add recipe defaults for app service, internal port and localhost port.
5. Add Traefik and localhost mode generators.
6. Add a fixture under `examples/fixtures/<recipe-id>/`.
7. Add scan tests for type, recipe, app service, capabilities, confidence and detected ports.
8. Add prepare tests that inspect generated mode files and env updates.
9. Add semantic Compose tests that run `docker compose config` against base plus mode files.
10. Update `docs/recipes.md`, this guide and the release quality matrix.

Do not add a recipe only by writing docs. The fixture and semantic Compose test are the contract.

## Example Expectations

`generic-compose`:

- detects a Compose file and a likely app service
- does not assume framework services
- Traefik mode resets inherited app host ports
- localhost mode may be a no-op if base Compose already publishes ports

`node-vite`:

- detects `vite` from dependencies or scripts
- routes the dev server port
- adds HMR and common Vite asset routes
- avoids Laravel, Mailpit and database assumptions

`node-api`:

- detects common API packages or Node server scripts
- prefers an `api` service over database services
- uses `3000` as the default internal and localhost port
- writes `APP_URL`, `APP_HOST` and `PORT` mode values, plus `APP_PORT` for localhost mode

`python-api`:

- detects Python project markers and API/framework hints
- supports FastAPI, Flask, Django, Starlette and simple stdlib HTTP examples
- uses `8000` as the default internal and localhost port
- never runs installers, migrations or framework CLIs

`go-api`:

- detects `go.mod` and HTTP hints such as `net/http`
- supports common routers such as Gin, Echo, Fiber, Chi and Gorilla Mux
- uses `8080` as the default internal and localhost port
- never runs `go mod tidy`, code generation or build steps

`laravel-sail`:

- detects `vendor/bin/sail`
- prefers service `laravel.test`
- preserves Sail compatibility with `legacy-override`
- routes app, Vite/HMR and Mailpit through Traefik
- keeps localhost Vite and Mailpit ports available

## Acceptance Checklist

Before merging a recipe change:

```sh
./devctl recipes
./devctl scan examples/fixtures/<recipe-id>
./devctl preview examples/fixtures/<recipe-id>
pnpm run check
pnpm test
pnpm run compose:check
```

When a recipe changes generated mode semantics, also run the relevant dogfood or runtime smoke lane before release.

## Future External Packs

The intended external recipe shape is:

```text
detect(projectPath)
scan(projectPath)
prepare(project, options)
generateTraefikMode(project)
generateLocalhostMode(project)
verify(project)
docs(project)
```

That API is not implemented yet. The current guide should be treated as the behavioral contract that future recipe packs must match.
