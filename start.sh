#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
PY="$(command -v python3 || command -v python)"
if [ -z "$PY" ]; then
  echo "[ERROR] Python 3 is not installed. You can still open index.html directly in your browser!"
  exit 1
fi
if ! "$PY" -c "import pymupdf" >/dev/null 2>&1; then
  echo "[Squirrel.pdf] Installing dependencies from requirements.txt..."
  "$PY" -m pip install -r requirements.txt
fi
echo "[Squirrel.pdf] Starting Squirrel.pdf local server..."
exec "$PY" server.py "$@"
