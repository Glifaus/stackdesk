# Changelog

Notable changes in each version. Versions follow [semantic versioning](https://semver.org).

## Unreleased

### Added

- `stackdesk discover` lists every Compose project of the workspace, registered or not, with its state and ports. The portal shows the same list in **Add**, and MCP clients get `stackdesk_discover_projects`.
- `./start.sh` installs, starts and registers a project in one step.
- Guides for daily use, private servers and troubleshooting.

### Changed

- New projects use `.localhost` addresses, which browsers resolve without DNS. Registered projects keep their `.test` addresses. Set `STACKDESK_DOMAIN=test` to keep using `.test` for new ones.
- The portal opens in English unless the browser is in Spanish.
- The API, command line and MCP server always answer in English.
- The checks `dns-stackdesk-test` and `dns-traefik-test` of `doctor` are now `dns-stackdesk` and `dns-traefik`.

### Fixed

- Adding a project or switching its mode no longer changes its Compose project name, which made Docker start with empty volumes, nor drops its private networks. StackDesk now compares the configuration before and after, and stops if something would be lost.
- `stackdesk stop <id>`, `start <id>` and `restart <id>` act on that project. They used to ignore the id and stop or start StackDesk itself.
- `DEV_WORKSPACE_ROOT=/path stackdesk ...` works after running the installer.
- The project list offers **Start** on stopped projects.
- More than a hundred Spanish texts that appeared in the English portal.
- The installer works on Node.js 25 and later, which no longer include Corepack.
- Malformed timeouts and installer paths are rejected instead of being cut or misread.

## 1.1.2 - 2026-05-26

Fixes protected project actions in the portal. [Full notes](docs/releases/v1.1.2.md).

## 1.1.1 - 2026-05-20

[Full notes](docs/releases/v1.1.1.md).

## 1.1.0 - 2026-05-20

Recovery, activity history and guided onboarding. [Full notes](docs/releases/v1.1.0.md).

## 1.0.0 - 2026-05-17

First stable version. [Full notes](docs/releases/v1.0.0.md).
