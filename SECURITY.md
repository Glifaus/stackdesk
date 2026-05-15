# Security Policy

StackDesk is a local development tool that can interact with Docker and project files. Treat it as powerful local software.

## Supported Versions

There is no stable public release yet. Private release-candidate tags may exist, but security fixes should target the active development branch until StackDesk has its first public stable release.

## Reporting A Vulnerability

Until a public security contact is configured, please open a private report through GitHub Security Advisories after the repository is published.

Do not include secrets, tokens, private `.env` files, database dumps or customer data in public issues.

## Security Model

Core safety expectations:

- no free-form shell from the portal
- path writes are restricted to configured workspace/project roots
- destructive Docker/database actions are not available by default
- secrets are redacted from API summaries, events and screenshots
- portal write requests require a local token in `Authorization: Bearer <token>` or `X-StackDesk-Write-Token`
- write actions should have backups and eventually dry-run previews

## Docker Socket Warning

The current prototype can mount `/var/run/docker.sock` into the portal container. Access to the Docker daemon can effectively grant broad control over the host. This is acceptable only as a local prototype mode and must be clearly documented.

Long-term safer directions:

- read-only portal mode by default
- host CLI mode for writes
- privileged helper with a narrow API
- Docker socket proxy with minimal endpoints
- audit log for all write actions

## Portal Write Token

StackDesk accepts read requests without a token, but every `POST`, `PUT`, `PATCH` or `DELETE` request needs a local write token.

Token sources:

- `DEV_PORTAL_WRITE_TOKEN`, if set.
- `.dev-workspace/portal-write-token`, generated automatically with `0600` permissions.

Accepted headers:

- `Authorization: Bearer <token>`
- `X-StackDesk-Write-Token: <token>`

The browser dashboard stores the token only in `sessionStorage` after a local unlock prompt. The token is not returned by `/api/overview`, `/api/system`, events or logs.
