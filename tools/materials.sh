#!/usr/bin/env bash
# Encode each tier directly from the C++ baker's lossless master.
set -euo pipefail
src=${1:?Pass the baker output directory}
encode() {
  local master="$1" name="$2" width="$3" height="$4" quality="$5"
  cwebp -quiet -noalpha -mt -m 5 -sharp_yuv -resize "$width" "$height" -q "$quality" \
    "$src/$master-source.webp" -o "$src/$name.webp"
}
for name in caelum ember pelagos vesper; do
  encode "$name" "$name-small" 1024 512 84
  encode "$name" "$name" 2048 1024 89
  encode "$name" "$name-detail" 4096 2048 86
done
encode sky deep-sky 2880 1800 86
