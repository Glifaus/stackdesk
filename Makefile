COMPOSE ?= docker compose
DEV_WORKSPACE_ROOT ?= $(CURDIR)
DEV_WORKSPACE_STATE_DIR ?= $(DEV_WORKSPACE_ROOT)/.dev-workspace
DEV_WORKSPACE_SOURCE ?= $(DEV_WORKSPACE_ROOT)
STACKDESK_SOURCE ?= $(CURDIR)
STACKDESK_IMAGE ?= stackdesk:self-contained
DEMO_WORKSPACE_ROOT ?= $(CURDIR)/examples/sample-workspace
DEV_UID ?= $(shell id -u)
DEV_GID ?= $(shell id -g)
DEV_PORTAL_PORT ?= 7777
STACKDESK_PORTAL_URL ?= http://127.0.0.1:$(DEV_PORTAL_PORT)

export DEV_WORKSPACE_ROOT
export DEV_WORKSPACE_STATE_DIR
export DEV_WORKSPACE_SOURCE
export STACKDESK_SOURCE
export DEV_UID
export DEV_GID
export DEV_PORTAL_PORT

TRAEFIK_PROJECT ?= stackdesk-traefik
TRAEFIK_COMPOSE := _infra/traefik/compose.yaml
PORTAL_PROJECT ?= stackdesk
PORTAL_COMPOSE := dev-portal/compose.yaml

.PHONY: help up down restart infra-up infra-down infra-restart infra-status tls-init tls-trust tls-untrust portal portal-token portal-up portal-down portal-restart portal-status status projects-status demo-init demo-scan demo-preview demo-status dogfood-sample portal-evidence portal-smoke runtime-smoke image-build image-smoke verify verify-urls release-check install-guided uninstall-guided install-rehearsal install-local-smoke install-local uninstall-local

help:
	@echo "StackDesk"
	@echo ""
	@echo "make up            Start Traefik and the containerized portal"
	@echo "make down          Stop the containerized portal and Traefik"
	@echo "make restart       Restart Traefik and the containerized portal"
	@echo "make status        Show infra, portal, and registered project status"
	@echo "make verify        Run the local harness"
	@echo "make portal-evidence Validate portal visual evidence and public assets"
	@echo "make portal-smoke    Start StackDesk and smoke-test the portal HTTP shell"
	@echo "make runtime-smoke   Run the sample workspace runtime dogfood lane"
	@echo "make image-build     Build the self-contained StackDesk image"
	@echo "make image-smoke     Build and smoke-test the self-contained image"
	@echo "make release-check Run the release quality gate"
	@echo "make install-guided Run the safe host installer/preflight wizard"
	@echo "make uninstall-guided Run the safe cleanup wizard"
	@echo "make install-rehearsal Rehearse install/checks from an isolated clean copy"
	@echo "make install-local Install stackdesk and stackdesk-devctl symlinks"
	@echo "make uninstall-local Remove stackdesk and stackdesk-devctl symlinks"
	@echo "make infra-up      Start Traefik"
	@echo "make tls-init      Generate local Traefik certificate config"
	@echo "make tls-trust     Trust the local HTTPS root CA in this OS/user trust store"
	@echo "make tls-untrust   Remove the local HTTPS root CA from this OS/user trust store"
	@echo "make infra-down    Stop Traefik"
	@echo "make portal        Start the portal locally in the foreground"
	@echo "make portal-token  Print the local portal write token path"
	@echo "make portal-up     Start the containerized portal"
	@echo "make portal-down   Stop the containerized portal"
	@echo "make verify-urls   Verify registered project URLs"
	@echo "make demo-init     Initialize the sample workspace"
	@echo "make demo-scan     Scan the sample workspace projects"
	@echo "make demo-preview  Preview onboarding for the sample projects"
	@echo "make dogfood-sample Run the sample workspace Traefik dogfood lane"

up: infra-up portal-up

down: portal-down infra-down

restart: down
	$(MAKE) up

infra-up:
	./devctl infra-up

tls-init:
	./devctl tls init

tls-trust:
	./devctl tls trust

tls-untrust:
	./devctl tls untrust

infra-down:
	$(COMPOSE) -p $(TRAEFIK_PROJECT) -f $(TRAEFIK_COMPOSE) down

infra-restart: infra-down infra-up

infra-status:
	$(COMPOSE) -p $(TRAEFIK_PROJECT) -f $(TRAEFIK_COMPOSE) ps

portal:
	node dev-portal/server.mjs

portal-token:
	@echo "$(DEV_WORKSPACE_ROOT)/.dev-workspace/portal-write-token"

portal-up:
	$(COMPOSE) -p $(PORTAL_PROJECT) -f $(PORTAL_COMPOSE) up -d --build

portal-down:
	$(COMPOSE) -p $(PORTAL_PROJECT) -f $(PORTAL_COMPOSE) down

portal-restart: portal-down portal-up

portal-status:
	$(COMPOSE) -p $(PORTAL_PROJECT) -f $(PORTAL_COMPOSE) ps

status: infra-status portal-status projects-status

projects-status:
	./devctl status

demo-init:
	DEV_WORKSPACE_ROOT="$(DEMO_WORKSPACE_ROOT)" DEV_WORKSPACE_STATE_DIR="$(DEMO_WORKSPACE_ROOT)/.dev-workspace" ./devctl init

demo-scan:
	DEV_WORKSPACE_ROOT="$(DEMO_WORKSPACE_ROOT)" DEV_WORKSPACE_STATE_DIR="$(DEMO_WORKSPACE_ROOT)/.dev-workspace" ./devctl scan hello-web
	DEV_WORKSPACE_ROOT="$(DEMO_WORKSPACE_ROOT)" DEV_WORKSPACE_STATE_DIR="$(DEMO_WORKSPACE_ROOT)/.dev-workspace" ./devctl scan node-health-api

demo-preview:
	DEV_WORKSPACE_ROOT="$(DEMO_WORKSPACE_ROOT)" DEV_WORKSPACE_STATE_DIR="$(DEMO_WORKSPACE_ROOT)/.dev-workspace" ./devctl preview hello-web
	DEV_WORKSPACE_ROOT="$(DEMO_WORKSPACE_ROOT)" DEV_WORKSPACE_STATE_DIR="$(DEMO_WORKSPACE_ROOT)/.dev-workspace" ./devctl preview node-health-api

demo-status:
	DEV_WORKSPACE_ROOT="$(DEMO_WORKSPACE_ROOT)" DEV_WORKSPACE_STATE_DIR="$(DEMO_WORKSPACE_ROOT)/.dev-workspace" ./devctl status

dogfood-sample:
	STACKDESK_PORTAL_URL="$(STACKDESK_PORTAL_URL)" node scripts/dogfood-sample-workspace.mjs

portal-evidence:
	pnpm run portal:evidence

portal-smoke:
	STACKDESK_PORTAL_URL="$(STACKDESK_PORTAL_URL)" STACKDESK_PORTAL_SMOKE_ATTEMPTS="$${STACKDESK_PORTAL_SMOKE_ATTEMPTS:-1}" node scripts/portal-smoke.mjs || \
	  if [ "$(STACKDESK_PORTAL_SMOKE_NO_FALLBACK)" = "1" ]; then exit 1; else $(MAKE) up; fi
	STACKDESK_PORTAL_URL="$(STACKDESK_PORTAL_URL)" node scripts/portal-smoke.mjs

runtime-smoke: portal-smoke
	STACKDESK_DOGFOOD_REQUIRE_PORTAL=1 $(MAKE) dogfood-sample

image-build:
	docker build -t $(STACKDESK_IMAGE) .

image-smoke:
	pnpm run image:smoke

verify:
	pnpm run verify

verify-urls:
	./devctl verify

release-check:
	pnpm run verify
	./devctl doctor
	./devctl preview examples/fixtures/node-api
	./devctl preview examples/fixtures/python-api
	./devctl preview examples/fixtures/go-api
	$(MAKE) demo-preview

install-guided:
	sh scripts/install.sh

uninstall-guided:
	sh uninstall.sh

install-rehearsal:
	pnpm run clean-install:rehearse

install-local-smoke:
	pnpm run install-local:smoke

install-local:
	sh scripts/install-local.sh

uninstall-local:
	sh scripts/uninstall-local.sh
