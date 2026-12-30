# Adding Projects

StackDesk is designed around existing projects. A project does not need to be rewritten to join the workspace. It needs to be detectable, registered and prepared.

Every project must be inside the managed workspace root (`DEV_WORKSPACE_ROOT`). The dashboard's folder picker cannot browse above that folder by design. If your projects already live outside the StackDesk checkout, install or start StackDesk with the parent folder:

```sh
./install.sh --workspace /path/to/workspace
stackdesk up
```

The installer stores that choice in local `.stackdesk.env`, which is ignored by git.

## Find Your Projects

```sh
stackdesk discover
```

This lists every Compose project of the workspace with its state and ports, and marks the registered ones. It writes nothing. The **Add** tab of the portal shows the same list; choose a project to scan it.

## Recommended Flow

For the usual one-shot path, preview first and then onboard:

```sh
stackdesk scan /path/to/project
stackdesk preview /path/to/project
stackdesk onboard /path/to/project --mode traefik --start
```

For a staged path, run the same work as separate steps:

```sh
stackdesk add /path/to/project --dry-run
stackdesk add /path/to/project
stackdesk prepare <id> --dry-run
stackdesk prepare <id>
stackdesk switch <id> --mode traefik --dry-run
stackdesk switch <id> --mode traefik --start
```

`stackdesk` uses the workspace chosen during installation. To work on another one, put `DEV_WORKSPACE_ROOT=/path/to/workspace` before the command. `./devctl`, run from the checkout, does not read the saved choice and always needs that variable.

`preview` combines the first onboarding path before anything is written: `add`, `prepare` and `switch --mode traefik --start`. It returns the planned writes, commands, sanitized diffs, before/after snapshots and rollback metadata that the dashboard shows before confirmation.

`onboard` applies that same path in one operation. StackDesk takes a backup, holds the workspace lock once, and rolls back already-applied file writes if a later file write fails.

## AI-Assisted Review

Before onboarding an unfamiliar project, run the assistant:

```sh
stackdesk ai analyze /path/to/project
```

The same action is available in the portal after scanning a folder with **Analyze with AI**.

By default this pass is intentionally local-only. It does not call an external LLM or send source files away from the machine. It combines StackDesk scan signals with safe script inspection to produce:

- stack and service summary
- detected risks
- setup/start script classification
- manifest suggestion
- questions to answer before preparing the project
- next recommended StackDesk commands

Treat it as a reviewer, not an executor. It never runs project scripts. Destructive-looking commands such as `migrate:fresh`, `db:drop`, `docker compose down -v`, Docker volume deletion or `rm -rf` are surfaced as high-risk findings so an admin can decide what belongs in documentation versus what StackDesk may automate.

For a stronger second opinion, enable OpenAI explicitly:

```sh
stackdesk ai analyze /path/to/project --provider openai
```

Set `OPENAI_API_KEY` in your shell or process environment first. OpenAI mode sends only a redacted context pack with scan signals, service/port metadata, script summaries and local findings. It does not send `.env` contents, source files or the API key. If a trusted local project already has `OPENAI_API_KEY` in its `.env`, StackDesk can use it only when requested:

```sh
stackdesk ai analyze /path/to/trusted-project --provider openai --allow-project-env-key
```

If OpenAI is unavailable, times out or returns invalid data, StackDesk falls back to the local rule-engine analysis and marks `remote.ok=false` in the JSON output.

Optional OpenAI tuning uses StackDesk-specific settings so application `.env` values do not silently control the tool: `STACKDESK_AI_MODEL`, `STACKDESK_AI_MAX_OUTPUT_TOKENS`, `--model` and `--max-output-tokens`.

## Migrating An Older StackDesk Workspace

Older private builds stored the central registry in `_dev/projects.yaml`. Current StackDesk uses `.dev-workspace/projects.yaml` so local state is separated from tool source code.

If `DEV_WORKSPACE_ROOT=/path/to/workspace stackdesk status` returns `[]` even though projects and containers exist, preview the metadata migration:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace stackdesk migrate-legacy
```

The command is dry-run by default. It reads `_dev/projects.yaml`, normalizes legacy `modes.*.compose` keys to `modes.*.composeFile`, plans the new `.dev-workspace/projects.yaml`, and rewrites project `dev.project.yaml` files into the portable YAML format. It does not run Docker, does not call `prepare`, does not change Compose mode files and does not remove the old `_dev/projects.yaml`.

Legacy demo users are migrated as local onboarding metadata. If your old manifests include demo passwords, they remain in local registry and manifest files after `--apply`; the dry-run redacts them so they are not exposed in terminal output. Before committing an application repository publicly, replace demo passwords with non-secret placeholders or remove them.

Apply only after reviewing the plan:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace stackdesk migrate-legacy --apply
```

After migration, restart the portal from the current StackDesk checkout so it reads `.dev-workspace/projects.yaml`:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace make up
curl -fsS http://127.0.0.1:7777/api/system
```

Confirm that the portal is managing the migrated workspace, not the StackDesk repo itself:

```sh
curl -fsS http://127.0.0.1:7777/api/system
curl -fsS http://127.0.0.1:7777/api/recipes
curl -fsS 'http://127.0.0.1:7777/api/projects/scan?path=/path/to/workspace/my-app'
```

A healthy upgraded portal reports `name: StackDesk`, includes package `stackdesk`, exposes current endpoints such as `/api/doctor`, `/api/recipes` and `/api/projects/scan`, and its registry root is the migrated workspace path.

If an older workspace-local portal is already using port `7777`, stop that old Compose project first. Use `docker ps --filter publish=7777` and `docker compose ls` to discover the old project name.

Useful options:

```sh
stackdesk migrate-legacy --legacy-registry _dev/projects.yaml
stackdesk migrate-legacy --project my-app
stackdesk migrate-legacy --apply --project my-app
```

If a new registry already contains the same project id for a different path, the same project path under another id, or a mode defines both `compose` and `composeFile` with different values, StackDesk blocks the migration before writing. Use `--force` only after checking the dry-run carefully.

## What Scan Needs

The first generic recipe expects:

- a Docker Compose file: `compose.yaml`, `compose.yml`, `docker-compose.yml` or `docker-compose.yaml`
- an application service that can be detected from Compose, with `app`, `api`, `web`, `server` and `backend` preferred before infrastructure services
- a `.env` file

If any of those are missing, scan marks the project as `needsReview` and `add` refuses to write unless `--force` is used.

When possible, scan also reads safe port metadata from `.env` and Compose. `APP_PORT`, `PORT`, `VITE_PORT`, `FORWARD_VITE_PORT`, `FORWARD_MAILPIT_PORT` and `FORWARD_MAILPIT_DASHBOARD_PORT` are used to preserve existing localhost workflows instead of falling back to generic defaults.

Scan also compares the candidate project's localhost ports with projects already registered in the workspace. Mode previews and the dashboard also inspect active Docker containers and flag ports published by unregistered stacks, such as another Compose project outside StackDesk. The portal's infrastructure panel lists those external Docker publishes so an admin can see what is already occupying localhost before registering or switching a project. Collisions are reported as warnings with structured `portConflicts`, `localhostPortConflicts` and `suggestedLocalhostPorts` data, but they do not block Traefik onboarding by default. This keeps Traefik onboarding smooth while making localhost-mode conflicts visible before a project is started.

If you plan to use localhost mode, resolve those warnings by changing the project's `.env` values, passing explicit ports such as `--app-port 8082` or `--vite-host-port 5174` during onboarding, or accepting one of the suggested free ports.

## Project Manifest

Registration creates `dev.project.yaml` in the project folder. The manifest is intentionally small and portable:

```yaml
schemaVersion: 1
id: my-app
name: My App
type: docker-compose
recipe: generic-compose
composeFile: compose.yaml
composeProject: my-app
appService: web
activeMode: traefik
modeStrategy: compose-file-chain
urls:
  traefik: http://my-app.localhost
  localhost: http://localhost:8080
modes:
  traefik:
    composeFile: compose.modes/compose.traefik.yaml
  localhost:
    composeFile: compose.modes/compose.localhost.yaml
demoUsers:
  - role: Admin demo
    email: admin@example.test
    passwordRef: 1password:team/my-app-admin
```

Do not include machine-specific absolute paths in the manifest. The central registry stores local paths.

## Modes

`traefik` mode adds labels, connects the app service to the external `web` Docker network, and resets inherited app `ports` so the project is reached through Traefik rather than direct host publishing.

Traefik HTTPS is opt-in per project. Use `--https` when previewing, onboarding or switching:

```sh
stackdesk preview /path/to/project --https
stackdesk onboard /path/to/project --mode traefik --https --start
stackdesk switch <id> --mode traefik --https --dry-run
stackdesk switch <id> --mode traefik --https --start
```

When HTTPS is enabled, StackDesk writes `https://<project>.localhost` URLs, `websecure` Traefik routers, `tls=true` labels and secure Vite/HMR env values such as client port `443`. Existing legacy mode files are adapted in place instead of being replaced wholesale, so comments and project-specific service labels are preserved where possible. Use `--http` to switch a Traefik project back to HTTP.

Traefik itself listens on `80` and `443`. `stackdesk tls init` or `make tls-init` generates a local StackDesk root CA, a Traefik server certificate under `_infra/traefik/certs/`, and a dynamic `tls-local.yaml`. For a clean local browser padlock, review `stackdesk tls trust --dry-run` and then run `stackdesk tls trust`; StackDesk installs the local root CA in the supported OS/user trust store. `stackdesk tls untrust` removes that trust entry without deleting local certificate files. This is optional: HTTPS routing still works without trust, but browsers show a warning. When the registry gains new hosts, `tls trust` can refresh the server certificate while preserving the already trusted root CA.

`localhost` mode keeps a direct local workflow available. For generic Compose projects it is conservative and may be a no-op because the base project may already publish ports.

Some migrated or hand-maintained projects may still publish direct host ports while their active mode is recorded as `traefik`. StackDesk does not rewrite those working stacks automatically. `status`, `doctor` and the portal surface this as a warning so you can decide whether the localhost fallback is intentional or whether the Compose override should be cleaned up.

## Mode Strategies

`legacy-override` copies the selected mode into `docker-compose.override.yml`. This is compatible with tools such as Laravel Sail that automatically load the override file.

`compose-file-chain` avoids mutating `docker-compose.override.yml`. Commands run as:

```sh
docker compose -p <composeProject> -f <composeFile> -f <modeComposeFile> <command>
```

New generic Compose projects use `compose-file-chain` by default. Existing projects without a strategy keep `legacy-override` for compatibility.

### Configuration Safety Check

Before `onboard`, `switch` or (for `compose-file-chain`) `prepare` writes anything, StackDesk compares `docker compose config` for your project as it runs today with the configuration it is about to use. It stops, without writing, when:

- the Compose project name would change, because Docker would then start with new, empty volumes
- another registered project already uses the same Compose project name
- a service would disappear, lose a network it shares with other services, or use a different volume or bind mount
- a private network would become an external one shared with other projects
- a port that is closed today, or published only on `127.0.0.1`, would open on every network interface. New ports of the app service and Mailpit are expected and allowed
- settings from an override file or `COMPOSE_FILE` would stop applying, because `compose-file-chain` loads only the main Compose file
- a `docker-compose.override.yml` that StackDesk did not write, or that you edited later, would be replaced
- Compose would not load the `docker-compose.override.yml` that StackDesk writes
- Docker Compose cannot read the current project, so nothing can be compared
- Docker Compose rejects the resulting configuration

`preview`, `switch --dry-run` and `prepare --dry-run` list the same problems in `configIssues`. After reviewing them you can continue from the CLI with `--allow-config-changes`; a configuration that Compose rejects is never written. The portal and MCP tools do not offer this option. `add` checks only the Compose project name, and `start` runs the files already on disk without comparing them.

Differences that belong only to one mode file, such as an extra service, do not block a switch. Values from `.env` that look like secrets are hidden in the messages.

StackDesk keeps the Compose project name that Docker already uses (`COMPOSE_PROJECT_NAME`, a top-level `name:` or the folder name). Containers started with a custom `docker compose -p <name>` are not detected: pass `--compose-project <name>` in that case.

If StackDesk 1.1.2 or earlier prepared the project and the check reports a lost network or an invalid file, delete the mode file named in the message (and, for Sail, the `docker-compose.override.yml` copied from it) and run the command again to regenerate it.

## Duplicate IDs

Project IDs are unique inside a workspace. Adding a different folder with an existing ID fails unless `--replace` is passed intentionally.

## Safety

`add`, `prepare`, `switch`, `remove`, `onboard` and `migrate-legacy` support `--dry-run`. Real writes are guarded by path checks, backups, atomic file replacement, rollback-on-write-failure and a workspace lock. Dry-runs include rollback metadata and redact secret-like values from diffs.

In the portal, Traefik/localhost mode buttons open the same switch plan first. Applying the plan is a separate write action protected by a local session role or the admin token fallback, and StackDesk rejects stale apply requests if files or registry state changed after the preview. The portal offers both "apply files only" and "apply and start" so Docker is only touched when you choose that path.

To clean the inventory without editing YAML by hand, use `stackdesk remove <project-id>` or the project detail view. This only unregisters the project from StackDesk. It does not stop containers, delete project files or remove Docker volumes.

Use `stackdesk backups <project-id>` or the project detail view to inspect backup history. StackDesk returns labels, timestamps, file names and byte counts only; it does not expose backup file contents.

Manual snapshots are available with `stackdesk backup <project-id>` and the portal `Backup` action. A StackDesk backup copies only local configuration files that StackDesk may touch: `.env`, Compose files, `docker-compose.override.yml`, Vite config and `dev.project.yaml`. It does not back up databases, Docker volumes, uploads or application data.

Restore is intentionally narrow: `stackdesk restore <project-id> <backup-id>` or the portal restore button copies those backed-up config files back into the project, and first creates a `pre-restore-*` snapshot. Restoring a StackDesk backup does not start containers, stop containers, run migrations or alter Docker volumes.

## Demo Users And Credentials

`demoUsers` are StackDesk metadata declared in `dev.project.yaml` or the workspace registry. StackDesk does not inspect the project database and cannot know which users are real production-like users unless you declare them here, so only add accounts that are safe for local onboarding.

Prefer references over raw secrets:

```yaml
demoUsers:
  - role: Admin demo
    email: admin@example.test
    passwordRef: 1password:team/my-app-admin
```

Raw `password` values remain local and are redacted from API/status output, status cards, events and normal project responses. The portal can reveal them only through the explicit "Reveal passwords" action, protected by a local `admin` session or the emergency admin token. `operator` and `viewer` users cannot reveal demo passwords. Do not commit real secrets to public repositories.

For portal access, read APIs require a local session or token by default. The first login can create a local `admin` user. Admins can then add simple local users from the environment panel: `admin` for configuration, user management and revealing declared demo credentials; `operator` for start/stop/restart and infra operations; and `viewer` for supervision. The token in `.dev-workspace/portal-write-token` or `DEV_PORTAL_WRITE_TOKEN` remains as an emergency/admin automation fallback. Single-user local installs can opt out of read login explicitly with `DEV_PORTAL_REQUIRE_READ_AUTH=0`; keep the default on for LAN, VPN, shared workstations and private admin hosts.
