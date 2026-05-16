# Technical Architecture

The current codebase proves the workflow and is usable as a local/admin tool, but the next OSS phase needs a cleaner internal architecture before broad feature work.

## Diagnosis

Today most product behavior lives in `_dev/lib/devctl-core.mjs`. It mixes:

- project scanning
- registry and manifest I/O
- Docker command execution
- Compose generation
- `.env` mutation
- Traefik status
- URL checks
- portal DTO shaping
- Laravel/Sail assumptions

That was fine for validating the idea. The public surface is now protected by tests, but internal modularity should improve before StackDesk grows many more project types.

## Target Package Layout

```text
packages/
  core/
    src/
      registry/
      manifest/
      planner/
      docker/
      compose/
      safety/
      checks/
  recipes/
    generic-compose/
    laravel-sail/
    node-vite/
    node-api/
  portal/
    server/
    public/
  traefik/
    compose.yaml
```

## Operation Plan

All write-capable commands should move to an `OperationPlan`.

Example:

```json
{
  "id": "switch-mode",
  "projectId": "example-app",
  "risk": "medium",
  "writes": [
    {
      "path": "compose.modes/compose.traefik.yaml",
      "action": "create",
      "diff": "..."
    }
  ],
  "backups": [
    ".env",
    "docker-compose.override.yml"
  ],
  "commands": [
    ["docker", "compose", "up", "-d"]
  ],
  "warnings": []
}
```

Benefits:

- CLI `--dry-run`
- dashboard preview before writing
- deterministic tests without Docker
- explicit risk classification
- auditable action history

Current foundation status:

- dry-run plans include `before`, `after`, sanitized `diff`, `rollback` and planned backup metadata
- `devctl preview <path>` combines `add`, `prepare` and `switch --start` before onboarding writes anything
- `devctl onboard <path>` applies the combined onboarding path with one workspace lock and rollback for file-write failures
- command execution goes through an injectable command runner so tests can simulate Docker and curl behavior

## Manifest And Registry Split

Portable project manifest:

- committed by the project when useful
- no absolute machine path
- describes app services, URLs, recipes, ports, demo users, modes

Local registry:

- lives in `.dev-workspace/projects.yaml`
- stores absolute paths, active mode, local preferences, reserved ports
- can be regenerated or edited without changing project repos

## Recipe Interface

Each recipe should implement:

```ts
detect(projectPath): DetectionResult
scan(projectPath): ScanResult
planPrepare(project, options): OperationPlan
planTraefik(project, options): ComposePatch
planLocalhost(project, options): ComposePatch
verify(project): CheckDefinition[]
```

Initial recipes:

- `generic-compose`
- `laravel-sail`
- `node-vite`
- `node-api`

## P0 Architecture Work

1. Add package/test foundation.
2. Add real YAML parsing and schema validation.
3. Add `schemaVersion` to manifests.
4. Keep `modes.*.composeFile` as the public contract and accept legacy `modes.*.compose`.
5. Add `OperationPlan` with diffs and rollback metadata.
6. Add atomic writes, file locks and rollback for multi-file write failures.
7. Add Docker/command adapter injection for tests.
8. Stop using `docker-compose.override.yml` as the default mutation target.
9. Add `devctl init`, `doctor`, `--json`, `--dry-run`.
10. Add recipe extraction.

## Known Risks

- Docker control remains powerful even through the current `docker-socket-proxy` sidecar; shared/admin-server installs should keep auth enabled and avoid public exposure.
- Current `.env` read/write code can lose formatting or edge cases.
- Current string-generated Compose files need stronger escaping/validation.
- Current status checks scale linearly with project count.
- Current UI write protection uses Origin checks plus local `admin`/`operator` sessions, with a local admin token fallback for automation and recovery.

## Preferred Safety Direction

Default OSS modes:

- CLI mode: runs Docker from the host, no portal socket required.
- Portal read-only mode: dashboard can inspect state but not mutate.
- Portal write mode: explicit local session or token fallback plus the bundled Docker socket proxy.
