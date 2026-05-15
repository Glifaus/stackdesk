# Competitive Positioning

Dev Workspace Portal should avoid the trap of pitching itself as a replacement for mature local development platforms.

The strongest position is:

> A local development workspace for real Docker Compose projects: Traefik URLs, project state, logs, checks, recipes, demo users and safe commands in one dashboard and CLI.

## Competitive Map

| Tool | What It Does Well | Our Opening |
| --- | --- | --- |
| DDEV | Mature Docker-based environments for PHP/CMS and Node-adjacent workflows, with Traefik routing and many presets. | Preserve existing Compose projects instead of asking teams to migrate into `.ddev`. |
| Lando | Strong Docker abstraction with recipes, proxying, tooling and per-project config. | Be less invasive: bring your existing Compose files and add project-level visibility. |
| Laravel Herd | Polished Laravel/PHP local experience. | Serve heterogeneous Docker Compose teams, including Laravel Sail but not limited to Laravel. |
| Portainer | Broad infrastructure/container management. | Understand local development projects: URLs, modes, demo users, Mailpit, Vite, onboarding and safe commands. |
| Dockge | Focused Docker Compose stack UI with editing and lifecycle controls. | Differentiate as a developer workspace: Traefik `.test`, recipes, scan confidence, safe preparation, project metadata and onboarding. |
| Docker Desktop | Official Docker GUI and ecosystem. | Add semantic project knowledge and team workflow on top of Docker, not generic container visibility. |

## Differentiation Rules

- Do not market as "better DDEV" or "better Portainer".
- Do not require users to rewrite their project into our format.
- Do not become a raw Compose editor first.
- Make local development semantics first-class: app URL, mail URL, Vite URL, demo users, health, mode, drift.
- Make safety visible: dry-run, backups, command allowlists, no destructive defaults.
- Make adding existing projects the hero flow.

## Product Wedge

Best first wedge:

1. User already has multiple Docker Compose projects.
2. Project URLs and ports are messy.
3. Traefik setup is inconsistent or tribal.
4. The team wants one place to see what is running.
5. They do not want to migrate every project to a new dev framework.

Dev Workspace Portal should win this exact moment.

## Sources

- [DDEV](https://ddev.com/)
- [DDEV architecture](https://docs.ddev.com/en/stable/users/usage/architecture/)
- [Lando introduction](https://docs.lando.dev/getting-started)
- [Laravel Herd](https://herd.laravel.com/)
- [Portainer docs](https://docs.portainer.io/)
- [Dockge GitHub](https://github.com/louislam/dockge)
- [Docker Desktop docs](https://docs.docker.com/desktop/)

