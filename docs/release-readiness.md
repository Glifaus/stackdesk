# Release Readiness

This document tracks the public release gate for StackDesk.

Last reviewed: 2026-05-20.

## Current Verdict

StackDesk `v1.1.1` is public-ready for its intended scope: local machines and private admin hosts that manage multiple Docker Compose development stacks.

It is useful, tested and dogfooded. The release is not positioned as a public-internet service or a replacement for Docker Desktop, Portainer or production deployment tooling. The remaining adoption work is about broader platform proof, published image proof, accessibility depth and community workflow polish.

## Validated Foundation

- Repository is standalone and private-project code has been extracted.
- Package manager is pinned to `pnpm@11.0.8`.
- Supply-chain policy is documented and enforced.
- CLI supports init, doctor, scan, preview, onboard, add, prepare, switch, remove/unregister, start, stop, restart, status, logs, verify, backups, restore and recipes.
- A friendly `stackdesk` terminal command starts, stops, checks, routes through devctl and runs the guided uninstaller from any shell after local install.
- Portal supports overview, add-project flow, folder selection, project cards, project detail, logs, verify, backup/restore history, safe unregister preview, mode-switch preview, workspace health, auth and local HTTPS.
- Portal supports English and Spanish with an in-app language switch and committed screenshots for both languages.
- Portal includes an environment view for workspace root, portal URLs, Traefik status, recipes, local users and write-token metadata without exposing token values, password hashes or off-workspace token-file paths.
- Portal read APIs require a local session role or the admin token fallback by default; first-admin bootstrap also requires the local admin token by default. Single-user local installs can opt out explicitly with `DEV_PORTAL_REQUIRE_READ_AUTH=0` and `DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED=0`.
- Portal locked state does not fetch or render project inventory, URLs, ports, service counts or attention data before authentication.
- Portal write APIs require a local session role or the admin token fallback.
- Portal responses include restrictive browser security headers, session cookies are hardened, and failed login/token attempts are rate-limited.
- Demo credentials and secret-like event fields are redacted from API output. Revealing demo passwords is an explicit admin-only action.
- Portal events are persisted to `.dev-workspace/portal-audit.jsonl` as sanitized JSONL.
- The containerized portal talks to Docker through the bundled `docker-socket-proxy` sidecar instead of mounting `/var/run/docker.sock` directly.
- Committed visual evidence covers empty workspace, dashboard, onboarding preview, project detail, logs, environment view, attention/infrastructure, session/account, action center, tablet and 300px mobile dashboard states.
- Recipes cover generic Compose, Laravel Sail, Node/Vite, Node API, Python API and Go API.
- Recipe authoring is documented for core recipes, including detection rules, mode semantics, safety invariants, fixture expectations and future external pack shape.
- Fixture tests cover registry safety, dry-runs, rollback-on-write-failure, path boundaries, recipe generation and Compose mode semantics.
- Local dogfooding works against a three-project workspace running through Traefik.
- Traefik-mode direct host-port exposure is reported as a warning instead of silently hiding legacy publishes.
- Clean install rehearsal is automated with `make install-rehearsal`.
- Docker image smoke is defined with a self-contained root `Dockerfile`, `.dockerignore`, `make image-smoke` and a non-publishing GitHub Actions image workflow.
- Runtime clean-install rehearsal is defined as a GitHub Actions workflow on Ubuntu for install/runtime-sensitive changes.
- Manual GHCR image publishing is defined as a `workflow_dispatch` lane that defaults to dry-run, requires explicit `publish=true` to push, and runs image smoke before publishing.

## Phase Status

| Phase | Status | Notes |
| --- | --- | --- |
| Foundation | Public-ready | Workspace state, YAML registry, `doctor`, dry-run, fixtures and safety tests are in place. |
| Recipe engine | Public-ready core | Generic Compose, Laravel Sail, Node, Python and Go recipes work. External recipe packs remain future work. |
| Product dashboard | Public-ready local admin | Core actions, auth, logs, backups, restore, previews, environment visibility and responsive UI work. |
| Packaging | Source install ready | Guided install, local CLI, rehearsal and image smoke exist. Published GHCR image remains a maintainer action. |
| Community | Early | Strategy docs exist. Issue triage, templates and external recipe examples can grow after first public feedback. |

## Public Release Checklist

Complete these before tagging or announcing a public release:

- Run `pnpm run verify`.
- Run `make image-smoke`.
- Run `make install-rehearsal`.
- Run `./uninstall.sh --dry-run --json` and confirm destructive cleanup remains opt-in.
- Run `STACKDESK_REHEARSAL_RUNTIME=1 make install-rehearsal` when Docker is available.
- Record OS, Docker version, Node version, pnpm version, commit hash and known limitations in the release notes.
- Confirm committed screenshots still match the current UI:
  - dashboard
  - onboarding preview
  - project detail
  - logs view
  - environment view
  - attention/infrastructure
  - action center
  - session/account dialog
  - mobile dashboard
- Perform a lightweight accessibility pass:
  - keyboard path for scan, project actions and dialogs
  - focus states in dialogs
  - visible labels for icon/compact controls
  - color contrast for warning/ok badges
- Review `SECURITY.md` and confirm no secret, `.env`, local token, backup or private project path is committed.
- Convert any release-blocking gap into a GitHub issue instead of leaving it only in docs.

## Non-Blocking Adoption Gaps

These are not blockers for `v1.1.1`, but they matter before wider adoption:

- First GHCR image publish and pull/run proof are still pending.
- Manual fresh-machine walkthrough should be repeated on at least one clean macOS host and one Linux host.
- Accessibility has had a lightweight pass; full screen-reader QA is still pending.
- Cross-platform evidence is still macOS-heavy.
- External recipe packs are not implemented yet.
- Branch protection should be reviewed when repository visibility changes.
- Larger workspace usability should be validated with real 20+ project inventories, not only fixture data.
- Portal metadata editing should keep receiving focused safety tests as more fields become editable.

## Next Execution Order

1. Run the release verification lanes on the release commit.
2. Push the release branch.
3. Open a pull request or merge after CI is green.
4. Tag `v1.1.1` with `docs/releases/v1.1.1.md`.
5. Optionally publish the GHCR image after image smoke and release checklist review.
6. Change repository visibility only after the owner explicitly approves it.

## Latest Install Rehearsal Evidence

On 2026-05-20, `STACKDESK_REHEARSAL_ALLOW_DIRTY=1 STACKDESK_REHEARSAL_RUNTIME=1 STACKDESK_REHEARSAL_PORT=17778 make install-rehearsal` passed in 51.7 seconds from an isolated copy of the v1.1.1 release candidate on macOS Darwin arm64 with Node.js v24.13.1, pnpm 11.0.8, Docker 29.4.3 and Docker Compose v5.1.3.

The run validated install from an isolated checkout, `./devctl init`, `doctor`, local CLI smoke, `make release-check`, a temporary authenticated portal, authenticated runtime smoke and sample workspace dogfooding.

Known limits: this was not a blank VM clone. The GitHub Actions `Rehearsal` workflow provides a repeatable Ubuntu clean-runner signal, but a manual fresh-machine walkthrough remains valuable before a broad announcement.

## Latest Image Evidence

On 2026-05-20, `make image-smoke` passed locally on macOS with Docker 29.4.3 and Docker Compose v5.1.3 after the smoke was updated to authenticate protected read APIs with a temporary local token. The earlier Ubuntu image smoke lane remains defined in GitHub Actions.

The run built a temporary `stackdesk:smoke-*` image from the root `Dockerfile`, started it without mounting the StackDesk source checkout, verified `/api/system`, `/api/overview`, `/api/doctor` and `/favicon.svg`, confirmed portal package metadata, onboarded and started a tiny Compose project through host-compatible workspace paths, then removed the temporary project, container and image.

Manual publish dry-run evidence: on 2026-05-16, workflow run `25968375127` completed successfully on `main`. It planned the image tag, ran `docker-image-smoke`, skipped the guarded publish step because `publish=false`, and printed the dry-run summary.

Known limits: the image is not published yet and GHCR push/pull proof is not exercised.

## Current Dogfood Workspace Note

The live dogfood workspace is healthy:

- `testcraft`: running in Traefik mode with a known legacy warning for direct host ports.
- `contract-api`: running in Traefik mode.
- `mergelane`: running in Traefik mode.

The `testcraft` warning is useful evidence that StackDesk detects legacy compatibility publishes. It is not a core product blocker, because generated recipe fixtures verify that Traefik mode resets direct app host ports by default.
