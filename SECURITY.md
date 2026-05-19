# Security Policy

StackDesk is a local development tool that can interact with Docker and project files. Treat it as powerful local software.

## Supported Versions

Stable public releases start at `v1.0.0`. Security fixes should target the latest supported minor release and the active development branch.

## Reporting A Vulnerability

Please open a private report through GitHub Security Advisories for the repository. If you are testing from a private fork or do not have access to advisories, contact the maintainer privately before sharing details.

Do not include secrets, tokens, private `.env` files, database dumps or customer data in public issues.

## Security Model

Core safety expectations:

- no free-form shell from the portal
- path writes are restricted to configured workspace/project roots
- destructive Docker/database actions are not available by default
- secrets are redacted from API summaries, events and screenshots
- portal write requests require a local login session with role permissions, or a local admin token in `Authorization: Bearer <token>` or `X-StackDesk-Write-Token`
- onboarding and mode-switch writes expose dry-run previews with sanitized diffs and rollback metadata
- portal mode-switch apply requests require a fresh preview digest, so stale plans are rejected
- write actions use backups and rollback-on-write-failure where StackDesk modifies project files
- containerized Docker access goes through the StackDesk Docker socket proxy by default, not a direct portal socket mount
- portal events are persisted to a sanitized JSONL audit log by default

## Docker Socket Access

Docker access is powerful. Anyone who can control Docker can often control the host. StackDesk is designed for local machines and private admin networks, not the public internet.

The default containerized portal does not mount `/var/run/docker.sock` directly. It talks to a `docker-socket-proxy` sidecar over `DOCKER_HOST=tcp://docker-socket-proxy:2375`. That sidecar is implemented in `scripts/docker-socket-proxy.mjs` and allows only the Docker API endpoints StackDesk needs for Compose-oriented status, logs, start/stop/restart, container/network lifecycle, image pulls and optional builds.

The proxy blocks Docker exec endpoints and Docker volume deletion endpoints. You can make the proxy stricter with:

- `STACKDESK_DOCKER_PROXY_ALLOW_WRITE=0` for read-only Docker access from the portal.
- `STACKDESK_DOCKER_PROXY_ALLOW_BUILD=0` to block Docker build API calls through the portal.

The host CLI `./devctl` still talks to Docker through the user's normal Docker context.

## Portal Access

StackDesk requires a local portal session or the admin token fallback for read APIs by default, including overview, logs, events and filesystem browsing. The first browser login can bootstrap an `admin` user only after presenting the local admin token by default. Single-user local installs can opt out explicitly with `DEV_PORTAL_REQUIRE_READ_AUTH=0` and, if they accept the first-run risk, `DEV_PORTAL_BOOTSTRAP_TOKEN_REQUIRED=0`; keep the defaults on for LAN, VPN, shared workstations and private admin hosts.

The browser UI also treats unauthenticated state as sensitive: before a valid session or local admin token is present, it does not fetch overview/recovery data and clears rendered project names, URLs, ports, services, logs and attention items. The login backdrop is intentionally opaque so stale data is not visible behind the dialog.

Every `POST`, `PUT`, `PATCH` or `DELETE` request also needs either a local portal session with the required role or the admin token fallback.

Local portal users are stored in `.dev-workspace/portal-users.json` by default with `0600` permissions. Admins can create small local accounts with three roles:

- `admin`: configure projects, switch modes, start/stop stacks, start infra and create users.
- `operator`: start, stop and restart projects and infra.
- `viewer`: read-only supervision.

Session cookies are opaque, `HttpOnly`, `SameSite=Strict`, `Priority=High`, local-only by default, and never returned by overview/status APIs. When the portal is reached through HTTPS or a trusted HTTPS reverse proxy, StackDesk also marks the cookie `Secure`.

Failed login/bootstrap attempts and invalid admin-token attempts are rate-limited in memory. The defaults are intentionally conservative for a local/private admin surface and can be tuned with `DEV_PORTAL_LOGIN_RATE_LIMIT_MAX`, `DEV_PORTAL_TOKEN_RATE_LIMIT_MAX` and `DEV_PORTAL_AUTH_RATE_LIMIT_WINDOW_MS`. If StackDesk is behind a trusted reverse proxy and you need per-client rate limiting from forwarded IPs, set `DEV_PORTAL_TRUST_PROXY=1`.

Passwords are hashed with per-user salts; password hashes are not exposed through API responses.

`DEV_PORTAL_READ_ONLY=1` blocks portal writes, including first-admin bootstrap, project changes, user creation and recovery execution. Use it for shared dashboards where the portal should observe but not mutate local Docker state.

The portal sends restrictive browser security headers by default: a self-only Content Security Policy, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, cross-origin isolation/resource policy headers and a locked-down Permissions Policy.

The write token remains as an emergency/admin automation fallback.

Token sources:

- `DEV_PORTAL_WRITE_TOKEN`, if set.
- `DEV_PORTAL_WRITE_TOKEN_FILE`, if set, pointing to a local token file.
- `.dev-workspace/portal-write-token`, generated automatically with `0600` permissions when no explicit token source is provided.

Accepted headers:

- `Authorization: Bearer <token>`
- `X-StackDesk-Write-Token: <token>`

The browser dashboard stores the emergency token only in `sessionStorage` after the local token prompt. The token value is not returned by `/api/overview`, `/api/system`, events or logs. Portal metadata may include the token file path so local operators can find the generated credential.

## Audit Log

Portal events are kept in memory for the live dashboard and appended to `.dev-workspace/portal-audit.jsonl` by default. Set `DEV_PORTAL_AUDIT_LOG_FILE` to move it. The log uses the same event sanitizer as the UI, so secret-bearing keys such as password, token, secret and authorization are removed before persistence. On POSIX filesystems StackDesk writes the audit log as `0600`.

## AI Provider Privacy

`devctl ai analyze` and the portal scan assistant use the local rule engine by default. No network call is made in the default mode.

OpenAI support is opt-in through `--provider openai` in the CLI/MCP flow or `STACKDESK_AI_PROVIDER=openai` for trusted local automation. The portal HTTP scan assistant stays local-only even if a query asks for `provider=openai`, so read-only dashboard access cannot trigger remote spend or project env-key reads. OpenAI mode sends only a redacted context pack with scan signals, detected services/ports, script metadata and local findings. StackDesk does not send `.env` contents, source files, full project paths or API keys to the provider.

Reading `OPENAI_API_KEY` from the scanned project's `.env` is disabled by default. Enable it only for trusted local projects with `--allow-project-env-key` or `STACKDESK_AI_USE_PROJECT_ENV=1`; the portal HTTP scan endpoint ignores `allowProjectEnvKey`.
