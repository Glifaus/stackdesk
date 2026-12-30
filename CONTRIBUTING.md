# Contributing

Thank you for helping. The most useful contribution is trying StackDesk on your own projects and reporting what it gets wrong.

## Report a problem

[Open an issue](https://github.com/Glifaus/stackdesk/issues/new/choose) with what you ran, what you expected and the output of `stackdesk doctor`. If a project is detected badly, a Compose file reduced to the part that fails helps a lot. Remove secrets and private names first.

Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## Set up

You need Node.js 22.13 or later and Docker with Compose.

```sh
git clone https://github.com/Glifaus/stackdesk.git
cd stackdesk
npx pnpm@11.0.8 install --frozen-lockfile
node --test tests/*.test.mjs
```

If you have Corepack, `corepack enable` lets you type `pnpm` directly. Node.js 25 and later do not include it.

Tests use temporary folders. They do not touch your projects or start containers.

## Where things are

| Path | What it holds |
| --- | --- |
| `_dev/devctl.mjs` | The command line |
| `_dev/lib/devctl-core.mjs` | Scanning, registry, modes, start and stop. It is too large; new features go in their own module |
| `_dev/lib/discovery.mjs` | Finding the projects of a workspace |
| `_dev/lib/compose-safety.mjs` | Comparing Compose configuration before and after |
| `dev-portal/server.mjs`, `dev-portal/public/` | The portal: API and interface, plain JavaScript with no build step |
| `scripts/stackdesk-mcp-server.mjs` | The MCP server |
| `examples/fixtures/` | Small sample projects used by the tests |

The command line, the portal and MCP all call the same core, so put behaviour there.

## Make a change

- Start with a test that fails without your change.
- Keep it to one topic, and say in the pull request which problem it solves.
- Update the documentation if behaviour changes.
- Ask before adding a dependency. There is one at runtime, and [the policy](docs/supply-chain-security.md) is strict.

Changes that write to project files or run Docker commands also need a dry run, a backup where files change, and an explanation of why the default is safe. StackDesk must never delete volumes or data by default.

**Interface text.** The portal markup is written in Spanish and translated in `dev-portal/public/i18n.js`. The API, command line and MCP answer in English. A test fails if a text has no translation. If you do not speak Spanish, write your best attempt and say so in the pull request.

**New kinds of project.** Read the [recipe guide](docs/recipe-authoring.md). A recipe with its sample project is a good first contribution.

## Before opening the pull request

```sh
pnpm run verify
```

This runs every test, the portal checks and the dependency policy. It needs a browser for the screenshots, which you can install with `pnpm exec playwright install chromium`.

If you use AI agents, follow [AGENTS.md](AGENTS.md). You are responsible for what you submit.

Contributions are accepted under the repository licence, Apache 2.0.
