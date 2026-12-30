# Product Plan: StackDesk

## 1. Product Thesis

StackDesk should become a local control plane for real development projects that already use Docker Compose, Laravel Sail or similar tooling.

The product is not trying to replace DDEV, Lando, Herd, Portainer or Docker Desktop. Its angle is different:

> Keep each project close to its existing setup, but make discovery, URLs, Traefik, logs, health checks, demo users and safe start/stop workflows visible from one place.

The strongest market is teams that manage many client or internal projects and waste time remembering ports, URLs, setup scripts, Mailpit URLs, demo credentials, Docker states and project-specific commands.

## 2. Target Users

Primary users:

- small agencies with 5-50 client projects
- Laravel/PHP teams using Sail with custom Docker Compose files
- full-stack teams with several APIs, dashboards and frontend apps
- freelancers who rotate between many local projects
- technical leads who onboard new developers frequently

Secondary users:

- teams with Symfony, Rails, Node, Python or generic Compose apps
- QA/product teams that need stable local demo environments
- maintainers of internal tools who need quick project switching

Not the first target:

- Kubernetes-first teams
- users who want a fully hosted PaaS
- production deployment orchestration
- teams that already use one strict monorepo and one command for everything

## 3. Core Problem

Local project sprawl creates small repeated costs:

- project URLs are inconsistent or forgotten
- Traefik labels drift between projects
- localhost ports collide
- setup scripts often mix safe actions with destructive ones
- project state is hidden until you run several Docker commands
- Mailpit, Vite, queues, DB and Redis are hard to see together
- demo users live in docs, Slack, seeders or memory
- new developers need a long setup checklist
- teams avoid improving local infrastructure because each project is slightly different

The product should turn this into a predictable flow:

1. Add a folder.
2. Scan it safely.
3. Prepare a manifest and optional mode files.
4. Start it in Traefik or localhost mode.
5. See state, URLs, logs, users and checks.
6. Stop/restart/switch without destructive side effects.

## 4. Positioning

Working positioning:

> A local dashboard and CLI for Docker Compose projects, built for teams that want nice local URLs, safe project switching and zero tribal knowledge.

Alternative short taglines:

- "Local project control for Docker Compose teams."
- "One dashboard for every local app."
- "Traefik URLs, Compose projects and demo users in one place."

Product category:

- local development control plane
- Docker Compose workspace manager
- developer onboarding assistant

## 5. Competitive Map

DDEV and Lando:

- strong full environment frameworks
- opinionated project setup
- excellent for supported stacks
- less focused on preserving arbitrary existing scripts and exposing product-like dashboard metadata

Laravel Herd:

- excellent Laravel/PHP local experience
- polished desktop-grade tool
- not a generic Compose/Traefik control plane for heterogeneous teams

Portainer and Dockge:

- strong container/stack management
- more infrastructure-oriented
- less project-aware: demo users, app URLs, modes, framework recipes, local onboarding docs

Docker Desktop:

- broad container visibility
- not app/workspace-specific
- no concept of "this project has these URLs and safe commands"

Opportunity:

- stay closer to project semantics than Docker tools
- stay less invasive than DDEV/Lando
- be more visual and onboarding-friendly than shell scripts

## 6. Product Principles

1. Preserve existing project ownership.
   The tool should adapt to projects without taking over all of their Docker files.

2. Safety before automation.
   No `down -v`, no `migrate:fresh`, no destructive DB actions by default.

3. Manifest as contract.
   A small `dev.project.yaml` should make the project portable between machines.

4. CLI and UI share one core.
   Every UI action maps to a whitelisted core command.

5. Local-first, team-friendly.
   It should run locally, but the configuration should be easy to commit to each project.

6. Visible state beats hidden magic.
   The dashboard should show mode, Docker state, health, drift and reachable URLs.

7. Incremental adoption.
   A team should be able to add one project without changing the rest.

## 7. MVP Definition

The first exportable MVP should include:

- installable repository or package
- `devctl init`
- `devctl scan <path>`
- `devctl add <path>`
- `devctl prepare <id> --mode traefik|localhost`
- `devctl switch <id> --mode traefik|localhost`
- `devctl start|stop|restart|status|logs|verify <id>`
- dashboard at `stackdesk.test` and `127.0.0.1:7777`
- Traefik baseline with Docker provider
- `.test` domain support
- Laravel Sail recipe
- generic Docker Compose recipe
- project registry in a workspace state directory
- per-project `dev.project.yaml`
- non-destructive backups before writing files
- UI state: running, stopped, partial, misconfigured
- URL checks with expected/skipped status
- demo users displayed with password masking
- docs for adding a project

MVP non-goals:

- paid license system
- cloud sync
- desktop app wrapper
- Kubernetes support
- remote server management
- automatic DB migrations
- automatic DNS resolver installation on every OS

## 8. Current Product Assets

Already extracted into this repository:

- `_dev/devctl.mjs`
- `_dev/lib/devctl-core.mjs`
- `devctl`
- `dev-portal/server.mjs`
- `dev-portal/public/*`
- `_infra/traefik/compose.yaml`
- `_infra/traefik/dynamic/dev-portal.yaml`
- `Makefile`

Important current characteristics:

- the core is Node.js with pinned pnpm and supply-chain guardrails
- manifests currently use a JSON parser even though the extension is `.yaml`
- the portal is static HTML/CSS/JS with a Node HTTP server
- Docker commands are whitelisted in core functions
- state is local and file-based
- the portal reaches Docker through the bundled `docker-socket-proxy` sidecar
- Traefik supports local HTTP and optional local HTTPS with StackDesk-managed certificates

## 9. Architecture Target

Suggested modules:

```text
stackdesk/
  bin/
    devctl
  packages/
    core/
      src/
        commands/
        adapters/
        recipes/
        compose/
        registry/
        safety/
        checks/
    portal/
      server/
      public/
    traefik/
      compose.yaml
      dynamic/
  docs/
  examples/
```

Core responsibilities:

- read/write registry
- read/write manifests
- scan project folders
- detect project type
- generate mode overrides
- run Docker Compose commands
- summarize service state
- verify URLs
- enforce path and command safety
- redact secrets
- produce UI-ready DTOs

Portal responsibilities:

- render the dashboard
- call core APIs only
- show status, URLs, logs and actions
- handle locks and user feedback
- avoid raw shell access

Recipe responsibilities:

- describe how to detect and prepare one stack type
- generate compose labels
- suggest ports
- identify app service
- identify mail service
- identify Vite/HMR settings

## 10. Public Manifest Contract

Target format:

```yaml
schemaVersion: 1
id: my-app
name: My App
type: laravel-sail
composeProject: my-app
appService: laravel.test
webPort: 80
vitePort: 5173
activeMode: traefik
urls:
  traefik: http://my-app.test
  localhost: http://localhost:8080
  mailpit: http://my-app-mail.test
localhostPorts:
  app: 8080
  vite: 5173
  mailDashboard: 8025
  mailSmtp: 1025
demoUsers:
  - email: admin@example.test
    passwordRef: seeded-admin-password
    role: Admin
preserveEnv:
  - APP_KEY
  - DB_PASSWORD
modes:
  traefik:
    composeFile: compose.modes/compose.traefik.yaml
  localhost:
    composeFile: compose.modes/compose.localhost.yaml
```

Rules:

- `id` must be unique in the workspace.
- `path` should live in the central registry, not necessarily inside the committed manifest.
- `password` should be allowed for local private manifests, but public examples should prefer `passwordRef`.
- `preserveEnv` means never overwrite those keys when switching mode.
- `modes.*.composeFile` should be relative to the project path.

Prototype gap:

- add real YAML parsing before calling the format stable.

## 11. CLI Target

Commands:

```sh
devctl init
devctl doctor
devctl scan <path>
devctl add <path>
devctl prepare <id> --mode traefik
devctl switch <id> --mode localhost
devctl start <id>
devctl stop <id>
devctl restart <id>
devctl status [id]
devctl logs <id> [--service app] [--tail 200]
devctl verify [id]
devctl remove <id>
devctl registry
devctl recipes
devctl recipe inspect laravel-sail
```

Required behavior:

- every write operation creates a backup
- write operations support `--dry-run`
- commands return JSON with `--json`
- destructive operations require explicit flags
- all errors include recovery hints

## 12. Dashboard Target

First screen:

- top summary: projects, attention, services, Traefik
- project cards with state, mode, service count, primary URLs
- clear running/stopped/partial/misconfigured states
- disabled Start when already running
- disabled Stop when already stopped
- mode drift warnings
- quick Verify, Logs, Open buttons

Project detail:

- services table
- logs per service
- URLs with check results
- demo users with masked secrets
- mode controls
- manifest status
- backup history

Add project flow:

1. user enters/selects folder
2. scan shows detected type and confidence
3. warnings show before writing
4. user chooses recipe and mode
5. dry-run preview of files to write
6. prepare creates backup and manifest
7. start project
8. verify URLs

## 13. Safety Model

Hard rules:

- no free-form shell from UI
- all paths must stay inside configured workspace roots
- no `docker compose down -v` from default UI
- no `migrate:fresh`, `db:wipe`, `drop database` actions
- no editing files outside project path or state path
- no secrets in logs, events or registry summaries
- no unmasked demo passwords in API responses by default
- one lock per project action

Docker API risk:

- Docker control gives broad host power even when narrowed through a proxy
- the containerized portal now uses a local `docker-socket-proxy` sidecar rather than mounting the socket directly
- public docs must keep the local/private admin boundary clear

Security roadmap:

- split read-only portal from privileged helper
- require local sessions or token fallback for write requests
- signed action intents
- audit log for all write operations
- optional read-only dashboard mode

## 14. Packaging Plan

Phase 1 packaging:

- GitHub repository
- `make up`
- `devctl` executable
- Docker image built locally
- documented environment variables

Phase 2 packaging:

- published CLI package only after supply-chain review
- `devctl init` scaffolds workspace files
- published Docker image for portal
- Homebrew tap for macOS

Phase 3 packaging:

- signed desktop wrapper
- menu bar status
- installer for DNS helper
- upgrade command

## 15. OS And DNS Strategy

MVP:

- document `/etc/hosts` or dnsmasq choices
- use `.test`
- keep `localhost` fallback

Better product:

- `devctl doctor dns`
- detect macOS, Linux, WSL2
- offer guided dnsmasq setup
- never silently edit system DNS
- support custom domain suffix: `.test`, `.localtest.me`, `.localhost`

## 16. Recipe Roadmap

MVP recipes:

- Laravel Sail
- generic Docker Compose
- Node/Vite
- Node API
- Python API
- Go API

Next recipes:

- Laravel without Sail
- Symfony Docker
- Rails
- WordPress
- Python/FastAPI and Django deep-detection

Each recipe should implement:

- `detect(projectPath)`
- `scan(projectPath)`
- `prepare(project, options)`
- `generateTraefikMode(project)`
- `generateLocalhostMode(project)`
- `verify(project)`
- `docs(project)`

The current behavioral contract is documented in [Recipe Authoring Guide](../recipe-authoring.md). External recipe packs are still future work; new recipes currently live in core with fixtures and semantic Compose tests.

## 17. Roadmap

### Milestone 0: Repository Extraction

Goal: keep the current working prototype safe and versioned.

Tasks:

- create clean repository
- exclude backups and private project registry
- remove hardcoded local user paths
- add product plan
- add GitHub issue plan
- validate syntax

Exit criteria:

- repo has no secrets
- `node --check` passes
- branch `productization-plan` exists

### Milestone 1: Generic Workspace Core

Goal: make the prototype usable outside the original local folder.

Tasks:

- formalize `DEV_WORKSPACE_ROOT`
- move state to `.dev-workspace`
- add YAML parser
- support absolute project paths inside approved workspace roots
- add `devctl init`
- add `devctl doctor`
- add `--json` and `--dry-run`
- make Traefik project/container names configurable
- add test fixtures

Exit criteria:

- a clean folder can be initialized
- one sample Laravel Sail project can be added
- one generic Compose project can be added
- no path contains machine-specific assumptions

### Milestone 2: Recipes And Safe Preparation

Goal: make project onboarding predictable.

Tasks:

- extract Laravel Sail recipe
- extract generic Compose recipe
- implement confidence scoring
- generate mode files from templates
- detect ports and collisions
- support Vite/HMR rules
- support Mailpit/Mailhog detection
- preserve project-owned scripts
- add dry-run file diff preview

Exit criteria:

- Add Project flow can prepare a normal Sail app
- project-specific scripts are not modified unless explicitly selected
- all writes have backups

### Milestone 3: Product Dashboard

Goal: make the UI feel finished and trustworthy.

Tasks:

- navigation shell
- project detail pages
- logs drawer
- verify results panel
- backup history
- add project wizard
- settings page
- empty states
- error recovery messages
- responsive polish

Exit criteria:

- a developer can add, start, inspect and stop a project without using CLI
- state is accurate after refresh
- UI never exposes raw secrets

### Milestone 4: Installation And Distribution

Goal: make it easy to try.

Tasks:

- publish Docker image
- add package distribution only after supply-chain review
- add install script
- add upgrade path
- add sample workspace
- add quickstart docs
- add screenshots/GIFs

Exit criteria:

- a new user can install and run in under 10 minutes
- uninstall path is documented

### Milestone 5: Team Features

Goal: make it valuable enough to sell.

Tasks:

- shared recipe packs
- project documentation export
- onboarding checklist generation
- environment health reports
- DB backup/restore hooks
- seed command registry with safety prompts
- workspace templates
- GitHub repository import
- optional cloud sync for manifests and recipes

Exit criteria:

- a team lead can maintain one shared local-dev standard across many projects

## 18. Business Model

Open-source core:

- CLI
- local dashboard
- Traefik integration
- basic recipes
- local registry

Paid/Pro candidates:

- desktop app
- team recipe packs
- GitHub org/project import
- onboarding docs generator
- DB snapshot manager
- secrets-manager integrations
- health report exports
- advanced dashboards
- multi-workspace switcher
- priority support

Pricing experiments:

- free OSS core
- one-time desktop license for solo developers
- team subscription per seat
- agency license by workspace/project count

## 19. Risks

Technical risks:

- Docker socket security
- DNS setup friction
- port conflicts
- project-specific Compose complexity
- YAML/Compose merge edge cases
- framework recipes becoming too broad

Product risks:

- too close to DDEV/Lando
- not polished enough to justify paid use
- users may prefer shell scripts
- install friction can kill adoption

Mitigations:

- focus on existing project preservation
- make the UI unusually clear and useful
- keep CLI excellent
- document safety rules strongly
- start with Laravel/Compose instead of every stack

## 20. Immediate Next Actions

Recommended next branch after this plan:

```sh
git switch -c milestone-1-generic-workspace
```

First implementation tasks:

1. Add `package.json` and a basic test runner.
2. Replace JSON-only manifest parsing with YAML support.
3. Implement `devctl init`.
4. Add fixture projects for Sail and generic Compose.
5. Add unit tests for path safety and registry behavior.
6. Add dry-run previews for `prepare` and `switch`.
7. Make the Add Project UI consume recipe scan confidence.
