#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)

if [ "${1:-}" = "--help" ] || [ "${1:-}" = "-h" ]; then
  exec node "$SCRIPT_DIR/scripts/uninstall-wizard.mjs" --help
fi

if ! command -v node >/dev/null 2>&1; then
  cat >&2 <<'EOF'
Node.js was not found.

StackDesk needs Node.js to run the guided uninstaller. You can still stop
services manually from the repository:

  make down
  sh scripts/uninstall-local.sh
EOF
  exit 2
fi

exec node "$SCRIPT_DIR/scripts/uninstall-wizard.mjs" "$@"
