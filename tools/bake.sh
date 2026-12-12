#!/usr/bin/env bash
# Recreate assets from source on Linux. Compressed assets are already checked in.
set -eu
TMPDIR_RENDER="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_RENDER"' EXIT
g++ -std=c++17 -O3 -fopenmp tools/cosmos.cpp -l:libwebp.so.7 -o "$TMPDIR_RENDER/cosmos"
g++ -std=c++17 -O3 tools/poster.cpp -l:libwebp.so.7 -l:libGLESv2.so.2 -l:libEGL.so.1 -o "$TMPDIR_RENDER/stills"
mkdir -p "$TMPDIR_RENDER/dist/assets"
cp dist/planet.frag "$TMPDIR_RENDER/dist/"
(cd "$TMPDIR_RENDER" && ./cosmos && EGL_PLATFORM=surfaceless ./stills)
cp "$TMPDIR_RENDER/dist/assets/rings.webp" dist/assets
bash tools/optimize.sh "$TMPDIR_RENDER/dist/assets"
bash tools/card.sh
node tools/page.mjs
