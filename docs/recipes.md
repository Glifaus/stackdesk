# Recipes

Recipes are the bridge between "this folder has Docker Compose" and "this project can be managed safely from one workspace".

A recipe should detect a project, explain its confidence, generate safe mode files and avoid assumptions that belong to another stack.

For the full behavioral contract and checklist for adding new core recipes, see [Recipe Authoring Guide](recipe-authoring.md).

## Current Recipes

List recipes:

```sh
./devctl recipes
```

### `generic-compose`

For existing Docker Compose projects.

It detects:

- a Compose file
- Compose services
- a likely app service
- `.env`

It generates:

- conservative Traefik labels for the app service
- external `web` network attachment
- a Traefik mode that resets inherited app `ports` so direct localhost exposure remains mode-specific
- a localhost mode that avoids forcing framework-specific ports

It does not assume Laravel, Sail, Vite, Redis, databases or Mailpit.

### `laravel-sail`

For Laravel Sail style projects.

It can keep Sail conventions available:

- `laravel.test` app service
- Vite/HMR routes
- Mailpit route
- Sail network compatibility

Existing Sail projects default to `legacy-override` unless explicitly migrated.

### `node-vite`

For Compose-backed Vite development servers.

It detects:

- a Compose file
- `package.json`
- a `vite` dependency or script
- a likely app service
- `.env`

It generates:

- Traefik labels for the Vite app service
- HMR-friendly `/vite-hmr` routing
- Vite asset route priorities for common dev-server paths
- localhost port mapping for `5173`
- `compose-file-chain` mode by default

It does not assume Laravel, Sail, Mailpit, databases or a production build step.

Unsupported in the first cut:

- Vite projects with no Docker Compose file
- monorepos with multiple Vite apps
- HTTPS-only dev servers
- custom HMR paths unless the project provides explicit `modeEnv`

### `node-api`

For Compose-backed Node API services.

It detects:

- a Compose file
- `package.json`
- common API packages such as Express, Fastify, Koa, Hapi, Nest, Restify or Apollo
- common Node dev scripts such as `node`, `nodemon`, `tsx`, `ts-node` or `nest`
- a likely app service, preferring `api`, `app`, `web`, `server` and `backend`
- `.env`

It generates:

- Traefik labels for the API service
- `web` network attachment
- localhost port mapping for `3000`
- `APP_URL`, `APP_HOST`, `APP_PORT` and `PORT` mode values
- `compose-file-chain` mode by default

It does not assume Vite, Laravel, Mailpit, databases, workers or a build step.

Unsupported in the first cut:

- Node projects without Docker Compose
- monorepos with multiple API packages
- API services that need HTTPS locally
- custom health checks or path-based routing unless the project provides explicit manifest settings

### `python-api`

For Compose-backed Python API services.

It detects:

- a Compose file
- Python project markers such as `pyproject.toml`, `requirements.txt`, `Pipfile`, `poetry.lock`, `uv.lock` or `setup.py`
- common Python API/framework hints such as FastAPI, Flask, Django, Starlette, Litestar, Sanic, Aiohttp, Uvicorn or Gunicorn
- simple stdlib HTTP sample apps using `http.server` or `socketserver`
- `.env`

It generates:

- Traefik labels for the API service
- `web` network attachment
- localhost port mapping for `8000`, preserving detected `APP_PORT`/`PORT` values
- `APP_URL`, `APP_HOST`, `APP_PORT` and `PORT` mode values
- `compose-file-chain` mode by default

It does not run package installs, database migrations, framework CLIs or worker processes.

Unsupported in the first cut:

- Python projects without Docker Compose
- multi-service apps where web, worker and scheduler services are not clearly separated
- ASGI/WSGI apps that require HTTPS locally
- custom health checks or path-based routing unless the project provides explicit manifest settings

### `go-api`

For Compose-backed Go HTTP API services.

It detects:

- a Compose file
- `go.mod`
- common Go HTTP hints such as `net/http`, `http.ListenAndServe`, Gin, Echo, Fiber, Chi or Gorilla Mux
- a likely app service, preferring `api`, `app`, `web`, `server` and `backend`
- `.env`

It generates:

- Traefik labels for the API service
- `web` network attachment
- localhost port mapping for `8080`, preserving detected `APP_PORT`/`PORT` values
- `APP_URL`, `APP_HOST`, `APP_PORT` and `PORT` mode values
- `compose-file-chain` mode by default

It does not run `go mod tidy`, code generation, migrations or build steps automatically.

Unsupported in the first cut:

- Go projects without Docker Compose
- monorepos with multiple API binaries
- gRPC-only services without HTTP routing metadata
- custom health checks or path-based routing unless the project provides explicit manifest settings

## Scan Confidence

`scan` returns:

- `recipe`
- `confidence`
- `capabilities`
- `needsReview`
- `warnings`

The dashboard should treat low confidence or `needsReview` as a review step, not an automatic write step.

## Recipe Rules

Good recipes are conservative:

- only reset direct app host ports when the selected mode should route through Traefik
- do not run migrations, seeders or install scripts automatically
- do not write secrets
- do not assume framework services exist
- keep generated Compose files small and reviewable
- preserve existing project scripts and workflows

## Future Recipe Packs

The public extension point should eventually allow recipes outside core:

- Next.js
- Rails
- Django
- Symfony
- WordPress
- custom team stacks

Until that split exists, recipes live inside the core module with tests around generated mode files.

Use [Recipe Authoring Guide](recipe-authoring.md) as the current contract for core recipe changes and as the intended shape for future external recipe packs.
