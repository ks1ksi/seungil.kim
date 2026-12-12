#!/usr/bin/env bash
# The renderer generates covers, thumbnails and previews directly at target size.
set -euo pipefail
SRC=${1:?Pass the material output directory}
STILLS=${2:-$SRC}
DEST=dist/assets/hd
mkdir -p "$DEST" source/preview
cwebp -quiet -resize 400 250 -q 63 "$SRC/deep-sky.webp" -o source/preview/sky.webp
cp "$SRC/rings.webp" dist/assets/
cp "$SRC/deep-sky.webp" "$STILLS/satellite.webp" "$DEST/"
for p in caelum ember pelagos vesper; do
  cp "$SRC/$p.webp" "$STILLS/$p-cover.webp" "$STILLS/$p-thumb.webp" "$DEST/"
  cp "$STILLS/$p-preview.webp" "source/preview/$p.webp"
done
