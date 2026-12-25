#!/bin/sh
# Usage: render.sh NAME WIDTH SAMPLES   -> captures/NAME.jpg
cd "$(dirname "$0")" || exit 1
"${BLENDER:-$HOME/.local/opt/blender-5.3.1-linux-x64/blender}" -b --factory-startup -P scene.py -- "../captures/$1.png" "$2" "$3" 2>&1 | grep -E 'Error|Traceback|line [0-9]|Saved'
python3 post.py "../captures/$1.png" "../captures/$1.jpg"
