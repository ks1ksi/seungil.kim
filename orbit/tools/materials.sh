#!/usr/bin/env bash
# Encode each tier directly from the C++ baker's lossless master.
set -euo pipefail
src=${1:?Pass the baker output directory}
encode() {
  local master="$1" name="$2" width="$3" height="$4" quality="$5"
  cwebp -quiet -noalpha -mt -m 5 -sharp_yuv -resize "$width" "$height" -q "$quality" \
    "$src/$master-source.pam" -o "$src/$name.webp"
}
planet() {
  local name="$1"
  encode "$name" "$name-small" 1024 512 84
  encode "$name" "$name" 2048 1024 89
  encode "$name" "$name-detail" 4096 2048 86
}
# Bound simultaneous 4K encoders and wait for every writer before cleanup.
jobs=$(node -p 'Math.min(4, require("os").availableParallelism(), Math.max(1, parseInt(process.env.ORBIT_JOBS ?? "4", 10) || 1))')
pids=()
finish() {
  local pid status=0
  for pid in "${pids[@]}"; do wait "$pid" || status=1; done
  pids=()
  return "$status"
}
for name in caelum ember pelagos vesper; do
  planet "$name" &
  pids+=("$!")
  if (( ${#pids[@]} == jobs )); then finish; fi
done
if (( ${#pids[@]} )); then finish; fi
encode sky deep-sky 2880 1800 86
