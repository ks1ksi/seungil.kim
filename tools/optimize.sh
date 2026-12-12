#!/usr/bin/env bash
# Keep all the artist-quality maps intact. Only the in-page first frame is compact.
set -euo pipefail
SRC=$1
STILLS=${2:-$1}
DEST=dist/assets/hd
mkdir -p "$DEST" source/preview
export MAGICK_THREAD_LIMIT=2
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
g++ -std=c++17 -O3 tools/alpha.cpp -o "$TMP/alpha"
cp "$SRC"/{deep-sky,satellite}.webp "$DEST/"
convert "$SRC/deep-sky.webp" -resize 400x250 -strip -quality 63 source/preview/sky.webp
workers=()
for p in caelum pelagos vesper ember; do
  {
    case "$p" in
      caelum) dim=540x336;;
      vesper) dim=450x288;;
      *) dim=282x282;;
    esac
    cp "$SRC/$p.webp" "$SRC/$p-thumb.webp" "$DEST/"
    convert "$STILLS/$p-still.webp" -resize '1740x1230>' -quality 89 "$DEST/$p-cover.webp"
    convert "$STILLS/$p-still.webp" -resize "$dim!" -depth 8 rgba:- | "$TMP/alpha" 24 | \
      convert -size "$dim" -depth 8 rgba:- -strip -quality 71 -define webp:method=5 "source/preview/$p.webp"
  } &
  workers+=($!)
done
for pid in "${workers[@]}"; do wait "$pid"; done
