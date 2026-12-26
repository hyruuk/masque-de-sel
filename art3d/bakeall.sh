#!/bin/sh
# Bakes the sets given (comma separated) that are not in captures/anim yet, in that order. Gives the shared Blender lock back every 3 minutes.
# Usage: bakeall.sh NAMES   To redo a set, move its folder away first. Then tools/atlas.py packs what is complete.
cd "$(dirname "$0")" || exit 1
B="${BLENDER:-$HOME/.local/opt/blender-5.3.1-linux-x64/blender}"; O=${OUT:-../captures/anim}; mkdir -p "$O"; L="${LOCK:-/tmp/claude-1000/s/030824923389/scratchpad/blender.lock}"; G=${LOG:-/tmp/bake.$$}
until flock "$L" nice -n 19 taskset -c 6-11,18-23 "$B" -b --factory-startup -P bake.py -- "$O" "$1" > "$G.last" 2>&1; do
  grep -E '^[A-Za-z]*Error|Traceback|PAUSED' "$G.last" >> "$G"; date >> "$G"
  grep -q PAUSED "$G.last" || exit 1; sleep 2
done
grep -E '^[A-Za-z]*Error|Traceback|BAKED' "$G.last" >> "$G"; echo FINI >> "$G"
