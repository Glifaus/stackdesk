# Recipes

Recipes are the bridge between "this folder has Docker Compose" and "this project can be managed safely from one workspace".

A recipe should detect a project, explain its confidence, generate safe mode files and avoid assumptions that belong to another stack.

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

- do not remove ports unless the stack-specific behavior is known
- do not run migrations, seeders or install scripts automatically
- do not write secrets
- do not assume framework services exist
- keep generated Compose files small and reviewable
- preserve existing project scripts and workflows

## Future Recipe Packs

The public extension point should eventually allow recipes outside core:

- Node API
- Next.js
- Rails
- Django
- Symfony
- WordPress
- custom team stacks

Until that split exists, recipes live inside the core module with tests around generated mode files.
