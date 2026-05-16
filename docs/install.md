# Install StackDesk

StackDesk is currently installed from a cloned repository. This keeps the first public release simple, auditable and easy to update while package manager and image distribution mature.

## Requirements

- Node.js `>=22.13`
- Corepack
- pnpm `11.0.8` through Corepack
- Docker with the Compose plugin, including Compose merge reset support. `./devctl doctor` verifies this capability locally.
- `make`
- `curl`
- Port `80` available if you want `.test` URLs through Traefik

On some Linux/rootless Docker setups, binding port `80` may require an extra host setting or a higher local port. The portal still works through `http://127.0.0.1:7777` while you sort out host networking.

## Guided Install

After cloning the repository, use the guided installer for the first run:

```sh
git clone https://github.com/Glifaus/stackdesk.git
cd stackdesk
./install.sh
```

The installer is intentionally conservative:

- checks Node, Corepack, pnpm, locked dependencies, Docker CLI, Docker Compose and the Docker daemon
- detects Docker Desktop, OrbStack, Colima and DDEV when present
- treats Docker Desktop, OrbStack and Colima as Docker providers
- treats DDEV as a compatible neighboring tool, not as a replacement for Docker
- asks before installing Node dependencies, adding local commands, initializing workspace state, opening Docker Desktop/OrbStack or starting StackDesk
- does not edit DNS, install system packages, stop containers or delete Docker volumes
- only uses OS trust-store commands when you explicitly pass `--trust-local-cert` and confirm the action

On macOS, if Docker CLI is installed but `docker info` fails because Docker Desktop or OrbStack is closed, the installer can open the app and wait until Docker responds. On a fresh Linux server without Docker Engine, it reports the missing dependency and leaves the package-manager install step to the admin.

After `make install-local` or the guided install action, the common daily command is:

```sh
stackdesk up
```

That starts Traefik and the portal from any terminal. Use `stackdesk down`, `stackdesk restart`, `stackdesk doctor`, `stackdesk token` and `stackdesk uninstall` for the matching admin tasks.

Useful modes:

```sh
./install.sh --dry-run
./install.sh --dry-run --json
./install.sh --workspace /Users/you/Code/Testing
./install.sh --trust-local-cert
./install.sh --no-start
```

## Manual Bootstrap

```sh
git clone git@github.com:Glifaus/stackdesk.git
cd stackdesk
corepack enable
corepack prepare pnpm@11.0.8 --activate
pnpm install --frozen-lockfile
./devctl init
./devctl tls init
./devctl doctor
make up
```

Open:

- Portal fallback: `http://127.0.0.1:7777`
- Portal through HTTPS: `https://stackdesk.test`
- Portal HTTP fallback: `http://stackdesk.test`
- Traefik dashboard: `http://traefik.test/dashboard/`
- Traefik dashboard through HTTPS: `https://traefik.test/dashboard/`

If `.test` names do not resolve on your machine yet, use the fallback URL and keep working. StackDesk can still scan, preview and manage projects through Docker.

## Local HTTPS Trust

Traefik can serve HTTPS locally as soon as `./devctl tls init` has generated StackDesk certificate files. Browsers still warn until the local root CA is trusted by the host OS or the browser, because `.test` domains cannot use normal public certificates. StackDesk keeps that local root CA stable by default; adding new project hosts refreshes only the Traefik server certificate unless you explicitly run with `--rotate-root`.

Review the action first:

```sh
./devctl tls trust --dry-run
```

Then install the local root CA when you want a clean padlock:

```sh
./devctl tls trust
```

Supported trust-store automation:

- macOS: current user's login keychain, no `sudo`, but Keychain may ask for approval.
- Windows: current user's Root certificate store.
- Linux: Debian/Ubuntu `update-ca-certificates` or Fedora/RHEL `update-ca-trust`, usually through `sudo`.

To undo the trust-store change without deleting StackDesk certificate files:

```sh
./devctl tls untrust
```

This trust step is optional. Without it, HTTPS still works for routing, HMR and API testing, but the browser displays a local certificate warning.

## Understand `doctor`

`./devctl doctor` is the first support artifact for a new machine. It prints JSON with:

- `summary`: total checks and failed errors/warnings.
- `environment`: repo, workspace, Node, Traefik and portal paths/URLs.
- `nextActions`: the failed checks with the most relevant fix hints.
- `checks`: the complete machine-readable check list.

Errors block a reliable install: Node is too old, runtime dependencies are missing, Docker/Compose is not usable, Compose merge reset is unsupported, or the StackDesk Compose files are invalid. Warnings are usually recoverable: Corepack/pnpm/make not matching the preferred setup, port `80` or `7777` already busy, `.test` DNS not configured yet, Docker network `web` not created yet, or a project mode file drifting from the registry.

Run it before and after `make up`. A fresh machine may warn that `web` is missing before Traefik is started. A running StackDesk may warn that ports `80` and `7777` are busy because StackDesk itself is already using them.

The portal has a Diagnostico panel that calls the same diagnostic core without host port, DNS or host-tool probes. That keeps the containerized portal honest about what it can observe. For port `80`, port `7777`, `.test` DNS and host tools such as pnpm, keep using `./devctl doctor` on the host.

If an older StackDesk workspace appears empty after upgrading, check whether it still has `_dev/projects.yaml` instead of `.dev-workspace/projects.yaml`:

```sh
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl migrate-legacy
DEV_WORKSPACE_ROOT=/path/to/workspace ./devctl migrate-legacy --apply
```

The migration is preview-first and metadata-only. It does not start containers or rewrite Compose mode files.

## Try The Sample Workspace

Before connecting real projects, run the built-in demo workspace:

```sh
make demo-init
make demo-scan
make demo-preview
```

For the full Traefik walkthrough, see [Sample Workspace](sample-workspace.md).

## Optional Local CLI

To add a stable command in `~/.local/bin`:

```sh
make install-local
stackdesk up
stackdesk doctor
stackdesk-devctl doctor
```

The installer creates:

- `stackdesk`, the friendly command for starting, stopping, checking and uninstalling StackDesk.
- `stackdesk-devctl`, a direct alias to this repository's `devctl`.

It refuses to overwrite an existing command unless that command is already the same StackDesk symlink.

Customize the target location. Pick a user-writable directory; do not run the installer with `sudo`.

```sh
STACKDESK_BIN_DIR="$HOME/bin" make install-local
```

The guided installer is separate from `make install-local`: `./install.sh` prepares and can start the app, while `make install-local` only creates stable local command symlinks.

## Manage Another Workspace

StackDesk defaults to managing projects under the current repository. To manage a separate workspace:

```sh
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing ./devctl init
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing ./devctl doctor
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing make up
```

Run those commands from the StackDesk checkout, not from an older workspace-local copy of `_dev` or `dev-portal`. `make up` mounts the current StackDesk source as the tool runtime and mounts `DEV_WORKSPACE_ROOT` as the workspace being managed.

If the workspace came from an older build and still has its own portal on port `7777`, stop that old portal before starting the current one:

```sh
docker ps --filter publish=7777
docker compose ls
docker compose -p old-dev-portal-project -f /Users/you/Code/Testing/dev-portal/compose.yaml down
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing make up
```

Use the Compose project name from that older workspace. The migrated StackDesk portal should identify itself as `StackDesk` in `/api/system`, not as a workspace-specific portal.

When using Docker Compose directly instead of `make`, set both `DEV_WORKSPACE_ROOT` and `DEV_WORKSPACE_STATE_DIR`. The supported entrypoint is `make up` because it exports those values together.

The same environment variable works with the installed command:

```sh
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing stackdesk scan /Users/you/Code/Testing/my-app
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing stackdesk up
```

For the containerized portal, StackDesk mounts its own source code separately from the workspace it manages. The workspace is mounted at the same absolute path inside the container so Docker Compose sees host-compatible project paths. Docker access goes through the bundled `docker-socket-proxy` sidecar instead of mounting the Docker socket directly into the portal container.

## Add A Project

Start with a preview:

```sh
./devctl scan /path/to/project
./devctl preview /path/to/project
./devctl onboard /path/to/project --mode traefik --start
```

The preview shows planned writes, commands, diffs and rollback metadata. StackDesk only writes files when you run `onboard`, `add`, `prepare` or `switch` without `--dry-run`.

After write operations, inspect file backups without exposing file contents:

```sh
./devctl backups <project-id>
```

## Update

```sh
git pull
corepack enable
corepack prepare pnpm@11.0.8 --activate
pnpm install --frozen-lockfile
make release-check
make restart
```

If you manage a workspace outside the StackDesk checkout, run the release check from the StackDesk repo and restart the portal with the workspace root:

```sh
make release-check
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing make restart
```

If `DEV_WORKSPACE_ROOT` is exported in your shell, unset it for `make release-check` so the release gate checks StackDesk's own sample fixtures, then set it again for `make restart`.

## Rehearse A Clean Install

Maintainers can prove the install path from an isolated checkout:

```sh
make install-rehearsal
```

This creates a temporary clean copy, runs `pnpm install --frozen-lockfile`, initializes StackDesk state, records `doctor`, exercises local CLI install/uninstall and runs `make release-check`. Evidence is stored in `.stackdesk-rehearsal/<timestamp>/` and is intentionally ignored by git.

For the Docker runtime lane:

```sh
STACKDESK_REHEARSAL_RUNTIME=1 make install-rehearsal
```

See [Clean Install Rehearsal](install-rehearsal.md).

For release tags:

```sh
git fetch --tags
git checkout v0.2.0
corepack enable
corepack prepare pnpm@11.0.8 --activate
pnpm install --frozen-lockfile
make release-check
```

## Troubleshooting

- `stackdesk` is not found: add `~/.local/bin` to your `PATH`, or run `./stackdesk` from the repo.
- `./devctl doctor` reports missing runtime dependencies: run `pnpm install --frozen-lockfile`.
- `./devctl doctor` reports pnpm mismatch: run `corepack prepare pnpm@11.0.8 --activate`.
- `pnpm install` rejects a new dependency: StackDesk delays newly published packages and blocks unapproved install scripts by design.
- Docker is not responding: run `./install.sh --dry-run` to see whether Docker Desktop, OrbStack, Colima or DDEV is detected. On macOS, rerun `./install.sh` and confirm the prompt to open Docker Desktop/OrbStack, or open it manually and run `docker compose version`.
- Port `80` is busy: stop the other local reverse proxy, or use `http://127.0.0.1:7777`.
- Port `7777` is busy: stop the existing portal, or set a different `DEV_PORTAL_PORT` before `make up`. The portal fallback URL follows `DEV_PORTAL_PORT` unless you also set `PUBLIC_FALLBACK_URL`.
- A portal action asks for access: create/login with the local admin user, or read the emergency token path with `make portal-token`. For an external workspace, use the same root: `DEV_WORKSPACE_ROOT=/Users/you/Code/Testing make portal-token`.
- A project scan says `needsReview`: inspect the preview and add a `dev.project.yaml` manifest if auto-detection cannot decide safely.
