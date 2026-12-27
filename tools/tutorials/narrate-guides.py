"""Narrate the "Show me" walkthroughs (js/oot-guide.js) with Kokoro (local text-to-speech; nothing leaves the machine).

  python tools/tutorials/narrate-guides.py <kokoro model dir> [voice] [guide id ...]

Writes tutorials/guide/<guide id>/<step number>.mp3 for every step, intro.mp3 for its opening card, and
tutorials/guide/nav/<tab>.mp3 for the "Tap <tab> at the bottom" cards (the voice defaults to af_bella, Rich's pick on Dec 12) and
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
only = sys.argv[3:]   # optional: narrate only these guide ids
guides = json.loads(subprocess.check_output(['node', '-e',
    "globalThis.window=globalThis;const fs=require('fs'),p=require('path');globalThis.OOT_BRAND=require(p.join(p.dirname(process.argv[1]),'oot-brand.js'));const G=require(process.argv[1]);"
    "const d=p.join(p.dirname(process.argv[1]),'guides');if(fs.existsSync(d))for(const f of fs.readdirSync(d).sort())if(f.endsWith('.js'))require(p.join(d,f));"
    "const o={};for(const k in G.GUIDES){let n=0;o[k]=G.stepsFor(k,true).map(s=>({clip:s.clip||('tutorials/guide/'+k+'/'+(s._n||++n)+'.mp3'),text:s.say||s.text}));"
    "for(const s of G.GUIDES[k].steps){if(s.endIf&&s.endIf.clip)o[k].push({clip:s.endIf.clip,text:s.endIf.say||s.endIf.text});if(s.alt&&s.alt.clip)o[k].push({clip:s.alt.clip,text:s.alt.say||s.alt.text});}}console.log(JSON.stringify(o))",
    os.path.join(repo, 'js', 'oot-guide.js')]))
if only: guides = {k: v for k, v in guides.items() if k in only}
k = Kokoro(os.path.join(model_dir, 'kokoro-v1.0.onnx'), os.path.join(model_dir, 'voices-v1.0.bin'))
out_root = os.path.join(repo, 'tutorials', 'guide')
vj = os.path.join(out_root, 'voice.json')
manifest = json.load(open(vj)) if os.path.exists(vj) and only else {'voice': voice, 'guides': {}}
manifest['voice'] = voice
done = set()
for gid, lines in guides.items():
    os.makedirs(os.path.join(out_root, gid), exist_ok=True)
    manifest['guides'][gid] = []
    for i, ln in enumerate(lines, 1):
        text, dest = ln['text'], os.path.join(repo, ln['clip'])
        # The intro card and the "Tap <tab> at the bottom" card come from js/oot-guide.js; a tab's card is shared.
        if dest not in done:
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            a, sr = k.create(text, voice=voice, speed=1.0, lang='en-us')
            with tempfile.NamedTemporaryFile(suffix='.wav') as t:
                sf.write(t.name, a, sr)
                subprocess.check_call(['ffmpeg', '-loglevel', 'error', '-y', '-i', t.name, '-ac', '1', '-b:a', '48k', dest])
            done.add(dest)
            secs = round(len(a) / sr, 2)
        else: secs = None
        manifest['guides'][gid].append({'clip': os.path.basename(ln['clip']) if '/nav/' not in ln['clip'] else 'nav/' + os.path.basename(ln['clip']), 'text': text, 'seconds': secs})
json.dump(manifest, open(os.path.join(out_root, 'voice.json'), 'w'), indent=1)
print(json.dumps(manifest, indent=1))
