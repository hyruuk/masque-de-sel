"""Records the lines of the game with ElevenLabs: public/audio/voix/<key>.m4a and src/audio/voix.json (seconds of each).
Usage: voix.py [--dry] [--only who,who] [--kind select,order]     needs `npx @elevenlabs/cli auth login` once
A line already recorded is never paid for twice; a line whose text has changed is recorded again. Raw takes: docs/ecoute/voix/ (not published)."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW = f'{ROOT}/docs/ecoute/voix'; OUT = f'{ROOT}/public/audio/voix'; INDEX = f'{ROOT}/src/audio/voix.json'
VOICES = json.load(open(f'{ROOT}/tools/voix-id.json')) # who -> voice_id
MOOD = {'rire': '[laughing]', 'echo': '[distant, echoing]', 'peur': '[frightened]', 'colere': '[angry]', 'froid': '[coldly]'}
KIND = {'death': '[dying]', 'annoyed': '[annoyed]', 'attack': '[battle cry]', 'bored': '[idly]'}
def key(who, text):
    h = 0x811c9dc5
    for b in f'{who}|{text}'.encode(): h = (h ^ b) * 0x01000193 & 0xffffffff
    s = ''
    while h: s = '0123456789abcdefghijklmnopqrstuvwxyz'[h % 36] + s; h //= 36
    return s or '0'
def said(l):
    """What the voice reads: capitals would be spelled out, so they become a shout."""
    t, tag = l['text'].replace('\u00a0', ' ').replace('\u202f', ' '), MOOD.get(l['mood']) or KIND.get(l['kind'], '')
    if t.upper() == t and any(c.isalpha() for c in t): t = '. '.join(x[:1] + x[1:].lower() for x in t.split('. ')); tag = '[shouting]'
    return f'{tag} {t}'.strip()
def one(l):
    k = key(l['who'], l['text']); raw, out = f'{RAW}/{k}.mp3', f'{OUT}/{k}.m4a'
    if not os.path.exists(raw):
        r = subprocess.run(['npx', '-y', '@elevenlabs/cli@latest', 'text-to-speech', 'convert', '--voice-id', VOICES[l['who']], '--text', said(l), '--model-id', 'eleven_v4', '--language-code', 'fr', '--output-format', 'mp3_44100_128', '-o', raw + '.part'], capture_output=True, text=True)
        if r.returncode or not os.path.getsize(raw + '.part'): return k, 0, (r.stdout + r.stderr)[-200:]
        os.replace(raw + '.part', raw)
    if not os.path.exists(out) or os.path.getmtime(out) < os.path.getmtime(raw):
        cut = 'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.12,areverse'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', raw, '-map', '0:a', '-map_metadata', '-1', '-af', f'{cut},highpass=f=70,loudnorm=I=-17:TP=-1.5:LRA=9', '-ac', '1', '-ar', '44100', '-c:a', 'aac', '-b:a', '56k', '-movflags', '+faststart', out], check=True)
    return k, round(float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out], capture_output=True, text=True).stdout), 2), ''
if __name__ == '__main__':
    arg = lambda n: sys.argv[sys.argv.index(n) + 1].split(',') if n in sys.argv else None
    for d in (RAW, OUT): os.makedirs(d, exist_ok=True)
    every = json.loads(subprocess.run(['node', f'{ROOT}/tools/repliques.mjs'], capture_output=True, text=True, check=True).stdout)
    todo = [l for l in every if l['who'] in VOICES and (not arg('--only') or l['who'] in arg('--only')) and (not arg('--kind') or l['kind'] in arg('--kind'))]
    new = [l for l in todo if not os.path.exists(f"{RAW}/{key(l['who'], l['text'])}.mp3")]
    print(len(todo), 'lines,', len(new), 'to record,', sum(len(said(l)) for l in new), 'credits; without a voice:', sorted({l['who'] for l in every} - set(VOICES)), flush=True)
    if '--dry' in sys.argv: sys.exit()
    index = json.load(open(INDEX)); bad = 0
    if new: one(new[0]) # alone: four at once would renew an old sign-in together, and lose it
    with ThreadPoolExecutor(4) as p:
        for i, (k, sec, err) in enumerate(p.map(one, todo)):
            if err: bad += 1; print('failed', k, err, flush=True)
            else: index[k] = sec
            if i % 25 == 24: print(i + 1, flush=True)
            if bad > 5: print('too many failures, stopping'); p.shutdown(cancel_futures=True); break
    live = {key(l['who'], l['text']) for l in every}; index = {k: v for k, v in sorted(index.items()) if k in live}
    for f in os.listdir(OUT):
        if f[:-4] not in index: os.remove(f'{OUT}/{f}') # its text is gone from the game; the raw take stays
    json.dump(index, open(INDEX, 'w'), separators=(',', ':')); print(len(index), 'recorded')
