# Uninstall StackDesk

StackDesk's private release install is intentionally light: a cloned repository, Node dependencies, Docker Compose services and an optional local CLI symlink.

## Stop Services

From the StackDesk repository:

```sh
make down
```

This stops the StackDesk portal and Traefik stack. It does not stop projects you started separately unless they were registered and you stop them through `devctl`.

## Remove The Local CLI

```sh
make uninstall-local
```

The uninstaller only removes the configured symlink when it points back to this repository's `devctl`. It refuses to delete unrelated files.

If you customized installation:

```sh
STACKDESK_BIN_DIR=/usr/local/bin STACKDESK_COMMAND_NAME=stackdesk make uninstall-local
```

## Remove Workspace State

StackDesk stores workspace state in the workspace it manages:

- `.dev-workspace/projects.yaml`
- `.dev-workspace/backups`
- `.dev-workspace/portal-write-token`

Remove that directory manually only when you no longer need the registry or backups.

## Remove Docker Network

StackDesk uses the external Docker network `web` for Traefik routing. Other local tools may use the same network, so it is not removed automatically.

Only remove it when you are sure nothing else uses it:

```sh
docker network rm web
```

## Remove The Repository

After stopping services and removing the optional CLI symlink, delete the cloned repository if you no longer need it.
