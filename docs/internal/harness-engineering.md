# Harness Engineering

This document defines how we will use harness engineering for StackDesk and how the same operating model could later become a separate project.

## Working Definition

Traditional software testing uses a test harness as the execution engine, scripts and test data needed to run software under controlled conditions.

Modern AI harness engineering expands that idea. The harness is the runtime and process layer around agents: it decides how agents receive tasks, choose context, access tools, record state, verify outcomes and prove completion.

For this project, harness engineering means:

> A managed system of people, agents, tools, fixtures, checks and evidence that turns product work into repeatable, reviewable episodes.

The goal is simple: avoid "the agent changed things and it seems fine." Every important change should produce enough evidence to know whether it improved the product.

## Research Inputs

Useful references:

- [AI Harness Engineering: A Runtime Substrate for Foundation-Model Software Agents](https://arxiv.org/abs/2605.13357)
- [Harness Evals](https://github.com/harness/harness-evals)
- [Open Harness](https://openharness.ai/)
- [Test harness definition](https://www.techtarget.com/searchsoftwarequality/definition/test-harness)

Key ideas we adopt:

- software-agent quality comes from the model, the harness and the environment together
- a harness should manage task specification, context, tools, memory, observability, verification and permissions
- evaluation should produce an auditable episode package, not only a final diff
- metrics should cover correctness, groundedness, safety, trajectory and performance

## Harness Levels

We will use four practical maturity levels.

### H0: Manual Work

Characteristics:

- one agent or human makes changes
- no explicit role split
- verification is ad hoc
- evidence is mostly final prose

Acceptable for:

- small docs edits
- tiny UI copy changes
- obvious one-line fixes

### H1: Structured Single-Agent Work

Characteristics:

- clear requirement
- local inspection before edits
- bounded changes
- manual verification recorded
- final answer includes evidence and residual risk

Required for:

- normal feature work
- CLI behavior changes
- dashboard behavior changes

### H2: Managed Multi-Agent Work

Characteristics:

- manager decomposes work
- specialist agents research/review in parallel
- manager integrates, verifies and decides
- agent reports are recorded or summarized
- quality gate is explicit

Required for:

- architecture decisions
- security-sensitive changes
- broad refactors
- release preparation
- product roadmap updates

### H3: Evidence-Driven Harness

Characteristics:

- fixtures exercise real project types
- every critical flow has scripted checks
- generated reports include commands, outputs, screenshots and URL checks
- release gate runs on CI and locally
- traces are preserved as episode packages

Target for:

- public OSS releases
- installer releases
- large recipe changes
- security hardening

## Agent Team Model

The manager can create and remove agents dynamically.

Default team for product work:

- Manager: decomposes, coordinates, integrates, validates
- Research/Market: compares alternatives and defends positioning
- Architecture/Core: inspects code, identifies design risks
- UX/Product: evaluates usability, onboarding and personality
- QA/Harness: defines checks, looks for weak proof
- Security: reviews permissions, path safety and Docker socket risk
- Docs/Community: ensures adoption path is understandable

Agents are ephemeral unless the task explicitly benefits from continuity.

## Episode Package

Every non-trivial task should produce an episode package. At first this can be a markdown section in the PR or release notes.

Required fields:

- Task: what was requested
- Scope: files/modules allowed
- Agents: roles used and outputs
- Context: important facts discovered
- Changes: summary of implementation
- Verification: commands/checks/screenshots
- Risk: residual concerns
- Decision: ship, revise or block

Future automation can write these into `.dev-workspace/harness/runs/<timestamp>.json`.

## Evaluation Matrix

Core product evaluations:

| Dimension | What It Proves | Example Checks |
| --- | --- | --- |
| Correctness | Commands do what they say | `scan`, `add`, `status`, `switch`, `verify` fixtures |
| Safety | No destructive or unsafe action by default | command allowlist, path boundaries, no `down -v` |
| Groundedness | UI state matches Docker state | compare portal API to `docker compose ps` |
| Trajectory | Work followed intended plan | agent reports, checklist, issue closure |
| Performance | Product remains fast enough locally | dashboard load, status latency, log tail latency |
| Portability | Works outside the original machine | no hardcoded paths, macOS/Linux/WSL smoke tests |
| Usability | New user can get value quickly | quickstart time, empty states, add-project wizard |

## Release Quality Gate

A release candidate should pass:

- syntax checks for Node files
- unit tests for core path, registry, manifest and recipe logic
- fixture integration tests for generic Compose, Laravel Sail, Node/Vite, Node API, Python API and Go API when available
- semantic Docker Compose config checks per recipe, including Traefik port reset and localhost port preservation
- Docker Compose config validation for portal and Traefik
- portal API smoke test
- portal interaction evidence for critical dashboard flows
- browser visual check of dashboard
- secret scan
- documentation link check
- install/uninstall rehearsal

## Harness As A Future Product

If this operating model proves useful, it can become a separate project:

- agent team orchestration templates
- episode package schema
- PR-quality evidence collector
- task decomposition protocol
- verification matrix runner
- self-evaluation reports
- trace-to-checklist conversion

That future product should remain independent from StackDesk. For now, this repository is the proving ground.
