# StackDesk Sample Workspace

This workspace is a small, safe playground for trying StackDesk without touching real projects. It contains two Compose-backed projects with no package install step inside the sample apps:

- `hello-web`: static Nginx site on container port `80`, host port `8088`.
- `node-health-api`: dependency-free Node HTTP API on container port `3000`, host port `3008`.

## Try It

From the StackDesk repository root:

```sh
make demo-init
make demo-scan
make demo-preview
```

To run the sample projects through Traefik:

```sh
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" make up
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl onboard hello-web --mode traefik --start
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl onboard node-health-api --mode traefik --start
DEV_WORKSPACE_ROOT="$(pwd)/examples/sample-workspace" ./devctl status
```

Open:

- `http://hello-web.test`
- `http://node-health-api.test`
- fallback `http://localhost:8088`
- fallback `http://localhost:3008/health`

If `.test` names do not resolve on your machine yet, the localhost fallbacks still work after the projects are running.

## Generated Files

StackDesk may create `dev.project.yaml`, `compose.modes/` and `.dev-workspace/` files while you experiment. They are ignored in this sample workspace so the repository stays clean.
