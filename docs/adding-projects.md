# Adding Projects

StackDesk is designed around existing projects. A project does not need to be rewritten to join the workspace. It needs to be detectable, registered and prepared.

## Recommended Flow

For the usual one-shot path, preview first and then onboard:

```sh
./devctl scan /path/to/project
./devctl preview /path/to/project
./devctl onboard /path/to/project --mode traefik --start
```

For a staged path, run the same work as separate steps:

```sh
./devctl add /path/to/project --dry-run
./devctl add /path/to/project
./devctl prepare <id> --dry-run
./devctl prepare <id>
./devctl switch <id> --mode traefik --dry-run
./devctl switch <id> --mode traefik --start
```

Use the same commands with `DEV_WORKSPACE_ROOT=/path/to/workspace` when the project lives outside this repository.

`preview` combines the first onboarding path before anything is written: `add`, `prepare` and `switch --mode traefik --start`. It returns the planned writes, commands, sanitized diffs, before/after snapshots and rollback metadata that the dashboard shows before confirmation.

`onboard` applies that same path in one operation. StackDesk takes a backup, holds the workspace lock once, and rolls back already-applied file writes if a later file write fails.

## Migrating An Older StackDesk Workspace

Older private builds stored the central registry in `_dev/projects.yaml`. Current StackDesk uses `.dev-workspace/projects.yaml` so local state is separated from tool source code.

If `DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl status` returns `[]` even though projects and containers exist, preview the metadata migration:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl migrate-legacy
```

The command is dry-run by default. It reads `_dev/projects.yaml`, normalizes legacy `modes.*.compose` keys to `modes.*.composeFile`, plans the new `.dev-workspace/projects.yaml`, and rewrites project `dev.project.yaml` files into the portable YAML format. It does not run Docker, does not call `prepare`, does not change Compose mode files and does not remove the old `_dev/projects.yaml`.

Legacy demo users are migrated as local onboarding metadata. If your old manifests include demo passwords, they remain in local registry and manifest files after `--apply`; the dry-run redacts them so they are not exposed in terminal output. Before committing an application repository publicly, replace demo passwords with non-secret placeholders or remove them.

Apply only after reviewing the plan:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl migrate-legacy --apply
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
./devctl migrate-legacy --legacy-registry _dev/projects.yaml
./devctl migrate-legacy --project my-app
./devctl migrate-legacy --apply --project my-app
```

If a new registry already contains the same project id for a different path, the same project path under another id, or a mode defines both `compose` and `composeFile` with different values, StackDesk blocks the migration before writing. Use `--force` only after checking the dry-run carefully.

## What Scan Needs

The first generic recipe expects:

- a Docker Compose file: `compose.yaml`, `compose.yml`, `docker-compose.yml` or `docker-compose.yaml`
- an application service that can be detected from Compose, with `app`, `api`, `web`, `server` and `backend` preferred before infrastructure services
- a `.env` file

If any of those are missing, scan marks the project as `needsReview` and `add` refuses to write unless `--force` is used.

When possible, scan also reads safe port metadata from `.env` and Compose. `APP_PORT`, `PORT`, `VITE_PORT`, `FORWARD_VITE_PORT`, `FORWARD_MAILPIT_PORT` and `FORWARD_MAILPIT_DASHBOARD_PORT` are used to preserve existing localhost workflows instead of falling back to generic defaults.

Scan also compares the candidate project's localhost ports with projects already registered in the workspace. A collision is reported as a warning with structured `portConflicts` and `suggestedLocalhostPorts` data, but it does not block `add`, `preview` or `onboard` by default. This keeps Traefik onboarding smooth while making localhost-mode conflicts visible before a project is started.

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
  traefik: http://my-app.test
  localhost: http://localhost:8080
modes:
  traefik:
    composeFile: compose.modes/compose.traefik.yaml
  localhost:
    composeFile: compose.modes/compose.localhost.yaml
```

Do not include machine-specific absolute paths in the manifest. The central registry stores local paths.

## Modes

`traefik` mode adds labels, connects the app service to the external `web` Docker network, and resets inherited app `ports` so the project is reached through Traefik rather than direct host publishing.

`localhost` mode keeps a direct local workflow available. For generic Compose projects it is conservative and may be a no-op because the base project may already publish ports.

Some migrated or hand-maintained projects may still publish direct host ports while their active mode is recorded as `traefik`. StackDesk does not rewrite those working stacks automatically. `status`, `doctor` and the portal surface this as a warning so you can decide whether the localhost fallback is intentional or whether the Compose override should be cleaned up.

## Mode Strategies

`legacy-override` copies the selected mode into `docker-compose.override.yml`. This is compatible with tools such as Laravel Sail that automatically load the override file.

`compose-file-chain` avoids mutating `docker-compose.override.yml`. Commands run as:

```sh
docker compose -p <composeProject> -f <composeFile> -f <modeComposeFile> <command>
```

New generic Compose projects use `compose-file-chain` by default. Existing projects without a strategy keep `legacy-override` for compatibility.

## Duplicate IDs

Project IDs are unique inside a workspace. Adding a different folder with an existing ID fails unless `--replace` is passed intentionally.

## Safety

`add`, `prepare`, `switch`, `onboard` and `migrate-legacy` support `--dry-run`. Real writes are guarded by path checks, backups, atomic file replacement, rollback-on-write-failure and a workspace lock. Dry-runs include rollback metadata and redact secret-like values from diffs.

In the portal, Traefik/localhost mode buttons open the same switch plan first. Applying the plan is a separate write action protected by the local write token, and StackDesk rejects stale apply requests if files or registry state changed after the preview.

Use `./devctl backups <project-id>` or the project detail view to inspect backup history. StackDesk returns labels, timestamps, file names and byte counts only; it does not expose backup file contents.
