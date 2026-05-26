#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
DEVCTL="$SCRIPT_DIR/devctl"

MODE=""
PROJECT_PATH=""
WORKSPACE=""
YES=0
DRY_RUN=0
OPEN_PORTAL=0

usage() {
  cat <<'EOF'
StackDesk quick start

Usage:
  ./start.sh [options]

Options:
  --workspace PATH       Managed workspace root. Defaults to the project parent when --project is used.
  --project PATH         Compose project folder to scan, preview, onboard and start.
  --mode MODE            traefik, traefik-https, localhost or portal.
  --yes, -y              Accept safe prompts and apply the project onboarding plan.
  --dry-run              Show installer and onboarding plans without writing or starting.
  --open                 Open the portal URL after the start flow.
  --portal-only          Alias for --mode portal.
  --help, -h             Show this help.

Examples:
  ./start.sh
  ./start.sh --project /path/to/app --mode traefik
  ./start.sh --project /path/to/app --mode localhost --yes
  ./start.sh --workspace /path/to/workspace --mode portal
EOF
}

fail() {
  printf '%s\n' "$*" >&2
  exit 2
}

is_tty() {
  [ -t 0 ] && [ -t 1 ]
}

resolve_dir() {
  target=$1
  [ -d "$target" ] || return 1
  CDPATH= cd -- "$target" && pwd -P
}

parent_dir() {
  target=$1
  parent=$(dirname -- "$target")
  CDPATH= cd -- "$parent" && pwd -P
}

resolve_workspace() {
  target=$1
  case "$target" in
    /*) printf '%s\n' "$target" ;;
    *)
      parent=$(dirname -- "$target")
      base=$(basename -- "$target")
      if parent_abs=$(CDPATH= cd -- "$parent" 2>/dev/null && pwd -P); then
        printf '%s/%s\n' "$parent_abs" "$base"
      else
        printf '%s/%s\n' "$(pwd -P)" "$target"
      fi
      ;;
  esac
}

normalize_mode() {
  case "$1" in
    ""|traefik|http|traefik-http) printf '%s\n' "traefik" ;;
    https|traefik-https) printf '%s\n' "traefik-https" ;;
    localhost|local) printf '%s\n' "localhost" ;;
    portal|portal-only|none) printf '%s\n' "portal" ;;
    *) fail "Unsupported mode: $1. Use traefik, traefik-https, localhost or portal." ;;
  esac
}

prompt_mode() {
  if [ -n "$MODE" ]; then
    normalize_mode "$MODE"
    return
  fi

  if ! is_tty; then
    printf '%s\n' "traefik"
    return
  fi

  cat <<'EOF'

Choose how StackDesk should start:
  1) Traefik .test routing (recommended)
  2) Traefik HTTPS .test routing
  3) Localhost ports
  4) Portal only
EOF
  printf 'Mode [1]: '
  IFS= read -r answer || answer=""
  case "$answer" in
    ""|1) printf '%s\n' "traefik" ;;
    2) printf '%s\n' "traefik-https" ;;
    3) printf '%s\n' "localhost" ;;
    4) printf '%s\n' "portal" ;;
    *) normalize_mode "$answer" ;;
  esac
}

confirm() {
  question=$1
  if [ "$YES" -eq 1 ]; then
    return 0
  fi
  if ! is_tty; then
    return 1
  fi
  printf '%s [y/N] ' "$question"
  IFS= read -r answer || answer=""
  case "$answer" in
    y|Y|yes|YES|s|S|si|SI|sí|SÍ) return 0 ;;
    *) return 1 ;;
  esac
}

run_install() {
  set -- "$SCRIPT_DIR/scripts/install.sh"
  if [ -n "$WORKSPACE" ]; then
    set -- "$@" --workspace "$WORKSPACE"
  fi
  if [ "$DRY_RUN" -eq 1 ]; then
    set -- "$@" --dry-run
  fi
  if [ "$YES" -eq 1 ]; then
    set -- "$@" --yes
  fi
  if [ "$START_MODE" = "localhost" ] || [ "$START_MODE" = "portal" ]; then
    set -- "$@" --no-start
  fi

  sh "$@"
}

run_portal_only_start() {
  if [ "$DRY_RUN" -eq 1 ]; then
    "$DEVCTL" portal-up --dry-run --json
  else
    "$DEVCTL" portal-up
  fi
}

run_project_preview() {
  mode=$1
  set -- "$DEVCTL" preview "$PROJECT_PATH" --mode "$mode" --start
  if [ "$START_MODE" = "traefik-https" ]; then
    set -- "$@" --https
  fi
  "$@"
}

run_project_onboard() {
  mode=$1
  set -- "$DEVCTL" onboard "$PROJECT_PATH" --mode "$mode" --start
  if [ "$START_MODE" = "traefik-https" ]; then
    set -- "$@" --https
  fi
  "$@"
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --workspace)
      [ "${2:-}" ] || fail "--workspace requires a path."
      WORKSPACE=$2
      shift 2
      ;;
    --workspace=*)
      WORKSPACE=${1#--workspace=}
      shift
      ;;
    --project)
      [ "${2:-}" ] || fail "--project requires a path."
      PROJECT_PATH=$2
      shift 2
      ;;
    --project=*)
      PROJECT_PATH=${1#--project=}
      shift
      ;;
    --mode)
      [ "${2:-}" ] || fail "--mode requires traefik, traefik-https, localhost or portal."
      MODE=$2
      shift 2
      ;;
    --mode=*)
      MODE=${1#--mode=}
      shift
      ;;
    --yes|-y)
      YES=1
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --open)
      OPEN_PORTAL=1
      shift
      ;;
    --portal-only)
      MODE=portal
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      fail "Unknown option: $1. Run ./start.sh --help."
      ;;
  esac
done

START_MODE=$(prompt_mode)
PROJECT_MODE=$START_MODE
if [ "$PROJECT_MODE" = "traefik-https" ]; then
  PROJECT_MODE=traefik
fi

if [ -n "$PROJECT_PATH" ]; then
  PROJECT_PATH=$(resolve_dir "$PROJECT_PATH") || fail "Project folder does not exist: $PROJECT_PATH"
  if [ "$START_MODE" = "portal" ]; then
    fail "--mode portal cannot onboard a project. Use --mode traefik, --mode traefik-https or --mode localhost."
  fi
  if [ -z "$WORKSPACE" ]; then
    WORKSPACE=$(parent_dir "$PROJECT_PATH")
  fi
fi

if [ -n "$WORKSPACE" ]; then
  WORKSPACE=$(resolve_workspace "$WORKSPACE")
  export DEV_WORKSPACE_ROOT="$WORKSPACE"
  export DEV_WORKSPACE_STATE_DIR="$WORKSPACE/.dev-workspace"
  export DEV_WORKSPACE_SOURCE="$WORKSPACE"
  export STACKDESK_SOURCE="$SCRIPT_DIR"
fi

cat <<EOF

StackDesk quick start
  mode:      $START_MODE
  workspace: ${WORKSPACE:-existing local config or repository}
  project:   ${PROJECT_PATH:-none}

EOF

run_install

if [ "$START_MODE" = "localhost" ] || [ "$START_MODE" = "portal" ]; then
  run_portal_only_start
fi

if [ -n "$PROJECT_PATH" ]; then
  printf '\nProject onboarding preview\n'
  run_project_preview "$PROJECT_MODE"

  if [ "$DRY_RUN" -eq 1 ]; then
    cat <<'EOF'

Dry run complete. Nothing was written or started.
EOF
    exit 0
  fi

  if confirm "Apply this onboarding plan and start the project?"; then
    run_project_onboard "$PROJECT_MODE"
  else
    later_extra=""
    if [ "$START_MODE" = "traefik-https" ]; then
      later_extra=" --https"
    fi
    cat <<EOF

Project was not onboarded.
Apply later with:
  ./devctl onboard "$PROJECT_PATH" --mode "$PROJECT_MODE"$later_extra --start
EOF
  fi
fi

PORTAL_URL=${STACKDESK_PORTAL_URL:-http://127.0.0.1:${DEV_PORTAL_PORT:-7777}}

if [ "$DRY_RUN" -eq 1 ]; then
  cat <<'EOF'

Dry run complete. Nothing was written or started.
EOF
else
  cat <<EOF

StackDesk is ready.
  Portal: $PORTAL_URL
  Token:  ./stackdesk token
  Stop:   ./stackdesk down
EOF
fi

if [ "$OPEN_PORTAL" -eq 1 ] && [ "$DRY_RUN" -eq 0 ]; then
  "$SCRIPT_DIR/stackdesk" open || true
fi
