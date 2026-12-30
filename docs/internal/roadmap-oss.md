# OSS Roadmap

This roadmap turns the current prototype into a stable open-source product.

## North Star

Make local multi-project development feel calm:

- one dashboard
- clean `.test` URLs
- safe project actions
- useful recipes
- clear state
- no tribal knowledge

## Phase 1: Foundation

Goal: generic, installable, safe core.

Work:

- add `package.json`
- add test runner
- add first CLI smoke tests
- replace JSON-only manifest parsing with YAML
- implement `devctl init`
- implement `devctl doctor`
- define workspace root and allowed roots
- move state to `.dev-workspace`
- add fixture system
- add dry-run support
- add command JSON mode

Done when:

- a clean workspace initializes
- empty portal works
- generic Compose fixture scans
- safety tests exist

## Phase 2: Recipe Engine

Goal: support many project types without hardcoding every case.

Work:

- create recipe interface
- generic Compose recipe
- Laravel Sail recipe
- Node/Vite recipe
- Node API recipe
- Python API recipe
- Go API recipe
- service detection
- port collision detection
- Traefik label generation
- localhost port generation
- HMR routing support
- mail service detection

Done when:

- three different fixture stacks can start through Traefik
- mode files are generated through recipes
- scan confidence is visible in CLI and UI

## Phase 3: Product Dashboard

Goal: make the portal feel finished.

Work:

- add-project wizard
- project detail view
- logs drawer
- URL verification panel
- backup history
- settings page
- onboarding empty state
- screenshots and visual polish
- responsive/mobile checks
- accessibility pass

Done when:

- a new user can add and start a project from UI
- the UI explains safe failures clearly
- screenshots look good enough for README

## Phase 4: Packaging

Goal: easy installation and contribution.

Work:

- publish Docker image
- standalone binary wrapper, Homebrew tap, or package distribution after supply-chain review
- install script
- uninstall docs
- sample workspace
- GitHub Actions CI
- release workflow
- contribution docs
- issue templates

Done when:

- install takes less than 10 minutes on a clean machine
- CI runs the core harness
- first release can be tagged

## Phase 5: Community And Ecosystem

Goal: make it worth adopting and extending.

Work:

- recipe authoring guide
- recipe registry format
- community examples
- plugin discovery
- OS-specific docs
- demo videos/GIFs
- roadmap issues

Done when:

- outside contributors can add a recipe without touching core internals
- docs make the value clear without a private demo

## Future Pro Candidates

Only after the OSS edition is useful:

- desktop app
- team recipe packs
- GitHub import
- onboarding docs generator
- DB snapshot manager
- workspace templates
- shared health reports
- paid support
