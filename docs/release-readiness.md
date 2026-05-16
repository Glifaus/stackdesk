# Release Readiness

This document tracks what remains before StackDesk can move from private foundation to a credible open-source beta.

Last reviewed: 2026-05-16.

## Current Verdict

StackDesk is a strong private alpha and close to an OSS beta candidate.

It is not yet a stable public release. The core is useful, tested and dogfooded, and the clean-install rehearsal now has repeatable local evidence. The remaining public adoption path still needs first image publish evidence, broader accessibility QA and fresh-machine proof.

## Validated Foundation

- Repository is standalone and private-project code has been extracted.
- `main` is clean and CI is green.
- `pnpm run verify` passes locally and in GitHub Actions.
- Package manager is pinned to `pnpm@11.0.8`.
- Supply-chain policy is documented and enforced.
- CLI supports init, doctor, scan, preview, onboard, add, prepare, switch, start, stop, restart, status, logs, verify, backups and recipes.
- Portal supports overview, add-project flow, project cards, project detail, logs, verify, backup history, mode-switch preview and workspace health.
- Portal includes an environment view for workspace root, portal URLs, Traefik status, recipes and write-token metadata without exposing the token value or off-workspace token-file paths.
- Committed visual evidence now covers empty workspace, dashboard, onboarding preview, project detail, logs, environment view and mobile dashboard.
- Recipes cover generic Compose, Laravel Sail, Node/Vite, Node API, Python API and Go API.
- Recipe authoring is documented for core recipes, including detection rules, mode semantics, safety invariants, fixture expectations and future external pack shape.
- Fixture tests cover registry safety, dry-runs, rollback-on-write-failure, path boundaries, recipe generation and Compose mode semantics.
- Portal write APIs require a local token.
- Demo credentials and secret-like event fields are redacted from API output.
- Local dogfooding works against a private three-project workspace running through Traefik.
- Traefik-mode direct host-port exposure is reported as a warning instead of silently hiding legacy publishes.
- Clean install rehearsal is now automated with `make install-rehearsal`; the runtime lane passed locally on 2026-05-16 with a temporary portal, sample workspace and two Traefik-verified demo projects.
- Docker image smoke is defined with a self-contained root `Dockerfile`, `.dockerignore`, `make image-smoke` and a non-publishing GitHub Actions image workflow.
- Runtime clean-install rehearsal is defined as a GitHub Actions workflow on Ubuntu for install/runtime-sensitive changes.
- Manual GHCR image publishing is defined as a `workflow_dispatch` lane that defaults to dry-run, requires explicit `publish=true` to push, and has a passing dry-run on `main`.

## Phase Status

| Phase | Status | Notes |
| --- | --- | --- |
| Phase 1: Foundation | Validated | Workspace state, YAML registry, `doctor`, dry-run, fixtures and safety tests are in place. |
| Phase 2: Recipe Engine | Validated for core | Core recipes, semantic Compose tests and recipe authoring guidance exist. External recipe packs remain future work. |
| Phase 3: Product Dashboard | Functional, not final | Add project, details, logs, verify, backups and environment visibility work. Remaining gaps are broader screenshot coverage and deeper accessibility QA. |
| Phase 4: Packaging | Partially done | CI, docs, sample workspace, templates, local install helper, clean-install rehearsal, runtime rehearsal workflow, image-smoke evidence and a dry-run verified GHCR publish lane exist. Missing first GHCR push/pull evidence and manual fresh-machine install proof. |
| Phase 5: Community | Planned | Strategy docs exist, but recipe registry/community examples are not ready. |

## Beta Acceptance Checklist

These should be complete before calling the project an OSS beta:

- Run `make release-check` on a clean local checkout.
- Run `make runtime-smoke` with a StackDesk-managed sample workspace.
- Add release evidence for OS, Docker version, Node version, commit hash and known limitations.
- Keep committed screenshots current when UI changes:
  - project detail
  - logs view
  - environment view
  - mobile dashboard
- Perform a lightweight accessibility pass:
  - keyboard path for scan, project actions and dialogs
  - focus states in dialogs
  - visible labels for icon/compact controls
  - color contrast for warning/ok badges
- Keep environment view evidence current for:
  - workspace root
  - portal URL
  - Traefik URL
  - write-token status without token value
- Decide public Docker image strategy:
  - image name: `ghcr.io/glifaus/stackdesk`
  - registry: GHCR
  - tag policy: immutable `sha-<short-sha>` and release tags; no `latest` before stable
  - build provenance expectations: image smoke before publish, future tag/manual publish workflow only
- Rehearse install from a fresh clone or isolated checkout in a temporary directory.
- Rehearse uninstall and confirm it leaves project data intact.
- Add a first public release note draft.
- Convert the top remaining roadmap gaps into GitHub issues.
- Resolve or explicitly document branch protection limitations while the repository remains private.

## Stable Release Blockers

Do not call StackDesk stable until these are resolved:

- Public install path is proven locally through an isolated checkout in under one minute and has a Linux CI rehearsal workflow, but still needs a manual fresh-machine walkthrough.
- Portal still relies on Docker socket access for the containerized mode.
- GHCR publish workflow exists, but the first actual image publish and pull/run proof are still pending.
- Accessibility has had only a lightweight pass; full keyboard and screen-reader QA is still pending.
- Cross-platform evidence is still macOS-heavy.
- External recipe packs are not implemented yet.
- Branch protection is still tracked separately in issue `#1`.

## Next Execution Order

1. Prepare the first OSS beta release notes.
2. Convert the remaining beta gaps into GitHub issues.
3. Run a manual fresh-machine walkthrough before changing repository visibility.
4. Publish and pull-test the first private GHCR image when the release checklist is green.

## Latest Install Rehearsal Evidence

On 2026-05-16, `STACKDESK_REHEARSAL_RUNTIME=1 make install-rehearsal` passed in about 32 seconds from a clean git working tree on macOS Darwin arm64 with Node.js v26.0.0, pnpm 11.0.8, Docker 29.4.3 and Docker Compose v5.1.3.

The run validated install from an isolated working-tree copy, `./devctl init`, `doctor`, local CLI install/uninstall, `make release-check`, a temporary portal on `http://127.0.0.1:17777`, sample workspace dogfooding and cleanup of the rehearsal portal/image.

Known limits: this was not a blank VM clone, the runtime lane reused an existing local `web` network/Traefik because port `80` was already occupied, and Corepack activation was recorded but not mutated. The GitHub Actions `Rehearsal` workflow now provides a repeatable Ubuntu clean-runner rehearsal for install/runtime-sensitive changes, but a manual fresh-machine walkthrough is still required before a public release.

## Latest Image Evidence

On 2026-05-16, `make image-smoke` passed locally on macOS with Docker 29.4.3 and Docker Compose v5.1.3. The same image smoke also passed in GitHub Actions on Ubuntu after the temporary workspace cleanup was hardened for Linux file ownership.

The run built a temporary `stackdesk:smoke-*` image from the root `Dockerfile`, started it without mounting the StackDesk source checkout, verified `/api/system`, `/api/overview`, `/api/doctor` and `/favicon.svg`, confirmed portal package `stackdesk` version `0.1.4`, mounted the local Docker socket, onboards/starts a tiny Compose project through host-compatible workspace paths, then removes the temporary project, container and image.

Manual publish dry-run evidence: on 2026-05-16, workflow run `25968375127` completed successfully on `main`. It planned the image tag, ran `docker-image-smoke`, skipped the guarded publish step because `publish=false`, and printed the dry-run summary.

Known limits: the image is not published yet, GHCR push/pull proof is not exercised, and fresh-VM install proof is still pending.

## Current Private Workspace Note

The live private dogfood workspace is healthy:

- `testcraft`: running in Traefik mode with a known legacy warning for four direct host ports.
- `contract-api`: running in Traefik mode with no direct host-port publishes.
- `mergelane`: running in Traefik mode with no direct host-port publishes.

The `testcraft` warning is useful evidence that StackDesk now detects legacy compatibility publishes. It is not a core product blocker, because generated recipe fixtures still verify that Traefik mode resets direct app host ports by default.
