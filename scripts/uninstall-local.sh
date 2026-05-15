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

if [ ! -e "$TARGET" ] && [ ! -L "$TARGET" ]; then
  echo "No local StackDesk command found at $TARGET"
  exit 0
fi

if [ ! -L "$TARGET" ]; then
  echo "Refusing to remove $TARGET because it is not a symlink." >&2
  exit 1
fi

canonical_file_path() {
  FILE_PATH=$1
  FILE_DIR=$(dirname -- "$FILE_PATH")
  FILE_BASE=$(basename -- "$FILE_PATH")
  (CDPATH= cd -- "$FILE_DIR" && printf '%s/%s\n' "$(pwd -P)" "$FILE_BASE")
}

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
echo "Workspace state is not removed automatically. Check .dev-workspace in any workspace StackDesk managed."
