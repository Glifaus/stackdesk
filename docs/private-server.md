# Private Server

StackDesk can manage the projects of a VPS or a shared development server. Keep the portal and MCP private: do not expose either to the internet.

## Install

On the server, with a normal user that has SSH access, can write to the projects folder and can use Docker:

```sh
git clone https://github.com/Glifaus/stackdesk.git /opt/stackdesk
cd /opt/stackdesk
./install.sh --workspace /srv/projects --no-start
make install-local
stackdesk doctor
stackdesk up
```

Being able to use Docker is equivalent to being root on that server, so choose that user accordingly.

## Open the portal

Use an SSH tunnel from your computer and open `http://127.0.0.1:7777`:

```sh
ssh -L 7777:127.0.0.1:7777 deploy@example.com
```

If you put it behind a reverse proxy anyway, require HTTPS and strong authentication. For a screen that only shows state, start the portal with `DEV_PORTAL_READ_ONLY=1`.

Create one account per person. `viewer` can only look, `operator` can start and stop projects, and `admin` can change configuration.

`.localhost` addresses point to the machine where the browser runs, so project URLs do not open remotely by themselves. Tunnel port 80 as well, or use the localhost mode of each project.

## Use it from an AI agent

MCP works over SSH, with no extra port open:

```sh
stackdesk mcp-opencode-config deploy@example.com \
  --remote-path /opt/stackdesk \
  --workspace /srv/projects \
  --name stackdesk-vps
```

See [MCP server](mcp.md#remote-vps-through-ssh).
