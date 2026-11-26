#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
node_dir="$(dirname "$(realpath "$(command -v node)")")"
cd "$root"
docker run --rm   --env APPIMAGE_EXTRACT_AND_RUN=1   --env HOST_UID="$(id -u)" --env HOST_GID="$(id -g)"   --volume "$root:/repo"   --volume "$node_dir:/host-node:ro"   --workdir /repo   ubuntu:22.04 bash -euc '
    trap "chown -R $HOST_UID:$HOST_GID /repo/.packaging" EXIT
    export DEBIAN_FRONTEND=noninteractive
    apt-get update
    apt-get install -y --no-install-recommends build-essential ca-certificates curl file libfuse2       libgtk-3-dev libwebkit2gtk-4.0-dev libayatana-appindicator3-dev librsvg2-dev libssl-dev       patchelf pkg-config xdg-utils
    curl --proto "=https" --tlsv1.2 -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal
    export PATH="/host-node:$HOME/.cargo/bin:$PATH"
    node scripts/packaging/tauri.mjs
  '
