#!/usr/bin/env bash
# Optional artwork rebuild on macOS or Linux. Serve the committed dist/ as-is.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v cwebp >/dev/null || { echo 'Install libwebp and cwebp first.' >&2; exit 1; }
if ! ffmpeg -hide_banner -encoders 2>/dev/null | grep -F libsvtav1 >/dev/null; then
  echo 'Install FFmpeg with the libsvtav1 encoder to rebuild the phone sky.' >&2
  exit 1
fi
node -e "require.resolve('playwright-core');require.resolve('esbuild')"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
assets="$work/dist/assets"
stage="$work/site"
mkdir -p "$assets" "$stage"

# Homebrew libraries on Apple Silicon are outside the default linker path.
prefix=${WEBP_PREFIX:-}
if [[ -z "$prefix" ]] && command -v brew >/dev/null; then
  prefix="$(brew --prefix webp)"
fi
flags=(-std=c++17 -O3 -ffp-contract=off -pthread)
if [[ -n "$prefix" ]]; then flags+=("-I$prefix/include" "-L$prefix/lib"); fi
"${CXX:-c++}" "${flags[@]}" tools/cosmos.cpp -lwebp -o "$work/cosmos"
(cd "$work" && ./cosmos)
bash tools/materials.sh "$assets"
node tools/poster.mjs "$assets"

# Keep the checked-in artwork intact if a downstream step fails.
cp -R tools dist source package.json "$stage/"
ln -s "$PWD/node_modules" "$stage/node_modules"
(
  cd "$stage"
  bash tools/optimize.sh "$assets"
  bash tools/card.sh
  node tools/page.mjs
  node tools/check.mjs
)
cp -R "$stage/dist/assets/." dist/assets/
cp "$stage/source/preview/"*.webp source/preview/
cp "$stage/dist/index.html" "$stage/dist/planet.frag" "$stage/dist/"*.js dist/
