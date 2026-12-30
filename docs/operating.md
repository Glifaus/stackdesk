# Daily Use

These commands use the `stackdesk` command, which remembers the workspace chosen during installation. From the checkout, `./stackdesk` is the same thing. `./devctl` and `make` do not read that saved choice: pass `DEV_WORKSPACE_ROOT=/path/to/workspace` to them.

## StackDesk itself

| Command | What it does |
| --- | --- |
| `stackdesk up` | Start Traefik and the portal. |
| `stackdesk down` | Stop both. Volumes are kept. |
| `stackdesk restart` | Restart both. |
| `stackdesk status` | Show Traefik, the portal and your projects. |
| `stackdesk doctor` | Check Node, Docker, ports and the registry. |
| `stackdesk open` | Open the portal. |
| `stackdesk token` | Print where the local admin token is stored. |
| `stackdesk workspace` | Print the folder being managed. |
| `stackdesk uninstall` | Guided removal. |

Addresses once it is running:

- `http://127.0.0.1:7777`: the portal, always available
- `http://stackdesk.localhost` and `https://stackdesk.localhost`: the portal through Traefik
- `http://traefik.localhost/dashboard/`: the Traefik dashboard

## Projects

```sh
stackdesk discover                 # every Compose project of the workspace
stackdesk discover --depth 5       # search deeper; the default is 3 levels
stackdesk start <id>
stackdesk stop <id>
stackdesk restart <id>
stackdesk logs <id> --service web --tail 100
stackdesk verify <id> --persist    # request its URLs and keep the result
stackdesk switch <id> --mode localhost --dry-run
stackdesk remove <id> --dry-run
```

`discover` is read-only. It asks Docker once for the state of all containers, skips dependency folders, and also lists Compose projects that Docker knows but live outside the workspace. It prints a table in a terminal and JSON when piped or with `--json`.

`remove` only takes the project out of the registry. It does not stop containers, delete project files or remove volumes.

## Recovery

After a Docker restart some projects may be stopped or half started. StackDesk finds them, along with missing services and Traefik problems, and proposes a plan:

```sh
stackdesk recover --dry-run
stackdesk recover <id> --dry-run
stackdesk recover <id>
```

Recovery runs `docker compose up -d`. It never runs `down -v` or deletes volumes. In the portal, the **Attention** tab shows the same plan and runs nothing until you confirm it.

Automatic recovery is off by default. Turn it on under **Attention → Configure**; the choice is saved in `.dev-workspace/portal-settings.json` and wins over these variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `DEV_PORTAL_AUTO_RECOVERY` or `STACKDESK_AUTO_RECOVERY` | `0` | Recover projects without asking. |
| `DEV_PORTAL_AUTO_RECOVERY_INTERVAL_MS` or `STACKDESK_AUTO_RECOVERY_INTERVAL_MS` | `60000` | Time between checks, from 10 seconds to 1 hour. |
| `DEV_PORTAL_AUTO_RECOVERY_START_DELAY_MS` or `STACKDESK_AUTO_RECOVERY_START_DELAY_MS` | `15000` | Wait before the first check. |

With `DEV_PORTAL_READ_ONLY=1`, automatic recovery is blocked.

## Backups

StackDesk copies the configuration files it is about to change. You can also do it by hand:

```sh
stackdesk backups <id>
stackdesk backup <id> --label before-change
stackdesk restore <id> <backup-id> --dry-run
```

A restore first saves the current files as `pre-restore-*`. These backups cover configuration only. They do not include databases, volumes or uploads.

## Files StackDesk writes

In your workspace, under `.dev-workspace/`:

| File | Content |
| --- | --- |
| `projects.yaml` | Registered projects |
| `backups/` | Copies of the configuration files it changed |
| `portal-audit.jsonl` | Actions taken from the portal, without secrets |
| `portal-settings.json` | Portal settings |
| `http-verification.jsonl` | Results of URL checks |
| `portal-users.json`, `portal-write-token` | Local accounts and admin token |

In each project:

| File | Content |
| --- | --- |
| `dev.project.yaml` | Project manifest |
| `compose.modes/compose.traefik.yaml`, `compose.modes/compose.localhost.yaml` | What each mode adds to your Compose file |
| `docker-compose.override.yml` | Only with the `legacy-override` strategy, used by Laravel Sail |
| `.env` | May be updated when switching mode. Known secrets are kept. |

`preview` and `--dry-run` show the exact files and changes before anything is written.

## Local domain

Projects use `.localhost` by default because browsers and current operating systems resolve it to your own machine. If you already have DNS for `.test`, set `STACKDESK_DOMAIN=test`. Those are the only two values accepted, since both are reserved and can never belong to a real site.

Projects registered with an earlier version keep their `.test` addresses.

## Portal API

The portal uses a local HTTP API that needs the same session or token as the browser. The read endpoints most useful to scripts are:

- `GET /api/overview`
- `GET /api/projects/discover`
- `GET /api/projects?compact=1&q=&state=&recipe=&attention=`
- `GET /api/projects/:id/activity`
- `GET /api/projects/:id/verification`
- `GET /api/recovery`

It is not a stable public API yet.
