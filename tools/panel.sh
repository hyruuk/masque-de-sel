#!/bin/sh
# Three independent judges on one frame, in neutral folders. Usage: TRIALS=/neutral/dir panel.sh ROUND IMAGE
cd "$(dirname "$0")/.." || exit 1
for j in a b c; do python3 tools/gauntlet.py "$1$j" "$2" >/dev/null; tools/judge.sh "$1$j" </dev/null & done; wait
python3 - "$1" <<'PY'
import json, os, re, sys
T = os.environ['TRIALS']; tot = {}
for j in 'abc':
    v = open(f'{T}/verdict-{sys.argv[1]}{j}.txt').read(); key = json.load(open(f'{T}-keys/{sys.argv[1]}{j}.json'))
    for l, p in key.items():
        m = re.search(rf'^\|[^|\n]*\|[ *]*{l}[ *]*\|(.*)\|\s*$', v, re.M)
        if m: tot.setdefault('OURS' if p.startswith('OURS') else p.split('/')[-1][:-4], []).append(float(re.findall(r'[\d.]+', m[1])[-1]))
for n, s in sorted(tot.items(), key=lambda q: -sum(q[1]) / len(q[1])): print(f'{sum(s)/len(s):.2f}  {n}  {s}')
PY
