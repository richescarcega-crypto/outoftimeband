"""Make the spoken cue and count words for Stage mode (STAGE-LYRICS, Rich Dec 24) with Kokoro (local; nothing leaves
the machine), and write them into js/oot-stage-voice.js.

  python tools/tutorials/make-stage-voice.py <kokoro model dir> [voice]

The model files (kokoro-v1.0.onnx, voices-v1.0.bin) come from the kokoro-onnx GitHub release (thewh1teagle/kokoro-onnx,
tag model-files-v1.0); pip install kokoro-onnx soundfile; ffmpeg on the PATH. Licence: the Kokoro-82M model and voices
are Apache License 2.0, kokoro-onnx is MIT, so the clips can ship in the app.

Each word is spoken at speed 1.35, its silence trimmed, cut to 0.38 s with a short fade (it fits a beat at 180 BPM),
normalised to -12 LUFS and saved as mono MP3 at 40 kb/s, then embedded as base64 so it works offline.
"""
import base64, os, subprocess, sys, tempfile
import soundfile as sf
from kokoro_onnx import Kokoro

model_dir = sys.argv[1]
voice = sys.argv[2] if len(sys.argv) > 2 else 'af_bella'   # the guides' voice, Rich's pick on Dec 12
WORDS = {'ready': 'Ready!', 'set': 'Set!', '1': 'One!', '2': 'Two!', '3': 'Three!', '4': 'Four!', '5': 'Five!',
         '6': 'Six!', '7': 'Seven!', '8': 'Eight!', '9': 'Nine!', '10': 'Ten!', '11': 'Eleven!', '12': 'Twelve!'}
FILTER = ('silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0,areverse,'
          'silenceremove=start_periods=1:start_threshold=-45dB,areverse,afade=t=out:st=0.33:d=0.05,atrim=0:0.38,'
          'loudnorm=I=-12:TP=-1:LRA=7,aresample=24000')

k = Kokoro(os.path.join(model_dir, 'kokoro-v1.0.onnx'), os.path.join(model_dir, 'voices-v1.0.bin'))
tmp = tempfile.mkdtemp()
clips = {}
for name, text in WORDS.items():
    audio, rate = k.create(text, voice=voice, speed=1.35, lang='en-us')
    wav, mp3 = os.path.join(tmp, name + '.wav'), os.path.join(tmp, name + '.mp3')
    sf.write(wav, audio, rate)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-af', FILTER, '-ac', '1', '-b:a', '40k', mp3], check=True)
    clips[name] = base64.b64encode(open(mp3, 'rb').read()).decode()

target = os.path.join(os.path.dirname(__file__), '..', '..', 'js', 'oot-stage-voice.js')
src = open(target).read()
start, end = src.index('  var MP3 = {\n') + len('  var MP3 = {\n'), src.index('\n  };\n')
rows = ',\n'.join("    '%s': '%s'" % (n, clips[n]) for n in WORDS)
open(target, 'w').write(src[:start] + rows + src[end:])
print('wrote', len(clips), 'words to', os.path.normpath(target))
