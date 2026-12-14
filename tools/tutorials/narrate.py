"""Narrate a tutorial script with Kokoro (local text-to-speech; nothing leaves the machine).

  python tools/tutorials/narrate.py <script.json> <kokoro model dir> <out dir> <voice> [<voice> ...]

Writes <out dir>/<voice>/<line id>.wav for each line and <out dir>/durations.json
({voice: {id: seconds}}). The model files (kokoro-v1.0.onnx, voices-v1.0.bin) come from the
kokoro-onnx GitHub release (thewh1teagle/kokoro-onnx, tag model-files-v1.0); pip install kokoro-onnx soundfile.
"""
import json, os, sys
import soundfile as sf
from kokoro_onnx import Kokoro

script, model_dir, out = sys.argv[1], sys.argv[2], sys.argv[3]
voices = sys.argv[4:]
speed = float(os.environ.get('OOT_TUTORIAL_SPEECH_SPEED', '1.0'))
k = Kokoro(os.path.join(model_dir, 'kokoro-v1.0.onnx'), os.path.join(model_dir, 'voices-v1.0.bin'))
lines = json.load(open(script))['lines']
durs = {}
for v in voices:
    os.makedirs(os.path.join(out, v), exist_ok=True)
    durs[v] = {}
    for ln in lines:
        # A line may ask to be said a touch slower or faster ("speed": 0.9); the lesson's own speed otherwise.
        a, sr = k.create(ln['text'], voice=v, speed=float(ln.get('speed', speed)), lang='en-us')
        sf.write(os.path.join(out, v, ln['id'] + '.wav'), a, sr)
        durs[v][ln['id']] = round(len(a) / sr, 2)
json.dump(durs, open(os.path.join(out, 'durations.json'), 'w'), indent=1)
print(json.dumps(durs))
