#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
REPO_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd -P)
BIN_DIR=${STACKDESK_BIN_DIR:-"$HOME/.local/bin"}

validate_command_name() {
  NAME=$1
  case "$NAME" in
    "" | "." | ".." | */* | *[!A-Za-z0-9_.-]*)
      echo "Invalid command name: $NAME" >&2
      echo "Use only letters, numbers, dots, underscores and hyphens." >&2
      exit 1
      ;;
  esac
}

canonical_file_path() {
  FILE_PATH=$1
  FILE_DIR=$(dirname -- "$FILE_PATH")
  FILE_BASE=$(basename -- "$FILE_PATH")
  (CDPATH= cd -- "$FILE_DIR" && printf '%s/%s\n' "$(pwd -P)" "$FILE_BASE")
}

install_link() {
  COMMAND_NAME=$1
  SOURCE=$2
  TARGET="$BIN_DIR/$COMMAND_NAME"

  validate_command_name "$COMMAND_NAME"

  if [ ! -f "$SOURCE" ]; then
    echo "StackDesk command source was not found at $SOURCE" >&2
    exit 1
  fi

  if [ -e "$TARGET" ] || [ -L "$TARGET" ]; then
    if [ ! -L "$TARGET" ]; then
      echo "Refusing to overwrite existing command: $TARGET" >&2
      echo "Set STACKDESK_BIN_DIR to choose another location." >&2
      exit 1
    fi

    CURRENT_TARGET=$(readlink "$TARGET" 2>/dev/null || true)
    case "$CURRENT_TARGET" in
      /*) CURRENT_PATH=$CURRENT_TARGET ;;
      *) CURRENT_PATH="$BIN_DIR/$CURRENT_TARGET" ;;
    esac

    CURRENT_CANONICAL=$(canonical_file_path "$CURRENT_PATH" 2>/dev/null || true)
    SOURCE_CANONICAL=$(canonical_file_path "$SOURCE")

    if [ "$CURRENT_CANONICAL" != "$SOURCE_CANONICAL" ]; then
      echo "Refusing to overwrite existing command: $TARGET" >&2
      echo "Set STACKDESK_BIN_DIR to choose another location." >&2
      exit 1
    fi
  fi

  ln -sfn "$SOURCE" "$TARGET"
  echo "Installed $COMMAND_NAME -> $SOURCE"
}

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js was not found. Install Node.js >=22.13 before installing StackDesk." >&2
  exit 1
fi

NODE_VERSION=$(node -p "process.versions.node" 2>/dev/null || echo 0.0.0)
case "$NODE_VERSION" in
  "" | *[!0-9.]*)
    echo "Could not determine Node.js version. Install Node.js >=22.13." >&2
    exit 1
    ;;
esac

if ! node -e "const [major, minor] = process.versions.node.split('.').map(Number); process.exit(major > 22 || (major === 22 && minor >= 13) ? 0 : 1)" >/dev/null 2>&1; then
  echo "Node.js >=22.13 is required. Current version: $NODE_VERSION" >&2
  exit 1
fi

if [ ! -d "$REPO_DIR/node_modules/yaml" ]; then
  echo "StackDesk dependencies are not installed." >&2
  echo "Run: cd \"$REPO_DIR\" && pnpm install --frozen-lockfile" >&2
  exit 1
fi

mkdir -p "$BIN_DIR"

if [ ! -w "$BIN_DIR" ]; then
  echo "Cannot write to $BIN_DIR." >&2
  echo "Choose a user-writable directory with STACKDESK_BIN_DIR." >&2
  exit 1
fi

if [ "${STACKDESK_COMMAND_NAME:-}" != "" ]; then
  install_link "$STACKDESK_COMMAND_NAME" "$REPO_DIR/devctl"
else
  install_link "stackdesk" "$REPO_DIR/stackdesk"
  install_link "stackdesk-devctl" "$REPO_DIR/devctl"
  install_link "stackdesk-mcp" "$REPO_DIR/scripts/stackdesk-mcp-server.mjs"
fi

echo "Make sure $BIN_DIR is in your PATH."
