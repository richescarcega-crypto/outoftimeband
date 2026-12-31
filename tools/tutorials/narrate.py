"""Narrate a tutorial script with Kokoro (local text-to-speech; nothing leaves the machine).

  python tools/tutorials/narrate.py <script.json> <kokoro model dir> <out dir> <voice> [<voice> ...]

Writes <out dir>/<voice>/<line id>.wav for each line, <out dir>/durations.json ({voice: {id: seconds}}) and,
for lines spoken with a pronunciation override (PRONOUNCE below), <out dir>/pronunciations.json ({id: phonemes}). The model files (kokoro-v1.0.onnx, voices-v1.0.bin) come from the
kokoro-onnx GitHub release (thewh1teagle/kokoro-onnx, tag model-files-v1.0); pip install kokoro-onnx soundfile.
"""
import json, os, re, sys
import soundfile as sf
from kokoro_onnx import Kokoro

# Pronunciation overrides (request 166). Kokoro's phonemizer guesses noun or verb from context and sometimes says
# the verb "record" as the noun (REC-ord). In these lessons "record" is a verb (record a payment, it's recorded),
# so these words are always spoken as the verb (re-CORD). Captions keep the plain word: only the narration changes.
# A line whose word really is a noun opts out with "pron": false in the script.
# Each row: (a regex for the words in the text, the phonemes Kokoro's phonemizer writes for the wrong reading, the
# right phonemes). The whole line is phonemized as usual (so "to", "the" keep their natural weak forms) and only the
# wrong reading is swapped. Add a row for any other word Kokoro gets wrong.
PRONOUNCE = [
    (r"\brecord(s|ed)?\b", ['ɹˈɛkɚd', 'ɹˈɛkɔːɹd'], 'ɹᵻkˈɔːɹd'),   # the noun REC-ord → the verb re-CORD
    # Dec 15 pronunciation pass (the bandleader: check it before filming, so nothing is sent back):
    (r"\buses?\b", ['jˈuːs'], 'jˈuːz'),            # "use the big yellow button" is the verb (yooz), not the noun (yoose)
    (r"\binvite links?\b", ['ɪnvˈaɪt lˈɪŋk'], 'ˈɪnvaɪt lˈɪŋk'),   # "invite link": the noun, IN-vite
    (r"\bOkafor\b", ['ˈɑːkæfɚ'], 'ˈoʊkəfɚ'),     # OH-kuh-fer (requests 295, 322: stress on the first syllable; OH-kah-FOR still sounded stressed late)
    (r"\bYouTube\b", ['juː tˈuːb'], 'jˈuːtuːb'),    # YOU-tube (request 322: stress on the first syllable), not you-TUBE
    (r"\bRiffley\b", ['ɹˈaɪfli', 'ɹˈɪflaɪ', 'ɹˈiːfli'], 'ɹˈɪfli'),   # RIFF-lee (Dec 30): the voice says it right by itself; listed so each line's phonemes are written down
]


# MONEY (Dec 14): the phonemizer reads "$1,050" as "dollar one thousand fifty" (the unit first, and singular). The
# narration says "1,050 dollars" instead ("$300.00" → "300 dollars"); captions keep the plain "$1,050".
MONEY = re.compile(r"\$(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d\d))?")   # "$300, and" keeps its comma after "dollars"


# TIMES (Dec 15): the phonemizer reads "6:00" as "six zero zero". On the hour it says "6" before AM/PM and "6 o'clock"
# otherwise; "5:30" is said "5 30", "7:05" "7 oh 5". Captions keep "6:00".
TIME = re.compile(r"\b(\d{1,2}):(\d\d)\b(\s*[AP]M\b)?")


def clock(m):
    h, mm, ampm = m.group(1), m.group(2), m.group(3) or ''
    if mm == '00':   # "from 8:00 to 9:00 PM" → "from 8 to 9 PM"
        return h + (ampm if ampm else ('' if m.string[m.end():m.end() + 4] == ' to ' else " o'clock"))
    return h + ' ' + (('oh ' + mm[1]) if mm[0] == '0' else mm) + ampm


def spoken(text):
    text = TIME.sub(clock, text)
    def say(m):
        n, c = m.group(1), m.group(2)
        unit = 'dollar' if n == '1' else 'dollars'
        return n + ' ' + unit + (' and ' + str(int(c)) + ' cents' if c and c != '00' else '')
    return MONEY.sub(say, text)


def phonemes_for(k, text, lang='en-us'):
    """The line's phonemes with each override applied, or None when no override row matches the text."""
    rows = [r for r in PRONOUNCE if re.search(r[0], text, re.I)]
    if not rows:
        return None
    ph = k.tokenizer.phonemize(text, lang)
    for _, wrong, right in rows:
        for w in wrong:
            ph = ph.replace(w, right)
    return ph

script, model_dir, out = sys.argv[1], sys.argv[2], sys.argv[3]
voices = sys.argv[4:]
speed = float(os.environ.get('OOT_TUTORIAL_SPEECH_SPEED', '1.0'))
k = Kokoro(os.path.join(model_dir, 'kokoro-v1.0.onnx'), os.path.join(model_dir, 'voices-v1.0.bin'))
lines = json.load(open(script))['lines']
durs = {}
prons = {}   # line id → the phonemes spoken, for lines with an override (checked by ear and by eye)
for v in voices:
    os.makedirs(os.path.join(out, v), exist_ok=True)
    durs[v] = {}
    for ln in lines:
        # A line may ask to be said a touch slower or faster ("speed": 0.9); the lesson's own speed otherwise.
        sp = float(ln.get('speed', speed))
        text = spoken(ln['text'])
        ph = phonemes_for(k, text) if ln.get('pron', True) else None
        if ph is not None:
            prons[ln['id']] = ph
            a, sr = k.create(ph, voice=v, speed=sp, lang='en-us', is_phonemes=True)
        else:
            a, sr = k.create(text, voice=v, speed=sp, lang='en-us')
        sf.write(os.path.join(out, v, ln['id'] + '.wav'), a, sr)
        durs[v][ln['id']] = round(len(a) / sr, 2)
json.dump(durs, open(os.path.join(out, 'durations.json'), 'w'), indent=1)
if prons:
    json.dump(prons, open(os.path.join(out, 'pronunciations.json'), 'w'), indent=1, ensure_ascii=False)
print(json.dumps(durs))
