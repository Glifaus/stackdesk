# Troubleshooting

Start with `stackdesk doctor`. Errors stop StackDesk from working; warnings usually come with a hint about how to fix them.

## Installing

- **`stackdesk` is not found.** Add `~/.local/bin` to your `PATH`, or run `./stackdesk` from the checkout.
- **`pnpm install` rejects a new dependency.** This is on purpose: StackDesk delays newly published packages and blocks install scripts that are not approved. See [Supply chain security](supply-chain-security.md).
- **The installer does not find Docker.** `./install.sh --dry-run` shows whether it detects Docker Desktop, OrbStack or Colima.

## Opening things

- **`stackdesk.localhost` does not open.** Use `http://127.0.0.1:7777`. Then check that Traefik is running with `stackdesk status`.
- **A `.localhost` address opens in the browser but fails in another program.** Some programs do not resolve `.localhost`. With curl, add `--resolve shop.localhost:80:127.0.0.1`.
- **A `.test` address does not open.** `.test` needs DNS or an entry in your hosts file. New projects use `.localhost`, which does not.
- **HTTPS shows a warning.** Run `stackdesk tls init`, restart StackDesk, and run `stackdesk tls trust` if you want your system to trust the local certificate. `stackdesk tls untrust` undoes it.
- **The portal asks for a token.** `stackdesk token` prints where it is.

## Ports

- **80 or 443 is busy.** Another proxy is using it. Stop it, or use the localhost mode of your projects.
- **7777 is busy.** Another portal is running. You can set `DEV_PORTAL_PORT` before starting, but then open the portal at `http://127.0.0.1:<port>`: `stackdesk.localhost` always points to 7777.

## Docker

- **Docker does not answer.** Open Docker Desktop or OrbStack and run `docker compose version`.
- **The `web` network is missing.** Run `stackdesk infra-up`.
- **Starting a project reports an error but containers keep appearing.** The build or download took longer than the limit. Check the project logs, and raise `STACKDESK_START_TIMEOUT_MS`, `STACKDESK_STOP_TIMEOUT_MS` or `STACKDESK_RESTART_TIMEOUT_MS` before starting the portal.

## Projects

- **A project is missing from `discover`.** It looks three folders deep; try `--depth 5`. Folders inside another project are not listed.
- **`scan` rejects a path.** The project must be inside the managed folder, which `stackdesk workspace` prints.
- **`scan` returns `needsReview`.** It could not find a Compose file, a `.env` or the main service. Add a `dev.project.yaml` as described in [Adding projects](adding-projects.md#project-manifest).
- **StackDesk refuses to prepare a project and lists `configIssues`.** The change would affect a volume, a network or the project name. See [Configuration safety check](adding-projects.md#configuration-safety-check).
- **A mode file is missing.** Run `stackdesk prepare <id>`.

## After updating

- **`Unknown project action` in the portal.** The old version is still running: `stackdesk restart`.
- **Missing dependencies or another pnpm version.** Run `npx pnpm@11.0.8 install --frozen-lockfile` in the checkout.
- **The workspace looks empty after a very old version.** See [Migrating an older workspace](adding-projects.md#migrating-an-older-stackdesk-workspace).

If it is still failing, [open an issue](https://github.com/Glifaus/stackdesk/issues/new/choose) with the output of `stackdesk doctor`. Check it first: it includes paths of your machine.
