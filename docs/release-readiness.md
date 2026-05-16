# Release Readiness

This document tracks what remains before StackDesk can move from private foundation to a credible open-source beta.

Last reviewed: 2026-05-16.

## Current Verdict

StackDesk is a strong private alpha and close to an OSS beta candidate.

It is not yet a stable public release. The core is useful, tested and dogfooded, but the public adoption path still needs packaging, clean-machine rehearsal, accessibility QA and a small set of product polish checks.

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
- Fixture tests cover registry safety, dry-runs, rollback-on-write-failure, path boundaries, recipe generation and Compose mode semantics.
- Portal write APIs require a local token.
- Demo credentials and secret-like event fields are redacted from API output.
- Local dogfooding works against a private three-project workspace running through Traefik.
- Traefik-mode direct host-port exposure is reported as a warning instead of silently hiding legacy publishes.

## Phase Status

| Phase | Status | Notes |
| --- | --- | --- |
| Phase 1: Foundation | Validated | Workspace state, YAML registry, `doctor`, dry-run, fixtures and safety tests are in place. |
| Phase 2: Recipe Engine | Mostly validated | Core recipes and semantic Compose tests exist. Remaining gap is public recipe authoring/extensibility guidance. |
| Phase 3: Product Dashboard | Functional, not final | Add project, details, logs, verify, backups and environment visibility work. Remaining gaps are broader screenshot coverage and deeper accessibility QA. |
| Phase 4: Packaging | Partially done | CI, docs, sample workspace, templates and local install helper exist. Missing published image/release flow and clean-machine timing evidence. |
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
  - image name
  - registry
  - tag policy
  - build provenance expectations
- Rehearse install from a fresh clone in a temporary directory.
- Rehearse uninstall and confirm it leaves project data intact.
- Add a first public release note draft.
- Convert the top remaining roadmap gaps into GitHub issues.
- Resolve or explicitly document branch protection limitations while the repository remains private.

## Stable Release Blockers

Do not call StackDesk stable until these are resolved:

- Public install path is not yet proven under ten minutes on a clean machine.
- Portal still relies on Docker socket access for the containerized mode.
- Published Docker image and release workflow are not defined.
- Accessibility has had only a lightweight pass; full keyboard and screen-reader QA is still pending.
- Cross-platform evidence is still macOS-heavy.
- Recipe extension is not yet contributor-friendly enough.
- Branch protection is still tracked separately in issue `#1`.

## Next Execution Order

1. Run clean-machine install rehearsal and record evidence.
2. Define and test the Docker image/release flow.
3. Write the recipe authoring guide.
4. Prepare the first OSS beta release notes.

## Current Private Workspace Note

The live private dogfood workspace is healthy:

- `testcraft`: running in Traefik mode with a known legacy warning for four direct host ports.
- `contract-api`: running in Traefik mode with no direct host-port publishes.
- `mergelane`: running in Traefik mode with no direct host-port publishes.

The `testcraft` warning is useful evidence that StackDesk now detects legacy compatibility publishes. It is not a core product blocker, because generated recipe fixtures still verify that Traefik mode resets direct app host ports by default.
