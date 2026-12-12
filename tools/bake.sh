#!/usr/bin/env bash
# Linux only. Needs C++17 with OpenMP, EGL/GLES2, libwebp, cwebp, Node and Playwright Chromium.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v cwebp >/dev/null || { echo 'Install cwebp before regenerating assets.' >&2; exit 1; }
node -e "require.resolve('playwright-core')"
TMPDIR_RENDER="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_RENDER"' EXIT
g++ -std=c++17 -O3 -fopenmp tools/cosmos.cpp -l:libwebp.so.7 -o "$TMPDIR_RENDER/cosmos"
g++ -std=c++17 -O3 tools/poster.cpp -l:libwebp.so.7 -l:libGLESv2.so.2 -l:libEGL.so.1 -o "$TMPDIR_RENDER/stills"
mkdir -p "$TMPDIR_RENDER/dist/assets"
cp dist/planet.frag "$TMPDIR_RENDER/dist/"
(cd "$TMPDIR_RENDER" && ./cosmos && EGL_PLATFORM=surfaceless ./stills)
# Keep the checked-in artwork intact if any downstream step fails.
STAGE="$TMPDIR_RENDER/site"
mkdir "$STAGE"
cp -R tools dist source "$STAGE/"
export NODE_PATH="$PWD/node_modules${NODE_PATH:+:$NODE_PATH}"
(
  cd "$STAGE"
  bash tools/optimize.sh "$TMPDIR_RENDER/dist/assets"
  bash tools/sky.sh
  bash tools/card.sh
  node tools/page.mjs
  node tools/check.mjs
)
cp -R "$STAGE/dist/assets/." dist/assets/
cp "$STAGE/source/preview/"*.webp source/preview/
cp "$STAGE/dist/index.html" dist/
