"""Make the tab-by-tab tour from actual emulator captures and the narrated script.

Usage: render-overview-tour.py CAPTURES NARRATION/af_heart OUTPUT_DIR
Requires Pillow and ffmpeg. Capture and narration commands are in overview-tour.md.
"""
import concurrent.futures
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import textwrap
import wave

from PIL import Image, ImageDraw, ImageFont

CAP, WAV, OUT = map(lambda s: Path(s).resolve(), sys.argv[1:])
LINES = json.loads(Path(__file__).with_name("overview-tour.json").read_text())["lines"]
WIDTH, HEIGHT, FPS = 720, 1560, 15
PAD = 0.60
TAIL = 1.10
FONT = Path("/usr/share/fonts/truetype/dejavu")
ACCENT = "#a7f1de"
PALE = "#eef6ff"
SOFT = "#c4d4e7"


def font(px, bold=False):
    return ImageFont.truetype(str(FONT / ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")), px)


def wrap(draw, words, f, limit):
    rows = []
    for word in words.split():
        if not rows or draw.textlength(rows[-1] + " " + word, font=f) > limit:
            rows.append(word)
        else:
            rows[-1] += " " + word
    return rows


def frame(line):
    im = Image.new("RGB", (WIDTH, HEIGHT))
    d = ImageDraw.Draw(im)
    for y in range(HEIGHT):
        t = y / HEIGHT
        d.line((0, y, WIDTH, y), fill=(round(14 - t * 6), round(40 - t * 22), round(53 - t * 23)))
    d.rounded_rectangle((42, 37, 134, 43), radius=3, fill=ACCENT)
    d.text((42, 64), line["section"], font=font(26, True), fill=ACCENT)
    title = font(46, True)
    for i, row in enumerate(wrap(d, line["title"], title, WIDTH - 84)):
        d.text((42, 107 + i * 53), row, font=title, fill=PALE)

    phone = Image.open(CAP / (line["shot"] + ".png")).convert("RGB")
    phone.thumbnail((612, 1131), Image.Resampling.LANCZOS)
    x, y = (WIDTH - phone.width) // 2, 235
    d.rounded_rectangle((x - 10, y - 10, x + phone.width + 10, y + phone.height + 10),
                        radius=24, fill="#0a1423", outline="#4b6477", width=3)
    mask = Image.new("L", phone.size)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, phone.width - 1, phone.height - 1), radius=15, fill=255)
    im.paste(phone, (x, y), mask)

    for i, note in enumerate(line["notes"]):
        ny = 1397 + i * 48
        d.ellipse((54, ny + 12, 63, ny + 21), fill=ACCENT)
        d.text((78, ny), note, font=font(27), fill=SOFT)
    return im


def ff(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", *map(str, args)], check=True)


def stamp(seconds):
    ms = round(seconds * 1000)
    return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}"


def captions(text, beginning, end):
    # Pair short lines and divide the spoken window by visible text length.
    rows = textwrap.wrap(text, 36, break_long_words=False)
    groups = ["\n".join(rows[i:i+2]) for i in range(0, len(rows), 2)]
    counts = [len(g) for g in groups]
    total = sum(counts)
    used = 0
    for block, size in zip(groups, counts):
        a, b = [beginning + (end - beginning) * n / total for n in (used, used + size)]
        yield f"{stamp(a)} --> {stamp(b)}\n{block}"
        used += size


def render():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="oot-overview-") as temp:
        temp = Path(temp)
        durations = []
        for line in LINES:
            wav = WAV / (line["id"] + ".wav")
            with wave.open(str(wav)) as f:
                durations.append(f.getnframes() / f.getframerate())
        lengths = [round((PAD + t + TAIL) * FPS) / FPS for t in durations]

        def segment(i):
            line = LINES[i]
            png = temp / f"{i:02}.png"
            frame(line).save(png)
            wav = WAV / (line["id"] + ".wav")
            ff("-loop", 1, "-framerate", FPS, "-i", png, "-i", wav,
               "-map", "0:v", "-map", "1:a",
               "-af", f"adelay={round(PAD*1000)},apad,aresample=44100",
               "-t", lengths[i], "-c:v", "libx264", "-threads", 2, "-preset", "fast",
               "-tune", "stillimage", "-crf", 24, "-g", 150, "-pix_fmt", "yuv420p",
               "-c:a", "pcm_s16le", temp / f"{i:02}.mkv")

        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(segment, range(len(LINES))))
        playlist = temp / "concat.txt"
        playlist.write_text("".join(f"file '{i:02}.mkv'\nduration {length:.6f}\n"
                                    for i, length in enumerate(lengths)))
        ff("-f", "concat", "-safe", 0, "-i", playlist, "-c:v", "copy",
           "-af", "loudnorm=I=-17:TP=-1.5:LRA=11,aresample=44100",
           "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", OUT / "overview.mp4")

    cues, starts = [], []
    offset = 0
    for line, then, length in zip(LINES, durations, lengths):
        starts.append((stamp(offset), line["section"]))
        cues.extend(captions(line["text"], offset + PAD, offset + PAD + then))
        offset += length
    (OUT / "overview.vtt").write_text("WEBVTT\n\n" + "\n\n".join(cues) + "\n")
    print(f"{offset:.1f}s", starts)


if __name__ == "__main__":
    render()
