#!/usr/bin/env bash
# Compose a static Open Graph card from the same sky, globe and typography.
set -eu
FONTDIR=/usr/share/fonts/truetype/artifacts
convert dist/assets/hd/deep-sky.webp -resize 2400x1260^ -gravity Center -extent 2400x1260 \
  \( dist/assets/hd/caelum-cover.webp -resize 2030x \) -gravity NorthWest -geometry +706+1 -composite \
  \( dist/assets/hd/satellite.webp -resize 92x \) -geometry +1155+207 -composite \
  -font "$FONTDIR/dm-sans/DMSans_400Regular.ttf" -pointsize 171 -kerning -7 -fill '#fafbff' -annotate +164+465 'Seungil Kim' \
  -font "$FONTDIR/dm-mono/DMMono_400Regular.ttf" -pointsize 31 -kerning 5 -fill '#bad9fe' -annotate +170+700 'SOFTWARE ENGINEER' \
  -pointsize 30 -kerning 1 -fill '#bccfe4' -annotate +170+1070 'seungil.kim' \
  -resize 1200x630 -quality 90 dist/assets/orbit.jpg
