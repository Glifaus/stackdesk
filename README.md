<div align="center">

# StackDesk

**See and run every Docker Compose project on your machine from one place.**

[![Verify](https://github.com/Glifaus/stackdesk/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/Glifaus/stackdesk/actions/workflows/verify.yml)
[![Release](https://img.shields.io/github/v/release/Glifaus/stackdesk)](https://github.com/Glifaus/stackdesk/releases)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

![StackDesk dashboard with five projects, their state, URL and actions](docs/assets/screenshots/en/dashboard.png)

</div>

You have a folder full of projects and each one has its own Compose file. Two of them want port 8080, you no longer remember which ones are running, and one of them last worked in March.

StackDesk finds them all, shows what is running, and gives each project a stable address such as `http://shop.localhost` instead of a port you have to remember.

```console
$ stackdesk discover
6 Compose projects in /home/you/code, 4 running

clients/acme-shop      running  :3307 :8080  not registered
clients/northwind-api  running  :3001        registered as northwind-api
internal/metrics       running  :3005        not registered
labs/search-poc        partial  :9200        not registered
blog                   stopped  -            not registered
internal/wiki          stopped  -            not registered
```

## What it does

- **Finds your projects.** One command lists every Compose project in your folder with its real state and ports. It writes nothing.
- **Gives each one a URL.** Traefik routes `http://<project>.localhost`, so projects stop fighting over ports. Browsers resolve `.localhost` on their own, with no DNS or hosts file to edit.
- **Shows the plan first.** Before a project is added you see every file that would be written and every command that would run. StackDesk compares the Compose configuration before and after, and stops if a volume, a network or the project name would change.
- **Runs the daily work.** Start, stop, restart, read logs, check URLs and bring projects back after a Docker restart.
- **Works from where you are.** The same operations are available in the browser, in the terminal and to AI agents through [MCP](docs/mcp.md).

StackDesk never deletes volumes, and removing a project from it leaves your containers and data alone. The portal is available in English and Spanish.

## Quick start

You need Docker with Compose, Node.js 22.13 or later, and macOS, Linux or Windows with WSL2.

```sh
git clone https://github.com/Glifaus/stackdesk.git
cd stackdesk
./start.sh --workspace /path/to/your/projects
```

The installer checks your machine and asks before each change. When it finishes, open <http://127.0.0.1:7777>. The first time, the portal asks for a local token before you create your user; `stackdesk token` tells you where it is.

Then add a project from the **Add** tab, or from the terminal:

```sh
stackdesk discover                                          # what is there
stackdesk preview /path/to/project                          # what would change
stackdesk onboard /path/to/project --mode traefik --start   # do it
```

If you would rather not touch a real project yet, try the [sample workspace](docs/sample-workspace.md). To remove everything, run `stackdesk uninstall`.

## How a project is added

![List of projects found in the workspace, with state and ports](docs/assets/screenshots/en/add-projects.png)

StackDesk does not rewrite your Compose file. It adds a small `dev.project.yaml` and two extra Compose files next to it, one for the `.localhost` address and one for direct ports, and you can switch between them at any time. Files it changes are backed up first and can be restored. [Adding projects](docs/adding-projects.md) covers the details.

It recognises Laravel Sail, Vite, Node, Python and Go projects, and treats anything else as [generic Compose](docs/recipes.md).

## Is it for you?

It fits if you keep many Compose projects on one machine: client work, several products, a set of internal tools, or a private development server.

It is probably not what you want if:

| You want to | Look at |
| --- | --- |
| Manage containers, images and volumes in general, or remote hosts | [Portainer](https://github.com/portainer/portainer), [Arcane](https://github.com/getarcaneapp/arcane), [Komodo](https://github.com/moghtech/komodo) |
| Edit and run Compose files on a home server | [Dockge](https://github.com/louislam/dockge) |
| Have the tool create the environment for you | [DDEV](https://github.com/ddev/ddev), [Lando](https://github.com/lando/lando) |
| Get container domains on a Mac with no setup, and a paid licence is fine | [OrbStack](https://orbstack.dev) |
| Name the ports of dev servers that do not use Docker | [Portless](https://github.com/vercel-labs/portless) |

StackDesk starts from the projects you already have, and its main concern is not breaking them.

## Security

StackDesk controls Docker, and whoever controls Docker controls the machine. The portal listens on `127.0.0.1` and requires a login, and it reaches Docker through a proxy that blocks `exec` and volume deletion. Do not expose it to the internet. Read the [security policy](SECURITY.md) before using it on a shared machine.

StackDesk sends nothing about your projects anywhere. The optional OpenAI review of a project is off unless you ask for it.

## Documentation

| | |
| --- | --- |
| [Install](docs/install.md) | Requirements, options, HTTPS, updating |
| [Adding projects](docs/adding-projects.md) | Preview, manifest, modes, safety checks |
| [Daily use](docs/operating.md) | Commands, recovery, backups, files it writes |
| [MCP server](docs/mcp.md) | Use it from AI agents, locally or over SSH |
| [Private server](docs/private-server.md) | Run it on a VPS without exposing it |
| [Troubleshooting](docs/troubleshooting.md) | Ports, DNS, HTTPS, Docker |
| [Recipes](docs/recipes.md) · [write one](docs/recipe-authoring.md) | Supported kinds of project |
| [Changelog](CHANGELOG.md) | What changed in each version |

## Contributing

Bug reports from real workspaces are the most useful thing you can send: Compose files in the wild are stranger than any test. Recipes for other kinds of project are welcome too. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

StackDesk is maintained by one person in their spare time. It is free software under the [Apache 2.0 licence](LICENSE).
