#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
REPO_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd -P)
BIN_DIR=${STACKDESK_BIN_DIR:-"$HOME/.local/bin"}
COMMAND_NAME=${STACKDESK_COMMAND_NAME:-stackdesk-devctl}
TARGET="$BIN_DIR/$COMMAND_NAME"
SOURCE="$REPO_DIR/devctl"

case "$COMMAND_NAME" in
  "" | "." | ".." | */* | *[!A-Za-z0-9_.-]*)
    echo "Invalid STACKDESK_COMMAND_NAME: $COMMAND_NAME" >&2
    echo "Use only letters, numbers, dots, underscores and hyphens." >&2
    exit 1
    ;;
esac

if [ ! -f "$SOURCE" ]; then
  echo "StackDesk devctl was not found at $SOURCE" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js was not found. Install Node.js >=22 before installing StackDesk." >&2
  exit 1
fi

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)
case "$NODE_MAJOR" in
  "" | *[!0-9]*)
    echo "Could not determine Node.js version. Install Node.js >=22." >&2
    exit 1
    ;;
esac

if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "Node.js >=22 is required. Current major version: $NODE_MAJOR" >&2
  exit 1
fi

if [ ! -d "$REPO_DIR/node_modules/yaml" ]; then
  echo "StackDesk dependencies are not installed." >&2
  echo "Run: cd \"$REPO_DIR\" && npm ci" >&2
  exit 1
fi

mkdir -p "$BIN_DIR"

if [ ! -w "$BIN_DIR" ]; then
  echo "Cannot write to $BIN_DIR." >&2
  echo "Choose a user-writable directory with STACKDESK_BIN_DIR." >&2
  exit 1
fi

canonical_file_path() {
  FILE_PATH=$1
  FILE_DIR=$(dirname -- "$FILE_PATH")
  FILE_BASE=$(basename -- "$FILE_PATH")
  (CDPATH= cd -- "$FILE_DIR" && printf '%s/%s\n' "$(pwd -P)" "$FILE_BASE")
}

if [ -e "$TARGET" ] || [ -L "$TARGET" ]; then
  if [ ! -L "$TARGET" ]; then
    echo "Refusing to overwrite existing command: $TARGET" >&2
    echo "Set STACKDESK_COMMAND_NAME or STACKDESK_BIN_DIR to choose another location." >&2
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
    echo "Set STACKDESK_COMMAND_NAME or STACKDESK_BIN_DIR to choose another location." >&2
    exit 1
  fi
fi

ln -sfn "$SOURCE" "$TARGET"

echo "Installed $COMMAND_NAME -> $SOURCE"
echo "Make sure $BIN_DIR is in your PATH."
