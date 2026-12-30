# Sample Workspace

StackDesk includes a small demo workspace at `examples/sample-workspace`. It is meant for product demos, onboarding checks and QA runs where you want real projects without touching a real client or application workspace.

## Included Projects

| Project | Type | Container Port | Localhost Port | Traefik URL |
| --- | --- | ---: | ---: | --- |
| `hello-web` | Static Nginx site | `80` | `8088` | `http://hello-web.localhost` |
| `node-health-api` | Dependency-free Node API | `3000` | `3008` | `http://node-health-api.localhost` |

Neither sample app installs npm packages at runtime. The Node API uses the built-in `node:http` module, so the demo is not coupled to the public npm registry.

## Read-Only Demo

From the repository root:

```sh
make demo-init
make demo-scan
make demo-preview
```

This initializes isolated sample workspace state, scans both projects and previews the onboarding writes/commands. It does not start containers and does not write project manifests.

## Run Through Traefik

Start StackDesk against the sample workspace:

```sh
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" make up
```

Onboard and start the sample projects:

```sh
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl onboard hello-web --mode traefik --start
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl onboard node-health-api --mode traefik --start
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl status
```

Open:

- `https://stackdesk.localhost` for the portal
- `http://hello-web.localhost`
- `http://node-health-api.localhost`
- `http://traefik.localhost/dashboard/`

Fallback URLs:

- `http://127.0.0.1:7777` for the portal
- `http://localhost:8088` for `hello-web`
- `http://localhost:3008/health` for `node-health-api`

## What This Proves

- StackDesk can manage a workspace outside the repository root.
- Scanning detects a generic Compose project and a Node API project.
- Onboarding preserves non-default local ports declared in `.env` and Compose.
- Traefik labels and the external `web` network are generated without hand-editing the sample apps.
- Generated manifests and mode files stay ignored inside the sample workspace.

## Cleanup

Stop the sample portal and Traefik:

```sh
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" make down
```

Stop registered sample projects:

```sh
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl stop hello-web
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl stop node-health-api
```

The sample workspace ignores generated `dev.project.yaml`, `compose.modes/` and `.dev-workspace/` files so local experiments do not pollute the repository.

## Reproducible Dogfood Lane

Run the safe end-to-end lane:

```sh
make dogfood-sample
```

This command copies the sample workspace to a temporary sibling folder, previews both projects, onboards them with unique `.localhost` hosts, starts them through Traefik, verifies HTTP routing, checks that Traefik mode does not publish inherited host ports, and then removes only the temporary containers it created. It does not remove Docker volumes.

If the Docker network `web` is missing, the script attempts to start StackDesk Traefik with `./devctl infra-up`. In that case, Traefik and the `web` network may remain active after the dogfood run; project cleanup is still limited to the temporary sample projects.

Options:

```sh
node scripts/dogfood-sample-workspace.mjs --keep-workspace
node scripts/dogfood-sample-workspace.mjs --require-portal
```

The default portal check is reported as evidence but is not required. Use `--require-portal` when the containerized or local portal is part of the test run.
