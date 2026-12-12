"""Narrate the "Show me" walkthroughs (js/oot-guide.js) with Kokoro (local text-to-speech; nothing leaves the machine).

  python tools/tutorials/narrate-guides.py <kokoro model dir> [voice]

Writes tutorials/guide/<guide id>/<step number>.mp3 for every step (the voice defaults to af_bella, Rich's pick on Dec 12) and
tutorials/guide/voice.json with the voice and each step's text, so a changed line is easy to spot. Needs ffmpeg,
pip install kokoro-onnx soundfile, and the model files from the kokoro-onnx GitHub release (tag model-files-v1.0).
"""
import json, os, subprocess, sys, tempfile
import soundfile as sf
from kokoro_onnx import Kokoro

model_dir = sys.argv[1]
voice = sys.argv[2] if len(sys.argv) > 2 else 'af_bella'   # Rich's pick, Dec 12 ("voice two")
here = os.path.dirname(os.path.abspath(__file__))
repo = os.path.normpath(os.path.join(here, '..', '..'))
guides = json.loads(subprocess.check_output(['node', '-e',
    "const G=require(process.argv[1]).GUIDES;const o={};for(const k in G)o[k]=G[k].steps.map(s=>s.say||s.text);console.log(JSON.stringify(o))",
    os.path.join(repo, 'js', 'oot-guide.js')]))
k = Kokoro(os.path.join(model_dir, 'kokoro-v1.0.onnx'), os.path.join(model_dir, 'voices-v1.0.bin'))
out_root = os.path.join(repo, 'tutorials', 'guide')
manifest = {'voice': voice, 'guides': {}}
for gid, lines in guides.items():
    out = os.path.join(out_root, gid)
    os.makedirs(out, exist_ok=True)
    manifest['guides'][gid] = []
    for i, text in enumerate(lines, 1):
        a, sr = k.create(text, voice=voice, speed=1.0, lang='en-us')
        with tempfile.NamedTemporaryFile(suffix='.wav') as t:
            sf.write(t.name, a, sr)
            subprocess.check_call(['ffmpeg', '-loglevel', 'error', '-y', '-i', t.name, '-ac', '1', '-b:a', '48k', os.path.join(out, '%d.mp3' % i)])
        manifest['guides'][gid].append({'step': i, 'text': text, 'seconds': round(len(a) / sr, 2)})
json.dump(manifest, open(os.path.join(out_root, 'voice.json'), 'w'), indent=1)
print(json.dumps(manifest, indent=1))
