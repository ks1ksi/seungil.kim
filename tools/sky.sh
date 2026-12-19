#!/usr/bin/env bash
# Match the 66% horizontal focal point in the portrait CSS crop.
set -euo pipefail
src=${1:-dist/assets/hd/deep-sky.webp}
cwebp -quiet -crop 1108 0 1200 1800 -resize 960 1440 -q 86 -m 6 "$src" -o dist/assets/sky-phone.webp
cwebp -quiet -crop 950 0 1440 1800 -resize 1152 1440 -q 86 -m 5 "$src" -o dist/assets/sky-portrait.webp
cwebp -quiet -resize 1600 1000 -q 85 -m 5 "$src" -o dist/assets/sky-medium.webp
cwebp -quiet -resize 800 500 -q 72 -m 5 "$src" -o dist/assets/sky-lite.webp
cwebp -quiet -resize 400 250 -q 63 "$src" -o source/preview/sky.webp
