"""Longer pauses inside a lesson's lines (timing review, Dec 29): a line that names two or three taps leaves no time to
see the menu the first one opens. A line may ask for quiet after a word: "pause": [["three dots", 0.8]]. The words, the
voice and the speed don't change; the quiet goes in at the softest moment near the word's end.

Usage: python3 pauses.py <script.json> <narration out dir> <voice>
Run it after narrate.py and wordtimes.py: it rewrites <out>/<voice>/<line id>.wav, words.json and durations.json, and
keeps what it started from beside them (<line id>.raw.wav, words.raw.json), so it can be run again."""
import hashlib, json, os, sys
import numpy as np, soundfile as sf

script, out, voice = sys.argv[1:4]
V = os.path.join(out, voice); mark = os.path.join(V, 'pauses.json')
done = json.load(open(mark)) if os.path.exists(mark) else {}
sha = lambda f: hashlib.sha1(open(f, 'rb').read()).hexdigest()

def original(name, raw):
    """The file before any pause went in: the kept copy if this one is ours, else this one (and it's kept)."""
    f, r = os.path.join(V, name), os.path.join(V, raw)
    if done.get(name) != sha(f): open(r, 'wb').write(open(f, 'rb').read())
    return r

words = json.load(open(original('words.json', 'words.raw.json')))
durs = json.load(open(os.path.join(out, 'durations.json')))
for ln in json.load(open(script))['lines']:
    name = ln['id'] + '.wav'
    if not ln.get('pause') and done.get(name) != sha(os.path.join(V, name)): continue
    a, sr = sf.read(original(name, ln['id'] + '.raw.wav'))
    for after, sec in reversed(ln.get('pause', [])):
        i = ln['text'].index(after) + len(after)
        end = next(t for c, t in words[ln['id']] if c >= i)
        w = int(0.02 * sr); lo = int(max(0, end - 0.1) * sr); hi = min(len(a) - w, int((end + 0.3) * sr))
        cut = min(range(lo, hi, w // 2), key=lambda k: float(np.mean(a[k:k + w] ** 2))) + w // 2
        a = np.concatenate([a[:cut], np.zeros(int(sec * sr)), a[cut:]])
        for x in words[ln['id']]:
            if x[0] > i: x[1] = round(x[1] + sec, 3)
        print(ln['id'], repr(after), 'word ends', end, 'quiet from', round(cut / sr, 2), 'for', sec)
    f = os.path.join(V, name); sf.write(f, a, sr); done[name] = sha(f); durs[voice][ln['id']] = round(len(a) / sr, 2)
f = os.path.join(V, 'words.json'); json.dump(words, open(f, 'w'), indent=0); done['words.json'] = sha(f)
json.dump(durs, open(os.path.join(out, 'durations.json'), 'w'), indent=1)
json.dump(done, open(mark, 'w'), indent=1)
