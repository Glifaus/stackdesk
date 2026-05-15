# Dev Workspace Portal

Dev Workspace Portal is an early prototype for managing local Docker Compose projects from one place.

It provides:

- a `devctl` CLI for scanning, registering, starting, stopping, switching and verifying projects
- a small local dashboard for project state, URLs, logs and demo users
- a Traefik baseline for comfortable `.test` URLs
- a manifest-first model through `dev.project.yaml`

This repository was extracted from a working local setup and is intentionally still marked as prototype code. The next branch focuses on turning it into an exportable product.

## Current Prototype

```sh
make up
./devctl status
./devctl scan /path/to/project
```

Local verification harness:

```sh
npm run verify
```

By default the workspace root is the repository directory. To manage another folder:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl status
```

## Local URLs

- Portal: `http://dev-portal.test`
- Portal fallback: `http://127.0.0.1:7777`
- Traefik dashboard: `http://traefik.test/dashboard/`

## Productization

The `productization-plan` branch contains the first detailed extraction plan:

- [Product Plan](docs/product-plan.md)
- [OSS Roadmap](docs/roadmap-oss.md)
- [Open Source Strategy](docs/open-source-strategy.md)
- [Competitive Positioning](docs/competitive-positioning.md)
- [Harness Engineering](docs/harness-engineering.md)
- [Technical Architecture](docs/technical-architecture.md)
- [UX Product Direction](docs/ux-product-direction.md)
- [Milestone 1 Core Foundation](docs/milestone-1-core-foundation.md)
- [Release Quality Bar](docs/release-quality-bar.md)
- [GitHub Project Plan](docs/github-project-plan.md)
- [Publish To GitHub](docs/publish-to-github.md)
- [Project Manifest Example](examples/dev.project.yaml)

Community files:

- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Agent Operating Model](AGENTS.md)
