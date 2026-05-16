# Contributing

Thanks for helping make StackDesk useful.

This project is early, so the best contributions are the ones that make the core safer, more portable and easier to verify.

## Local Checks

Run:

```sh
pnpm run verify
```

This currently checks:

- JavaScript syntax
- supply-chain policy
- portal visual and interaction evidence
- Traefik and portal Compose configuration
- CLI smoke tests with temporary workspaces
- portal API/security tests

## Contribution Areas

Good first areas:

- docs and troubleshooting notes
- fixture projects
- recipe detection improvements
- UI empty states
- accessibility fixes
- tests for path safety and manifests

Riskier areas:

- Docker command execution
- file writes
- `.env` mutation
- portal write APIs
- Docker socket behavior

Riskier areas need a clear test plan and safety review.

## Change Expectations

Every PR should explain:

- what user problem it solves
- what files or behavior it changes
- what verification ran
- any remaining risk

For changes that write files or run Docker commands, include:

- dry-run behavior or planned dry-run behavior
- backup behavior
- why the command is safe by default

## License

Unless a separate agreement says otherwise, contributions are accepted under the repository license, Apache-2.0.

## Agent Workflow

If using AI agents, follow [AGENTS.md](AGENTS.md). Agent output is evidence, not approval. The maintainer still owns final integration and verification.
