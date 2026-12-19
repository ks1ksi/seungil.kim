#!/usr/bin/env bash
# Match the 66% horizontal focal point in the portrait CSS crop.
set -euo pipefail
src=${1:-dist/assets/hd/deep-sky.webp}
cwebp -quiet -crop 1108 0 1200 1800 -resize 960 1440 -q 86 -m 6 "$src" -o dist/assets/sky-phone.webp
# Encode the 10-bit version from the same pixels before lossy compression.
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
encode_phone_sky() {
  local name=$1 width=$2 height=$3
  cwebp -quiet -lossless -crop 1108 0 1200 1800 -resize "$width" "$height" "$src" -o "$work/phone.webp"
  # Preserve dark detail with full range. Tag both the AV1 stream and AVIF
  # container with the sRGB primaries/transfer and the actual YUV matrix.
  ffmpeg -nostdin -hide_banner -loglevel error -y -i "$work/phone.webp" \
    -vf 'scale=in_range=full:out_range=full:out_color_matrix=bt601,format=yuv420p10le' \
    -frames:v 1 -c:v libsvtav1 -crf 21 -preset 3 \
    -svtav1-params 'lp=2:still-picture=1:color-primaries=1:transfer-characteristics=13:matrix-coefficients=6:color-range=1' \
    -colorspace smpte170m -color_primaries bt709 -color_trc iec61966-2-1 -color_range pc \
    "dist/assets/sky-$name.avif"
}
encode_phone_sky phone 960 1440
encode_phone_sky compact 864 1296
cwebp -quiet -crop 950 0 1440 1800 -resize 1152 1440 -q 86 -m 5 "$src" -o dist/assets/sky-portrait.webp
cwebp -quiet -resize 1600 1000 -q 85 -m 5 "$src" -o dist/assets/sky-medium.webp
cwebp -quiet -resize 800 500 -q 72 -m 5 "$src" -o dist/assets/sky-lite.webp
cwebp -quiet -resize 400 250 -q 63 "$src" -o source/preview/sky.webp
