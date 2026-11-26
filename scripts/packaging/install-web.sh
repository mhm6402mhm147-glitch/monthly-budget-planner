#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
npm --prefix app install --no-audit --no-fund
if [[ ! -f app/node_modules/@tauri-apps/cli/package.json && ! -f node_modules/@tauri-apps/cli/package.json ]]; then
  if [[ -f package.json ]] && node -e '
    const pkg = require("./package.json");
    process.exit(pkg.dependencies?.["@tauri-apps/cli"] || pkg.devDependencies?.["@tauri-apps/cli"] ? 0 : 1);
  '; then
    npm install --no-audit --no-fund
  else
    cli_major="$(node scripts/packaging/tauri-major.mjs)"
    npm --prefix .packaging/tools install --no-save --package-lock=false --no-audit --no-fund "@tauri-apps/cli@$cli_major"
  fi
fi
