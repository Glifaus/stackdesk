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
- Vite frontend
- Next.js
- Rails
- Django
- Symfony
- WordPress
- custom team stacks

Until that split exists, recipes live inside the core module with tests around generated mode files.
