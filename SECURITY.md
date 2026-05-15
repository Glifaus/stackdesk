# Security Policy

Dev Workspace Portal is a local development tool that can interact with Docker and project files. Treat it as powerful local software.

## Supported Versions

There is no stable public release yet. Security fixes should target the active development branch until the first tagged release exists.

## Reporting A Vulnerability

Until a public security contact is configured, please open a private report through GitHub Security Advisories after the repository is published.

Do not include secrets, tokens, private `.env` files, database dumps or customer data in public issues.

## Security Model

Core safety expectations:

- no free-form shell from the portal
- path writes are restricted to configured workspace/project roots
- destructive Docker/database actions are not available by default
- secrets are redacted from API summaries, events and screenshots
- write actions should have backups and eventually dry-run previews

## Docker Socket Warning

The current prototype can mount `/var/run/docker.sock` into the portal container. Access to the Docker daemon can effectively grant broad control over the host. This is acceptable only as a local prototype mode and must be clearly documented.

Long-term safer directions:

- read-only portal mode by default
- host CLI mode for writes
- privileged helper with a narrow API
- Docker socket proxy with minimal endpoints
- local token for write requests
- audit log for all write actions

