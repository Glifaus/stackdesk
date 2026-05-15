# Install StackDesk

StackDesk is currently installed from a cloned repository. This keeps the private release simple, auditable and easy to update while the public package story is still being designed.

## Requirements

- Node.js `>=22.13`
- Corepack
- pnpm `11.0.8` through Corepack
- Docker with the Compose plugin, including Compose merge reset support. `./devctl doctor` verifies this capability locally.
- `make`
- `curl`
- Port `80` available if you want `.test` URLs through Traefik

On some Linux/rootless Docker setups, binding port `80` may require an extra host setting or a higher local port. The portal still works through `http://127.0.0.1:7777` while you sort out host networking.

## Clone And Bootstrap

```sh
git clone git@github.com:Glifaus/stackdesk.git
cd stackdesk
corepack enable
corepack prepare pnpm@11.0.8 --activate
pnpm install --frozen-lockfile
./devctl init
./devctl doctor
make up
```

Open:

- Portal fallback: `http://127.0.0.1:7777`
- Portal through Traefik: `http://stackdesk.test`
- Traefik dashboard: `http://traefik.test/dashboard/`

If `.test` names do not resolve on your machine yet, use the fallback URL and keep working. StackDesk can still scan, preview and manage projects through Docker.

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
stackdesk-devctl doctor
```

The installer creates a symlink named `stackdesk-devctl` that points to this repository's `devctl`. It refuses to overwrite an existing command unless that command is already the same StackDesk symlink.

Customize the target location or command name. Pick a user-writable directory; do not run the installer with `sudo`.

```sh
STACKDESK_BIN_DIR="$HOME/bin" make install-local
STACKDESK_COMMAND_NAME=stackdesk make install-local
```

## Manage Another Workspace

StackDesk defaults to managing projects under the current repository. To manage a separate workspace:

```sh
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing ./devctl init
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing ./devctl doctor
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing make up
```

The same environment variable works with the installed command:

```sh
DEV_WORKSPACE_ROOT=/Users/you/Code/Testing stackdesk-devctl scan /Users/you/Code/Testing/my-app
```

For the containerized portal, StackDesk mounts its own source code separately from the workspace it manages. The workspace is mounted at the same absolute path inside the container so Docker Compose can talk to the host Docker socket with host-compatible project paths.

## Add A Project

Start with a preview:

```sh
./devctl scan /path/to/project
./devctl preview /path/to/project
./devctl onboard /path/to/project --mode traefik --start
```

The preview shows planned writes, commands, diffs and rollback metadata. StackDesk only writes files when you run `onboard`, `add`, `prepare` or `switch` without `--dry-run`.

## Update

```sh
git pull
corepack enable
corepack prepare pnpm@11.0.8 --activate
pnpm install --frozen-lockfile
make release-check
make restart
```

For private release tags:

```sh
git fetch --tags
git checkout v0.1.2-private
corepack enable
corepack prepare pnpm@11.0.8 --activate
pnpm install --frozen-lockfile
make release-check
```

## Troubleshooting

- `stackdesk-devctl` is not found: add `~/.local/bin` to your `PATH`, or run `./devctl` from the repo.
- `pnpm install` rejects a new dependency: StackDesk delays newly published packages and blocks unapproved install scripts by design.
- Docker is not responding: open Docker Desktop and run `docker compose version`.
- Port `80` is busy: stop the other local reverse proxy, or use `http://127.0.0.1:7777`.
- A portal action asks for a token: read the token path with `make portal-token`.
- A project scan says `needsReview`: inspect the preview and add a `dev.project.yaml` manifest if auto-detection cannot decide safely.
