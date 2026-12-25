#!/bin/sh
# Bakes every sprite that is not in captures/bake yet, in priority order. Holds the shared Blender lock at most 3 minutes at a time.
# Usage: bakeall.sh [NAMES]   To redo a set, move its folder away first.
cd "$(dirname "$0")" || exit 1
B="${BLENDER:-$HOME/.local/opt/blender-5.3.1-linux-x64/blender}"; O=../captures/bake; mkdir -p "$O"; L="${LOCK:-/tmp/claude-1000/s/030824923389/scratchpad/blender.lock}"
ALL=
for b in nef dortoir saline forge chantier phare condenseur reliquaire; do ALL=$ALL$b-red,$b-teal,; done
ALL=${ALL}ruine-petite,ruine-grande,epave-lourd,epave-leger,epave-colosse,carene-red,carene-teal,pelerin-red,pelerin-teal,harponneur-red,harponneur-teal
ALL=$ALL,ossuaire-red,racleuse-red,bombarde-red,brulesel-red,corne-red,skiff-red,bombarde-ancre-red,mort-red,mort-teal,goeland-red,fossoyeuse-red,veuve-red,penitent-red
until flock "$L" "$B" -b --factory-startup -P bake.py -- "$O" "${1:-$ALL}" > /tmp/claude-1000/s/030824923389/scratchpad/modeles/last.log 2>&1; do
  grep -E 'Error|Traceback|line [0-9]|BAKED|PAUSED' /tmp/claude-1000/s/030824923389/scratchpad/modeles/last.log
  grep -q PAUSED /tmp/claude-1000/s/030824923389/scratchpad/modeles/last.log || exit 1; sleep 2
done
grep -E 'Error|Traceback|line [0-9]|BAKED' /tmp/claude-1000/s/030824923389/scratchpad/modeles/last.log
for v in 0 1 2; do [ -f "$O/burst-$v/17-00.png" ] || flock "$L" "$B" -b --factory-startup -P fx.py -- "$O" $v 2>&1 | grep -E 'Error|Traceback|BAKED'; done
