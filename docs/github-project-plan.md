# GitHub Project Plan

This document is the GitHub planning seed for labels, milestones and issues.

## Repository

Working repository name:

- `stackdesk`

Alternative product names to evaluate later:

- `LocalStack Portal`
- `ComposePilot`
- `DevDock`
- `Stackroom`
- `Project Harbor`

## Branches

- `main`: current integrated development line
- `productization-plan`: planning branch
- `oss-harness-roadmap`: OSS roadmap and harness operating model
- `milestone-1-core-foundation`: first implementation branch

## Labels

- `type:feature`
- `type:bug`
- `type:docs`
- `type:security`
- `type:design`
- `type:refactor`
- `type:test`
- `area:cli`
- `area:portal`
- `area:core`
- `area:traefik`
- `area:recipes`
- `area:packaging`
- `priority:p0`
- `priority:p1`
- `priority:p2`
- `good-first-issue`

## Milestones

### M0: Extraction

Goal: clean repo, no private projects, clear plan.

Issues:

1. Extract prototype files into standalone repo.
2. Remove hardcoded machine paths.
3. Add `.gitignore` for local state and secrets.
4. Add product plan.
5. Add GitHub Project plan.
6. Validate syntax and secret scan.

### M1: Generic Workspace

Goal: initialize and manage an arbitrary workspace.

Issues:

1. Add `package.json`.
2. Add test runner.
3. Add YAML parser.
4. Implement `devctl init`.
5. Implement `devctl doctor`.
6. Support configurable workspace roots.
7. Move registry to `.dev-workspace/projects.yaml`.
8. Add `--json`.
9. Add `--dry-run`.
10. Add fixtures for tests.

### M2: Recipes

Goal: make project preparation extensible.

Issues:

1. Create recipe interface.
2. Extract Laravel Sail recipe.
3. Extract generic Docker Compose recipe.
4. Add scan confidence score.
5. Add port collision detection.
6. Add Vite/HMR template.
7. Add Mailpit/Mailhog detection.
8. Add mode file templates.
9. Add file diff preview.
10. Add recipe docs.

### M3: Portal UX

Goal: turn the dashboard into a product-grade workflow.

Issues:

1. Build Add Project wizard.
2. Add project detail page.
3. Add service logs drawer.
4. Add URL verification panel.
5. Add backup history.
6. Add settings page.
7. Add mode drift banner.
8. Add loading and empty states.
9. Add responsive QA.
10. Add accessibility QA.

### M4: Packaging

Goal: make installation simple.

Issues:

1. Publish portal Docker image.
2. Add package distribution only after supply-chain review.
3. Add install docs.
4. Add upgrade command.
5. Add uninstall docs.
6. Add sample workspace.
7. Add screenshots.
8. Add release workflow.

### M5: Pro Evaluation

Goal: identify sellable features.

Issues:

1. Team recipe packs concept.
2. GitHub import flow.
3. Onboarding docs generator.
4. DB snapshot manager.
5. Workspace templates.
6. Health report export.
7. Desktop wrapper discovery.
8. Pricing and licensing research.

## Board Columns

- Inbox
- Ready
- In Progress
- Review
- QA
- Done

## First Sprint

Recommended first sprint scope:

1. YAML parser and manifest schema.
2. `devctl init`.
3. workspace root/state refactor.
4. test fixtures.
5. Add Project scan confidence.

Success criteria:

- a clean folder can be initialized
- a sample project can be scanned and registered
- no code path depends on a private local folder
- the portal can start with an empty registry
