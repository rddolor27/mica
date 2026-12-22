#!/bin/sh
# Hook launcher: runs a hook script with the first working Python 3.8+.
# Called from .claude/settings.json as:
#   sh "$CLAUDE_PROJECT_DIR/.claude/hooks/run-hook.sh" <script.py>
# Set HARNESS_PYTHON to force an interpreter (for example "py" on Windows).
dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
script="$dir/$1"
[ $# -gt 0 ] && shift
cache="$dir/../state/python"

if [ -n "$HARNESS_PYTHON" ]; then
  exec "$HARNESS_PYTHON" "$script" "$@"
fi

if [ -f "$cache" ]; then
  py=$(cat "$cache")
  if [ -n "$py" ] && command -v "$py" >/dev/null 2>&1; then
    exec "$py" "$script" "$@"
  fi
fi

for py in python3 python py; do
  if command -v "$py" >/dev/null 2>&1 &&
    "$py" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)' >/dev/null 2>&1; then
    mkdir -p "$dir/../state" 2>/dev/null && printf '%s\n' "$py" >"$cache" 2>/dev/null
    exec "$py" "$script" "$@"
  fi
done

echo "Hooks: no Python 3.8+ found (tried python3, python, py), so the guard is OFF. Install Python or set HARNESS_PYTHON (see .claude/README.md)." >&2
exit 1
