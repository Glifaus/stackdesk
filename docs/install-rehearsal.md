# Clean Install Rehearsal

This rehearsal proves that StackDesk can be installed and checked from an isolated checkout instead of relying on the current working tree.

It is the maintainer-facing bridge between normal development checks and a true clean-machine release test.

## Default Rehearsal

Run:

```sh
make install-rehearsal
```

The default lane:

- requires a clean git working tree
- copies the current working tree to a temporary clean checkout
- excludes `.git`, `node_modules`, private `.env*`, `.dev-workspace`, `.stackdesk-rehearsal` and private registry/backups while preserving versioned example `.env` files
- clears inherited `DEV_WORKSPACE_*` and StackDesk portal environment variables
- records OS, Node, pnpm, Corepack, Docker, Docker Compose and make versions
- runs `pnpm install --frozen-lockfile`
- runs `./devctl --help`
- records `./devctl doctor` before and after `./devctl init`
- runs the local CLI install/uninstall smoke
- runs `make release-check`

Raw evidence is written to:

```sh
.stackdesk-rehearsal/<timestamp>/
```

That directory is ignored by git because logs can include local paths. For a release, copy only the reviewed summary into the release notes.

While developing the rehearsal script itself, allow a dirty working tree explicitly:

```sh
STACKDESK_REHEARSAL_ALLOW_DIRTY=1 make install-rehearsal
```

Release evidence should use the default clean-tree behavior.

## Full Runtime Lane

For a fuller release rehearsal that also starts the portal and sample projects through Docker, run:

```sh
STACKDESK_REHEARSAL_RUNTIME=1 make install-rehearsal
```

The runtime lane starts a temporary portal and then runs `make runtime-smoke` from the clean checkout. It uses `http://127.0.0.1:17777` by default for the temporary portal URL. It also gives the rehearsal portal a temporary Compose project, container name and image tag so it can run beside a normal `stackdesk` portal, then cleans up the temporary portal and image.

If the Docker network `web` already exists, the runtime lane reuses the local Traefik/network setup instead of forcing a new Traefik container onto port `80`. If `web` is missing, it runs `./devctl infra-up` from the clean checkout first and attempts to stop that rehearsal Traefik project afterwards.

Use this lane on a clean VM or before a release tag. It can start Docker services and still depends on local host constraints such as Docker Desktop availability, port `80`, the Docker socket and `.localhost` routing.

To use another portal port:

```sh
STACKDESK_REHEARSAL_RUNTIME=1 STACKDESK_REHEARSAL_PORT=18777 make install-rehearsal
```

## GitHub Actions Rehearsal

The `Rehearsal` workflow runs the runtime lane on GitHub Actions Ubuntu runners for changes that affect installation, Docker infrastructure, sample workspaces, portal runtime or the rehearsal scripts.

It runs:

```sh
STACKDESK_REHEARSAL_RUNTIME=1 STACKDESK_REHEARSAL_PORT=17777 make install-rehearsal
```

This gives StackDesk a repeatable Linux clean-runner signal without publishing packages or images. The workflow still is not a substitute for a manual fresh-machine walkthrough before a public release, because CI runners have known Docker and networking defaults.

## Corepack Lane

The default rehearsal records Corepack and pnpm versions but does not mutate host package-manager activation.

On a disposable VM, include the Corepack activation step:

```sh
STACKDESK_REHEARSAL_COREPACK=1 make install-rehearsal
```

That runs:

```sh
corepack prepare pnpm@11.0.8 --activate
```

## Evidence Files

Each run writes:

- `summary.json`: result, timing, source commit, command statuses and limitations
- `summary.md`: human-readable release-note source with a repo-relative evidence path
- `environment.json` and `environment.txt`: host versions
- `doctor-before-init.json`
- `doctor-after-init.json`
- one stdout/stderr log pair for every command

The summary is safe to quote after review. Keep raw command logs private unless they have been scrubbed.

## Latest Maintainer Evidence

Last run: 2026-05-16.

Command:

```sh
STACKDESK_REHEARSAL_RUNTIME=1 make install-rehearsal
```

Result: passed in about 32 seconds on macOS from a clean git working tree.

Environment:

- OS: Darwin 25.5.0 on arm64
- Node.js: v26.0.0
- pnpm: 11.0.8
- Corepack: 0.34.6
- Docker: 29.4.3
- Docker Compose: v5.1.3

Validated:

- clean isolated working-tree copy
- `pnpm install --frozen-lockfile`
- `./devctl --help`
- `./devctl doctor` before and after `./devctl init`
- local CLI install/uninstall smoke
- `make release-check`
- temporary portal on `http://127.0.0.1:17777`
- sample workspace runtime dogfood lane
- two sample projects verified through Traefik with no direct host-port publishing
- temporary rehearsal portal and image cleanup

Doctor result after init: 0 failed errors and 2 warnings. The warnings were expected on this machine: host port `80` could not be probed directly by the current user, and `7777` was already occupied by the normal local portal.

Known limits for this evidence:

- It used an isolated copy of the current working tree, not a fresh VM clone.
- The runtime lane reused an existing local `web` network/Traefik because port `80` was already in use.
- `STACKDESK_REHEARSAL_COREPACK=1` was not enabled, so the run recorded Corepack/pnpm versions but did not mutate host package-manager activation.

## Acceptance Notes

A passing default rehearsal means the install path, local CLI symlink flow, release gate and sample preview path work from an isolated checkout.

A passing runtime rehearsal adds proof that the portal and sample workspace can start and verify through Docker on that machine.

This is still not the same as cross-platform proof. Before a public beta, repeat the runtime lane on at least one fresh macOS machine and one Linux environment, or clearly document the known host limitations.
