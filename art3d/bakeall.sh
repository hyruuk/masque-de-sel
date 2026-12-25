#!/bin/sh
# Bakes the map plate and every sprite. Two Blender processes at a time.
cd "$(dirname "$0")" || exit 1
B="${BLENDER:-$HOME/.local/opt/blender-5.3.1-linux-x64/blender}"; O=../captures/bake; mkdir -p "$O"
run() { "$B" -b --factory-startup -P bake.py -- "$O" "$1" 2>&1 | grep -E 'Error|Traceback|line [0-9]|BAKED'; }
PLATE=1 "$B" -b --factory-startup -P scene.py -- ../captures/plate.png 3224 20 2>&1 | grep -E 'Error|Traceback|line [0-9]|Saved'
run nef,condenseur,saline,dortoir,phare
run mort-red,mort-teal,epave-teal,carene-red,carene-teal
run ossuaire-red,skiff-red,racleuse-red
for v in 0 1 2; do "$B" -b --factory-startup -P fx.py -- "$O" $v 2>&1 | grep -E 'Error|Traceback|line [0-9]|BAKED'; done
run pelerin-red,harponneur-red & run pelerin-teal,harponneur-teal; wait
