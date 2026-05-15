# Agent Operating Model

This repository is managed with a lightweight harness-engineering workflow.

The goal is not to create more process. The goal is to make multi-agent work observable, bounded and verifiable so the open-source product becomes stable rather than merely busy.

## Manager Role

The manager agent owns:

- task decomposition
- agent creation and shutdown
- scope boundaries
- final integration
- conflict resolution
- quality gate decisions
- user-facing status

The manager does not blindly merge agent output. Every delegated result is treated as input evidence, not authority.

## Dynamic Agent Roles

Agents are created only when their work can happen in parallel or when a focused review improves quality.

Common roles:

- Research/Market: positioning, competitor landscape, user value, OSS adoption risks
- Architecture/Core: CLI, core library, recipes, state model, Docker/Traefik boundaries
- UX/Product: dashboard flows, onboarding, visual polish, information architecture
- QA/Harness: evaluation protocol, regression checks, fixture coverage, release quality
- Security: Docker socket, path safety, command allowlists, secret redaction
- Docs/Community: README, quickstart, contribution flow, examples, screenshots

Agents should be closed when their task is complete. Persistent agents are avoided unless they have a clear continuing responsibility.

## Delegation Rules

- Give every agent a concrete output.
- Prefer read-only research agents unless a write scope is intentionally assigned.
- For code-writing agents, assign disjoint files or modules.
- Do not ask two agents to edit the same file at the same time.
- Agent reports must include assumptions, risks and recommended next actions.
- The manager integrates results and runs the quality harness.

## Self-Evaluation Checklist

Every meaningful change should answer:

- What user problem does this improve?
- What existing behavior could it break?
- What files did it touch?
- What verification ran?
- What evidence proves the change worked?
- What risk remains?
- Does it keep the project generic and not Laravel-only?
- Does it avoid destructive Docker or database actions?
- Does it avoid leaking secrets?

## Quality Gate

A change is not done until it has:

- a clear requirement
- scoped implementation
- automated or manual verification
- no obvious secret leakage
- no machine-specific path assumptions
- updated docs when behavior changes
- a short final report with residual risk

