# UX And Admin Direction

The portal should feel like a compact local/private admin console, not a SaaS product and not a raw Docker helper.

## Product Name Direction

Current name:

- StackDesk / `stackdesk`

Positioning line:

> StackDesk keeps local Compose stacks reachable, visible and safe to operate.

## First-Run Experience

The empty workspace is the real homepage for open-source users.

It should show:

- clear one-line operational purpose
- environment status: Docker, Traefik, DNS, workspace root
- checklist: run doctor, start Traefik, add project, verify URLs
- primary action: Add project
- secondary action: Try sample workspace
- links to quickstart and safety docs

## Workspace Experience

When projects exist, the dashboard should optimize for fast daily use:

- primary project action: Open app
- visible status: running, stopped, partial, misconfigured
- URL chips for app/mail/admin/dev server
- compact service health
- "Attention" inbox for drift, failed URL checks, unhealthy services or DNS problems
- Stop/Restart/Switch behind secondary controls

## Add Project Wizard

Replace raw scan JSON with a five-step wizard:

1. Choose Folder
2. Scan Result
3. Recipe And Mode
4. Preview Changes
5. Start And Verify

The preview step is mandatory for trust. It should show:

- files to create
- files to modify
- backup path
- generated domains
- ports
- warnings
- commands that will run

## States That Need Good Copy

- empty workspace
- Docker unavailable
- Traefik down
- DNS `.test` not resolving
- project outside allowed root
- mode drift
- port collision
- scan uncertain
- missing compose file
- URL check failed
- write locked because another action is running

## README Shape

The public README should open with:

1. name and operational purpose
2. screenshot/GIF
3. why it exists
4. quickstart
5. supported project types
6. safety promise
7. roadmap/contributing

Avoid opening with "early prototype" once the first OSS release branch begins.

## Screenshots Needed

Before public launch:

- empty first run
- dashboard with three fixture projects
- add-project scan result
- preview changes
- verify panel
- project detail/logs
- misconfigured project recovery
