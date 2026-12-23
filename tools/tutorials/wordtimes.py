"""Where each word of a lesson's lines ends in its narration clip (lesson reviews, Dec 23).

Rings that move along a line ("band chat, a bandmate, or by text message or email") were placed by counting
characters, and short words and pauses threw them off by up to half a second. Kokoro doesn't report word times, so
this synthesizes each line up to the end of each word, with the same voice, speed and pronunciation as narrate.py,
and measures where the speech stops. Checked against a filmed lesson: within about 0.1 s.

Usage: python3 wordtimes.py <script.json> <kokoro model dir> <narration out dir> <voice>
Writes <out>/<voice>/words.json: {lineId: [[charEnd, seconds], ...]} (charEnd indexes the line's own text).
Results are cached in <out>/<voice>/words-cache.json by the exact text spoken, so a re-run only does changed lines."""
import json, os, re, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
_argv = sys.argv; sys.argv = [_argv[0], '', '', '']   # narrate.py reads argv at import; borrow only its helpers
import importlib.util
spec = importlib.util.spec_from_file_location('narr_helpers', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'narrate.py'))
src = open(spec.origin).read().split('\nscript, model_dir, out = sys.argv')[0]
helpers = {}; exec(compile(src, spec.origin, 'exec'), helpers)
sys.argv = _argv

script, model_dir, out, voice = sys.argv[1:5]
speed = float(os.environ.get('OOT_TUTORIAL_SPEECH_SPEED', '1.0'))
k = helpers['Kokoro'](os.path.join(model_dir, 'kokoro-v1.0.onnx'), os.path.join(model_dir, 'voices-v1.0.bin'))
os.makedirs(os.path.join(out, voice), exist_ok=True)
cache_p = os.path.join(out, voice, 'words-cache.json')
cache = json.load(open(cache_p)) if os.path.exists(cache_p) else {}

def speech_end(text, sp, pron):
    key = f'{sp}|{int(pron)}|{text}'
    if key in cache: return cache[key]
    ph = helpers['phonemes_for'](k, text) if pron else None
    a, sr = (k.create(ph, voice=voice, speed=sp, lang='en-us', is_phonemes=True) if ph is not None
             else k.create(text, voice=voice, speed=sp, lang='en-us'))
    e = np.abs(a); idx = np.where(e > 0.02 * e.max())[0]
    cache[key] = round(float((idx[-1] + 1) / sr), 3) if len(idx) else 0.0
    return cache[key]

res = {}
for ln in json.load(open(script))['lines']:
    t, sp, pron = ln['text'], float(ln.get('speed', speed)), ln.get('pron', True)
    ends = [m.end() for m in re.finditer(r"[\w'’:$.-]*\w", t)]
    res[ln['id']] = [[e, speech_end(helpers['spoken'](t[:e]), sp, pron)] for e in ends]
    json.dump(cache, open(cache_p, 'w'))
json.dump(res, open(os.path.join(out, voice, 'words.json'), 'w'), indent=0)
print(f'{len(res)} lines')
