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
- Formalized `--json` for process-backed commands.
- Made `modes.*.composeFile` the public contract while still accepting legacy `compose`.
- Added root boundary checks with realpath/symlink escape protection.
- Added project-relative safety for mode and env template paths.
- Added CLI smoke tests and fixture isolation around generic Compose.

## Current Harness

Run:

```sh
npm run verify
```

Current coverage:

- JavaScript syntax checks
- Traefik/portal Compose config validation
- empty workspace registry/status
- generic Compose scan
- init dry-run
- init idempotency
- YAML registry writing
- portable manifest writing
- root boundary rejection
- symlink escape rejection
- `composeFile` mode contract
- unsupported schema rejection
- doctor output shape

## Still Open

- Full manifest schema validation.
- Duplicate project id validation.
- Port type/range validation.
- `devctl doctor` recovery hints.
- Atomic writes and file locks.
- `OperationPlan` with diffs and rollback metadata.
- Docker adapter injection for deterministic unit tests.
- Generic Compose recipe extraction.
- Laravel Sail recipe extraction.
- Safer portal write mode and local token.
- Avoiding `docker-compose.override.yml` as the default mutation target.

## Manager Note

This branch intentionally avoids a large package refactor. It creates the contract layer first so future refactors have tests and public behavior to preserve.

