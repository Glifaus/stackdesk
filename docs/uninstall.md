# Uninstall StackDesk

StackDesk's install is intentionally light: a cloned repository, Node dependencies, Docker Compose services, local state in the workspace and optional local command symlinks.

## Guided Cleanup

Use the guided uninstaller from the repository:

```sh
./uninstall.sh
```

Or, after installing the local command:

```sh
stackdesk uninstall
```

By default it offers to:

- stop the StackDesk portal and Docker socket proxy sidecar
- stop StackDesk Traefik
- remove the `stackdesk` and `stackdesk-devctl` symlinks when they point to this checkout

It preserves project files, Docker volumes, workspace state, backups, local certificates and the shared Docker network unless you explicitly request cleanup flags.

Preview everything without prompts:

```sh
./uninstall.sh --dry-run
./uninstall.sh --dry-run --json
```

## Optional Cleanup Flags

Use these only after reading the plan:

```sh
./uninstall.sh --remove-state
./uninstall.sh --remove-certs
./uninstall.sh --untrust-local-cert
./uninstall.sh --remove-node-modules
./uninstall.sh --remove-network
```

Notes:

- `--remove-state` deletes `.dev-workspace`, including registry, backups, audit log, local users and portal token for the selected workspace.
- `--remove-certs` deletes generated local Traefik certificate files from the StackDesk checkout.
- `--untrust-local-cert` removes the StackDesk local root CA from the OS/user trust store where StackDesk supports automation.
- `--remove-network` deletes Docker network `web`; do this only if no other local tool uses that network.

## Manual Commands

From the StackDesk repository:

```sh
make down
make uninstall-local
```

Remove workspace state manually only when you no longer need the registry or backups:

```sh
rm -rf /path/to/workspace/.dev-workspace
```

Then delete the cloned repository if you no longer need it.
