#!/usr/bin/env sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PORT="${PORT:-8080}"

cd "$SCRIPT_DIR"
if ! command -v node >/dev/null 2>&1; then
  echo "未检测到 Node.js，请先安装 Node.js 16 或更高版本。"
  exit 1
fi
exec node "$SCRIPT_DIR/server.js" --root "$SCRIPT_DIR" --port "$PORT"
