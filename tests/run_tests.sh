#!/bin/sh
# Run the Python native (Flet) test suite.
# Uses the /tmp/flet-venv venv when present, else the system python3.
# Usage: sh tests/run_tests.sh [-q]
set -e
cd "$(dirname "$0")/.."
if [ -x /tmp/flet-venv/bin/python ]; then
  PY=/tmp/flet-venv/bin/python
else
  PY=python3
fi
if ! "$PY" -m pytest --version >/dev/null 2>&1; then
  echo "pytest is not installed for $PY - install it first: $PY -m pip install pytest"
  exit 1
fi
"$PY" -m pytest tests/ -q -p no:cacheprovider "$@"
