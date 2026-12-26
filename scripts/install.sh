#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
REPO_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd -P)
MIN_NODE_VERSION="22.13.0"

usage() {
  cat <<'EOF'
StackDesk guided installer

Usage:
  ./install.sh [options]

Options:
  --dry-run          Show the environment report and planned actions only.
  --non-interactive  Do not prompt. Useful for CI or support reports.
  -y, --yes          Accept safe prompts automatically.
  --no-start         Do not start Traefik or the portal.
  --trust-local-cert Offer to install StackDesk's local HTTPS root CA in the OS trust store.
  --json            Print a machine-readable report.
  --workspace PATH   Workspace root StackDesk should manage. Saved locally in .stackdesk.env.
  --no-open-docker   Do not offer to open Docker Desktop or OrbStack.
  --strict          Exit non-zero when required checks are not ready.
  -h, --help         Show this help.
EOF
}

if [ "${1:-}" = "--help" ] || [ "${1:-}" = "-h" ]; then
  usage
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  cat >&2 <<EOF
Node.js was not found.

StackDesk needs Node.js >= $MIN_NODE_VERSION before the guided installer can run.

macOS:
  brew install node

Linux server:
  Install Node.js >= $MIN_NODE_VERSION from your OS packages, NodeSource, fnm, mise or asdf.

Then rerun:
  ./install.sh
EOF
  exit 2
fi

if ! node -e "const [major, minor, patch] = process.versions.node.split('.').map(Number); process.exit(major > 22 || (major === 22 && (minor > 13 || (minor === 13 && patch >= 0))) ? 0 : 1)" >/dev/null 2>&1; then
  NODE_VERSION=$(node -p "process.versions.node" 2>/dev/null || echo unknown)
  cat >&2 <<EOF
Node.js >= $MIN_NODE_VERSION is required. Current version: $NODE_VERSION

Upgrade Node.js, then rerun:
  ./install.sh
EOF
  exit 2
fi

exec node "$REPO_DIR/scripts/install-wizard.mjs" "$@"
