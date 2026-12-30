# Admin Gap Review

This note captures the manager + agent review for gaps that make StackDesk feel complete for local administrators.

## Closed In This Pass

- `remove` / `unregister` lifecycle:
  - CLI supports `./devctl remove <id> [--dry-run]` and `./devctl unregister <id>`.
  - Portal detail exposes a safe unregister preview.
  - Applying unregister requires local write auth, a fresh preview digest and typing the project id.
  - The action only removes the project from the StackDesk registry. It does not stop containers, delete project files or remove Docker volumes.
  - Unregister works even when the original project folder no longer exists.
- Environment detail now shows the full visible list of external Docker published ports promised by the infrastructure panel.
- Localhost switch previews now describe external conflicts with project/container context and block the "apply and start" button while conflicts exist.
- Onboarding apply now requires a fresh preview digest, matching switch and unregister.
- Backups under `.dev-workspace/backups` are created as private directories and files where the OS supports POSIX modes.
- Manual backup and restore are available through CLI and portal, with a pre-restore safety snapshot.
- Read authentication is enabled by default for portal APIs; single-user local installs can opt out explicitly with `DEV_PORTAL_REQUIRE_READ_AUTH=0`.
- Portal actions are persisted to `.dev-workspace/portal-audit.jsonl` as sanitized JSONL events.
- The containerized portal now uses a narrow `docker-socket-proxy` sidecar instead of mounting the Docker socket directly.

## Next High-Value Gaps

- Persist HTTP verification evidence per project instead of keeping it only in browser memory.
- Add search, filters and a compact table/list mode for workspaces with many projects.
- Add a project metadata editor for URLs, localhost ports, demo users and display metadata.
- Mark folder-picker entries as already registered, hide internal folders by default and add search/breadcrumbs.
- Enrich audit events with actor, role, preview digest and action result where each route can provide them safely.

## Safety Backlog

- Add robust filesystem locks with stale-lock diagnosis/recovery.
- Preflight `switch --start` before stopping a running project, and return a recovery plan if start fails.
- Add a read-only Docker proxy mode preset for shared/admin-server deployments that only need monitoring.
