#!/bin/sh
# Bakes every sprite that is not in captures/bake yet, in priority order. Holds the shared Blender lock at most 3 minutes at a time.
# Usage: bakeall.sh [NAMES]   To redo a set, move its folder away first.
cd "$(dirname "$0")" || exit 1
B="${BLENDER:-$HOME/.local/opt/blender-5.3.1-linux-x64/blender}"; O=../captures/bake; mkdir -p "$O"; L="${LOCK:-/tmp/claude-1000/s/030824923389/scratchpad/blender.lock}"
ALL=nef-red,condenseur-red,saline-red,dortoir-red,phare-red,chantier-red,forge-red,reliquaire-red,nef-teal,condenseur-teal,saline-teal,dortoir-teal,phare-teal,chantier-teal,forge-teal,reliquaire-teal
ALL=$ALL,brulesel-red,corne-red,bombarde-red,bombarde-ancre-red,goeland-red,fossoyeuse-red,veuve-red,penitent-red,skiff-red,racleuse-red,carene-red,ossuaire-red
ALL=$ALL,epave-leger,epave-lourd,epave-colosse,ruine-petite,ruine-grande,mort-red,mort-teal,pelerin-red,harponneur-red,pelerin-teal,harponneur-teal,carene-teal
until flock "$L" "$B" -b --factory-startup -P bake.py -- "$O" "${1:-$ALL}" > /tmp/claude-1000/s/030824923389/scratchpad/modeles/last.log 2>&1; do
  grep -E 'Error|Traceback|line [0-9]|BAKED|PAUSED' /tmp/claude-1000/s/030824923389/scratchpad/modeles/last.log
  grep -q PAUSED /tmp/claude-1000/s/030824923389/scratchpad/modeles/last.log || exit 1; sleep 2
done
grep -E 'Error|Traceback|line [0-9]|BAKED' /tmp/claude-1000/s/030824923389/scratchpad/modeles/last.log
for v in 0 1 2; do [ -f "$O/burst-$v/17-00.png" ] || flock "$L" "$B" -b --factory-startup -P fx.py -- "$O" $v 2>&1 | grep -E 'Error|Traceback|BAKED'; done
