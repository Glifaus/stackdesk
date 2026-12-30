# Milestone 1: Core Foundation

This milestone turns the extracted prototype into a safer OSS foundation.

## Completed In This Branch

- Added real YAML parsing and writing through the `yaml` package.
- Added `schemaVersion: 1` for registry and project manifests.
- Kept legacy manifests without `schemaVersion` readable as v1.
- Added unsupported schema rejection.
- Added portable manifest writes that do not include absolute `path`.
- Added `devctl init`.
- Added `devctl doctor`.
- Added lightweight `--dry-run` plans for `init`, `add`, `prepare`, `switch` and `infra-up`.
- Added after snapshots, sanitized diffs and rollback metadata to operation plans.
- Added `devctl preview` for combined `add + prepare + switch` onboarding previews.
- Added `devctl onboard` and portal onboarding as one write operation instead of three separate POST calls.
- Added multi-file rollback for file write failures in `init`, `add`, `prepare`, `switch` and `onboard`.
- Added injectable command runner coverage for deterministic Docker command tests.
- Formalized `--json` for process-backed commands.
- Made `modes.*.composeFile` the public contract while still accepting legacy `compose`.
- Added root boundary checks with realpath/symlink escape protection.
- Added project-relative safety for mode and env template paths.
- Added duplicate project id validation.
- Added project id, compose project, app service, mode strategy and port validation.
- Added atomic file replacement for registry, manifest, env and generated mode writes.
- Added a workspace write lock for mutating commands.
- Added recovery hints to `devctl doctor`.
- Added internal recipe metadata and `devctl recipes`.
- Added conservative `generic-compose` mode generation that avoids Laravel/Sail/Mailpit assumptions.
- Added `node-vite` and `node-api` fixtures and recipe coverage.
- Added `modeStrategy` with backward-compatible `legacy-override` and new `compose-file-chain`.
- Added persistent misconfigured fixture coverage.
- Added CLI smoke tests and fixture isolation around generic Compose.

## Current Harness

Run:

```sh
pnpm run verify
```

Current coverage:

- JavaScript syntax checks
- Traefik/portal Compose config validation
- empty workspace registry/status
- generic Compose scan
- Node/Vite scan and prepare
- Node API scan and prepare
- onboarding preview
- onboarding endpoint execution
- operation plan diffs and rollback metadata
- rollback after injected write failures
- injectable command runner service discovery
- init dry-run
- init idempotency
- YAML registry writing
- portable manifest writing
- root boundary rejection
- symlink escape rejection
- `composeFile` mode contract
- unsupported schema rejection
- duplicate id rejection
- invalid port rejection
- duplicate add rejection
- recipe listing
- conservative generic Compose mode generation
- `compose-file-chain` dry-run behavior
- unsafe mode path rejection before writes
- misconfigured fixture write refusal
- doctor output shape

## Still Open

- Laravel Sail recipe extraction.
- Safer portal write mode with local users and token fallback.
- External recipe pack loading.

## Manager Note

This branch intentionally avoids a large package refactor. It creates the contract layer first so future refactors have tests and public behavior to preserve.
