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

remove_link() {
  COMMAND_NAME=$1
  SOURCE=$2
  TARGET="$BIN_DIR/$COMMAND_NAME"

  validate_command_name "$COMMAND_NAME"

  if [ ! -e "$TARGET" ] && [ ! -L "$TARGET" ]; then
    echo "No local StackDesk command found at $TARGET"
    return 0
  fi

  if [ ! -L "$TARGET" ]; then
    echo "Refusing to remove $TARGET because it is not a symlink." >&2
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
    echo "Refusing to remove $TARGET because it does not point to $SOURCE." >&2
    exit 1
  fi

  rm "$TARGET"
  echo "Removed $TARGET"
}

if [ "${STACKDESK_COMMAND_NAME:-}" != "" ]; then
  remove_link "$STACKDESK_COMMAND_NAME" "$REPO_DIR/devctl"
else
  remove_link "stackdesk" "$REPO_DIR/stackdesk"
  remove_link "stackdesk-devctl" "$REPO_DIR/devctl"
  remove_link "stackdesk-mcp" "$REPO_DIR/scripts/stackdesk-mcp-server.mjs"
fi

echo "Workspace state is not removed by uninstall-local. Use ./uninstall.sh --remove-state for guided cleanup."
