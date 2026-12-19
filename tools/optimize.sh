#!/usr/bin/env bash
# The renderer generates covers, thumbnails and previews directly at target size.
set -euo pipefail
src=${1:?Pass the material output directory}
stills=${2:-$src}
mkdir -p dist/assets/{hd,small,detail} source/preview
cp "$src/rings.webp" dist/assets/
cp "$src/deep-sky.webp" "$stills/satellite.webp" dist/assets/hd/
for p in caelum ember pelagos vesper; do
  cp "$src/$p.webp" "$stills/$p-cover.webp" "$stills/$p-thumb.webp" dist/assets/hd/
  cp "$src/$p-small.webp" "dist/assets/small/$p.webp"
  cp "$stills/$p-thumb-small.webp" "dist/assets/small/$p-thumb.webp"
  cp "$stills/$p-cover-small.webp" "dist/assets/small/$p-cover.webp"
  cp "$src/$p-detail.webp" "dist/assets/detail/$p.webp"
  cp "$stills/$p-preview.webp" "source/preview/$p.webp"
done
bash tools/sky.sh "$src/sky-source.pam"
