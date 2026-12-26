"""Prepares the recorded music: cuts the silence at both ends, matches loudness, writes public/audio/<name>.m4a.
Usage: disques.py [name...]   sources: docs/ecoute/musique/<name>.mp3 (made with ElevenLabs, see CREDITS.md)"""
import os, subprocess, sys, json, re
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = f'{ROOT}/docs/ecoute/musique'
# Seconds kept from the source, loudness in LUFS. The background of the dialogues stays under the voices.
CUT = {'titre': (.6, 133, -18), 'briefing': (3.6, 115, -24), 'mechants': (.6, 88, -22), 'calme-1': (12.5, 81.5, -20.5), 'calme-2': (4, 100.5, -20.5), 'calme-3': (4.5, 141, -20.5),
       'tension': (4.5, 112, -20), 'bataille-1': (6.5, 77, -17), 'bataille-2': (0, 125.5, -17), 'bataille-3': (0, 114.5, -17), 'victoire': (0, 45, -17.5), 'defaite': (.2, 43, -18.5)}
def make(name):
    a, b, lufs = CUT[name]; out = 2.5; cut = f'atrim={a}:{b},asetpts=PTS-STARTPTS,afade=t=in:d=0.25,afade=t=out:st={b - a - out}:d={out}'
    see = subprocess.run(['ffmpeg', '-hide_banner', '-i', f'{SRC}/{name}.mp3', '-af', f'{cut},loudnorm=I={lufs}:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
    was = float(json.loads(re.search(r'\{[^{}]*\}\s*$', see).group(0))['input_i']); gain = lufs - was
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{SRC}/{name}.mp3', '-map', '0:a', '-map_metadata', '-1', '-af', f'{cut},volume={gain:.2f}dB,alimiter=limit=0.89:level=0', '-ar', '44100', '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart', f'{ROOT}/public/audio/{name}.m4a'], check=True)
    return f'{name:11s} {b - a:6.1f} s  {was:6.1f} -> {lufs} LUFS  {os.path.getsize(f"{ROOT}/public/audio/{name}.m4a") // 1024} kB'
if __name__ == '__main__':
    with ThreadPoolExecutor(6) as p: print(*p.map(make, sys.argv[1:] or CUT), sep='\n')
