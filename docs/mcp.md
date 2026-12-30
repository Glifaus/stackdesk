# MCP Server

StackDesk includes a local Model Context Protocol server for AI clients and TUIs that can talk to stdio MCP servers, such as VS Code extensions, opencode-style terminal clients, and agent harnesses.

The MCP server does not add a new daemon. It is a thin stdio wrapper around the same StackDesk core used by `devctl` and the dashboard.

## Run It

From the checkout:

```sh
./stackdesk mcp
```

After local command installation:

```sh
stackdesk-mcp
```

Generic MCP client configuration:

```json
{
  "mcpServers": {
    "stackdesk": {
      "command": "stackdesk-mcp",
      "env": {
        "DEV_WORKSPACE_ROOT": "/path/to/workspace"
      }
    }
  }
}
```

If `stackdesk-mcp` is not on `PATH`, point the client at the checkout command instead:

```json
{
  "mcpServers": {
    "stackdesk": {
      "command": "/path/to/stackdesk/stackdesk",
      "args": ["mcp"],
      "env": {
        "DEV_WORKSPACE_ROOT": "/path/to/workspace"
      }
    }
  }
}
```

When `.stackdesk.env` exists in the checkout, the MCP server loads it the same way `stackdesk` does. Explicit environment variables from the MCP client still win.

## Remote VPS Through SSH

For a VPS or private admin server, prefer SSH stdio instead of exposing an HTTP MCP endpoint. The AI client runs locally, but it starts `./stackdesk mcp` on the remote machine through SSH, so all Docker and filesystem actions stay on the VPS.

On the VPS:

```sh
git clone https://github.com/Glifaus/stackdesk.git /opt/stackdesk
cd /opt/stackdesk
./install.sh --workspace /srv/projects --no-start
make install-local
```

Use a normal deploy/admin user with SSH key auth. That user needs access to the managed project folders and to the Docker daemon, usually by being in the `docker` group on Linux. Avoid `root` unless the server is already managed that way.

From your local machine, generate an opencode config block:

```sh
stackdesk mcp-opencode-config deploy@example.com \
  --remote-path /opt/stackdesk \
  --workspace /srv/projects \
  --name stackdesk-vps
```

The generated config uses `type: "local"` because opencode starts a local `ssh` process. The MCP server itself runs on the VPS:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "stackdesk-vps": {
      "type": "local",
      "command": [
        "ssh",
        "deploy@example.com",
        "cd /opt/stackdesk && DEV_WORKSPACE_ROOT=/srv/projects ./stackdesk mcp"
      ],
      "enabled": true,
      "timeout": 15000
    }
  }
}
```

If SSH uses a non-default port or key:

```sh
stackdesk mcp-opencode-config deploy@example.com \
  --remote-path /opt/stackdesk \
  --workspace /srv/projects \
  --port 2222 \
  --identity-file ~/.ssh/stackdesk_vps
```

Smoke-test the remote MCP transport before wiring it into a client:

```sh
printf '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"smoke","version":"0"}}}\n' \
  | ssh deploy@example.com 'cd /opt/stackdesk && DEV_WORKSPACE_ROOT=/srv/projects ./stackdesk mcp'
```

You should get a JSON-RPC response whose `serverInfo.name` is `stackdesk-mcp`.

## Tool Groups

Read-only tools:

| Tool | Purpose |
| --- | --- |
| `stackdesk_workspace_info` | Return repo, workspace, state and registry metadata. |
| `stackdesk_doctor` | Run environment diagnostics. |
| `stackdesk_runtime_summary` | Summarize registered project runtime state. |
| `stackdesk_traefik_status` | Inspect Traefik and the shared `web` network. |
| `stackdesk_list_projects` | List registered projects. |
| `stackdesk_project_status` | Show one project status. |
| `stackdesk_discover_projects` | List every Compose project of the workspace, registered or not, with its state and ports. |
| `stackdesk_scan_folder` | Inspect a folder without writing files. |
| `stackdesk_preview_onboarding` | Preview add, prepare and mode-switch writes. |
| `stackdesk_project_logs` | Read Compose logs for a registered project. |
| `stackdesk_verify_project` | Check configured project URLs. |
| `stackdesk_verification_history` | Read persisted sanitized HTTP verification evidence. |
| `stackdesk_recovery_plan` | Plan safe recovery for stopped or partial stacks. |

Write or control tools:

| Tool | Purpose |
| --- | --- |
| `stackdesk_add_folder` | Register a project folder. Defaults to `dryRun: true`. |
| `stackdesk_onboard_folder` | Register, prepare and optionally start a project. Defaults to `dryRun: true`. |
| `stackdesk_prepare_project` | Create or refresh StackDesk-managed files. Defaults to `dryRun: true`. |
| `stackdesk_switch_project_mode` | Switch between `traefik` and `localhost`. Defaults to `dryRun: true`. |
| `stackdesk_remove_project` | Unregister a project without deleting files or volumes. Defaults to `dryRun: true`. |
| `stackdesk_recover_project` | Recover one project with `docker compose up -d`. Defaults to `dryRun: true`. |
| `stackdesk_recover_workspace` | Recover StackDesk infrastructure and recoverable projects. Defaults to `dryRun: true`. |
| `stackdesk_start_project` | Start a registered project. |
| `stackdesk_stop_project` | Stop a registered project without deleting volumes. |
| `stackdesk_restart_project` | Restart a registered project. |
| `stackdesk_start_infra` | Start Traefik. |
| `stackdesk_stop_infra` | Stop Traefik without deleting volumes. |
| `stackdesk_start_portal` | Start the containerized portal. |
| `stackdesk_stop_portal` | Stop the containerized portal without deleting volumes. |
| `stackdesk_start_stackdesk` | Start Traefik and the portal. |
| `stackdesk_stop_stackdesk` | Stop the portal and Traefik. |

## Suggested Flow

1. `stackdesk_workspace_info`
2. `stackdesk_doctor`
3. `stackdesk_scan_folder`
4. `stackdesk_preview_onboarding`
5. `stackdesk_onboard_folder` with `dryRun: true`
6. `stackdesk_onboard_folder` with `dryRun: false` after reviewing the plan
7. `stackdesk_start_project`
8. `stackdesk_project_status`
9. `stackdesk_project_logs` or `stackdesk_verify_project`
10. `stackdesk_recovery_plan` after Docker restarts or when a project is partial
11. `stackdesk_recover_project` with `dryRun: false` after reviewing the plan

## Safety Notes

- Project paths must stay inside `DEV_WORKSPACE_ROOT`.
- Symlink escapes are rejected by the core StackDesk path checks.
- StackDesk control tools do not delete Docker volumes.
- Registry and project file write tools default to dry-run mode in MCP.
- Start, stop and restart tools execute immediately because they only control Compose state.
- Recovery tools default to dry-run and use `docker compose up -d`; they never delete volumes.
- `stackdesk_verify_project` can persist sanitized evidence, and `stackdesk_verification_history` returns that local history.
- Secrets in planned diffs and project output are redacted by the shared StackDesk core.
- For VPS usage, keep SSH, Docker and project permissions restricted to the smallest user/workspace that can do the job.
