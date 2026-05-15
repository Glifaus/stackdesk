# Open Source Strategy

Dev Workspace Portal should first become a genuinely useful open-source tool, not a thin demo for a paid product.

The open-source version must solve a real pain:

> I have many local Docker Compose projects. I want clean URLs, visible state, safe controls, logs and onboarding metadata without rewriting every project around a new framework.

## Open Source Promise

The OSS edition should include everything needed for daily local development:

- CLI
- local dashboard
- Traefik integration
- project registry
- project manifests
- generic Docker Compose support
- Laravel Sail support
- Node/Vite support
- common database/cache/mail detection
- health and URL checks
- logs
- mode switching
- safe backups
- docs and examples

No core local workflow should be artificially paywalled.

## Differentiation

The product should not compete head-on with DDEV or Lando as a full environment framework. It should compete on project-level visibility and low-intrusion adoption.

Compared with DDEV:

- DDEV is excellent for supported PHP/CMS stacks and writes Compose details for you.
- Dev Workspace Portal should preserve existing Compose projects and make many heterogeneous projects visible together.

Compared with Lando:

- Lando gives a cross-platform Docker development abstraction with project config.
- Dev Workspace Portal should be lighter to adopt for existing projects and more dashboard/onboarding oriented.

Compared with Laravel Herd:

- Herd is polished and Laravel/PHP focused.
- Dev Workspace Portal should be Docker Compose and multi-stack focused.

Compared with Portainer:

- Portainer is a broad container management UI.
- Dev Workspace Portal should understand projects, recipes, URLs, demo users, local modes and developer workflows.

Compared with Dockge:

- Dockge is close to the Compose-manager space and is therefore the most direct product-shape risk.
- Dev Workspace Portal should avoid becoming a raw stack editor and instead own the local developer workspace: project discovery, `.test` URLs, recipes, safe mode switching, onboarding metadata and health checks.

## First-Class Project Types

MVP support:

- generic Docker Compose
- Laravel Sail
- Node/Vite frontend
- Node API

Next support:

- Symfony
- Rails
- Django/FastAPI
- WordPress
- static sites
- Go API
- mixed frontend/backend project folders

Long-term support:

- plugin recipes from the community
- custom recipe packs
- monorepo app discovery
- cross-project dependencies

## What Must Feel Great

The first ten minutes:

1. Install.
2. Start portal.
3. Add an existing project.
4. See what was detected.
5. Preview changes.
6. Start with Traefik.
7. Open the app URL.
8. See logs and service health.

Daily use:

- glance at what is running
- start or stop projects without remembering commands
- open app/mail/admin URLs
- verify all active projects
- switch between Traefik and localhost mode
- inspect logs quickly

Team onboarding:

- clone a project
- run the documented command
- manifest gives URLs and demo users
- safe setup avoids destructive scripts

## Community Model

Repository must include:

- clear README
- quickstart
- docs for adding projects
- recipe authoring guide
- architecture notes
- security model
- contributing guide
- issue templates
- screenshots
- demo workspace

Contributor-friendly areas:

- recipes
- docs
- icons/theme
- fixture projects
- OS support notes
- translations later

## License

Recommended license:

- Apache-2.0 if we want explicit patent grant and company-friendly adoption
- MIT if we want maximum simplicity

Default recommendation: Apache-2.0.

## Release Philosophy

Do not announce broadly until:

- install path is repeatable
- empty-state portal looks intentional
- at least three project types work
- safety model is documented
- there is a demo GIF or screenshots
- first issues are ready for contributors
