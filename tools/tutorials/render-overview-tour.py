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
REPO = Path(__file__).resolve().parents[2]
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

    # The end card (Rich, request 119) shows the next lesson's own poster in place of a capture.
    src = REPO / line["poster"] if line.get("poster") else CAP / (line["shot"] + ".png")
    phone = Image.open(src).convert("RGB")
    full = phone.width
    phone.thumbnail((612, 1131), Image.Resampling.LANCZOS)
    x, y = (WIDTH - phone.width) // 2, 235
    place = (x, y, phone.width / full)
    d.rounded_rectangle((x - 10, y - 10, x + phone.width + 10, y + phone.height + 10),
                        radius=24, fill="#0a1423", outline="#4b6477", width=3)
    mask = Image.new("L", phone.size)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, phone.width - 1, phone.height - 1), radius=15, fill=255)
    im.paste(phone, (x, y), mask)

    for i, note in enumerate(line["notes"]):
        ny = 1397 + i * 48
        d.ellipse((54, ny + 12, 63, ny + 21), fill=ACCENT)
        d.text((78, ny), note, font=font(27), fill=SOFT)
    return im, place


def zoom_box(line, place, key="zoom"):
    """The thing a line points at (e.g. the first song's album art), in frame pixels, from the capture's
    <name>.json box (screenshot pixels)."""
    b = json.loads((CAP / line[key]).read_text())
    x, y, s = place
    return (x + b["x"] * s, y + b["y"] * s, b["w"] * s, b["h"] * s)


# Rich, Dec 13: ring it, zoom in so it's seen large, hold, zoom back out to the whole page. The line starts once it is
# zoomed in (Dec 13 silence gate: no gap over 3.5 s; saying it only after the zoom out left 4.8 s of quiet).
ZOOM_IN, ZOOM_HOLD, ZOOM_OUT = 0.8, 1.4, 0.8
ZOOM_T = ZOOM_IN + ZOOM_HOLD + ZOOM_OUT


def extra(line):
    # time before the line starts: a zoomed scene's zoom in
    return ZOOM_IN if line.get("zoom") else 0.0


def scene_length(line, t):
    # the line (and, for a zoom, at least the whole zoom and a beat after it), then the tail
    body = extra(line) + PAD + t
    if line.get("zoom"):
        body = max(body, ZOOM_T + 0.4)
    # the end card holds a little longer after its line (request 119: about 2 s)
    return round((body + line.get("hold", TAIL)) * FPS) / FPS


def ring_at(line, t):
    """Rich (request 111): a "ring" scene rings its box (e.g. Home's social media buttons) from when the narration
    reaches "ring_from", estimated by its place in the text (as the captions divide time), a beat early."""
    text = line["text"]
    share = text.index(line["ring_from"]) / len(text) if line.get("ring_from") else 0.0
    return max(0.0, PAD + extra(line) + t * share - 0.3)


def ff(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", *map(str, args)], check=True)


def stamp(seconds):
    ms = round(seconds * 1000)
    return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}"


def captions(text, beginning, end):
    # Pair short lines and divide the spoken window by visible text length.
    rows = textwrap.wrap(text, 36, break_long_words=False)
    # No orphan: an odd row count leaves the last row alone on a cue for a fraction of a second ("busy." for 0.27 s).
    # Try other widths, nearest 36 first, from 28 up to 42 (template 2's caption limit), until the rows pair up; keep 36
    # if none does.
    if len(rows) > 1 and len(rows) % 2:
        for width in sorted(range(28, 43), key=lambda w: (abs(w - 36), w)):
            narrower = textwrap.wrap(text, width, break_long_words=False)
            if len(narrower) % 2 == 0:
                rows = narrower
                break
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
        lengths = [scene_length(line, t) for line, t in zip(LINES, durations)]

        def segment(i):
            line = LINES[i]
            png = temp / f"{i:02}.png"
            im, place = frame(line)
            vf = []
            if line.get("zoom"):
                bx, by, bw, bh = zoom_box(line, place)
                ImageDraw.Draw(im).rounded_rectangle((bx - 7, by - 7, bx + bw + 7, by + bh + 7), radius=12, outline="#f5c518", width=5)
                z = min(6.0, 300 / max(bw, bh))
                cx, cy = 2 * (bx + bw / 2), 2 * (by + bh / 2)
                a, h, o = (round(v * FPS) for v in (ZOOM_IN, ZOOM_IN + ZOOM_HOLD, ZOOM_T))
                ease = lambda p: f"(1-cos(PI*({p})))/2"
                zx = (f"if(lt(on,{a}),1+{z - 1:.3f}*{ease(f'on/{a}')},if(lt(on,{h}),{z:.3f},"
                      f"if(lt(on,{o}),1+{z - 1:.3f}*(1-{ease(f'(on-{h})/{o - h}')}),1)))")
                vf = ["-vf", f"scale={2 * WIDTH}:{2 * HEIGHT},zoompan=z='{zx}':x='max(0,min(iw-iw/zoom,{cx:.1f}-iw/zoom/2))'"
                             f":y='max(0,min(ih-ih/zoom,{cy:.1f}-ih/zoom/2))':d=1:s={WIDTH}x{HEIGHT}:fps={FPS}"]
            im.save(png)
            wav = WAV / (line["id"] + ".wav")
            inputs, vmap = ["-loop", 1, "-framerate", FPS, "-i", png], "0:v"
            if line.get("ring"):
                bx, by, bw, bh = zoom_box(line, place, "ring")
                ImageDraw.Draw(im).rounded_rectangle((bx - 7, by - 7, bx + bw + 7, by + bh + 7), radius=12, outline="#f5c518", width=5)
                ringed = temp / f"{i:02}-ring.png"
                im.save(ringed)
                inputs += ["-loop", 1, "-framerate", FPS, "-i", ringed]
                vf = ["-filter_complex", f"[0:v][1:v]overlay=enable='gte(t,{ring_at(line, durations[i]):.2f})'[v]"]
                vmap = "[v]"
            ff(*inputs, "-i", wav, *vf,
               "-map", vmap, "-map", f"{len(inputs) // 6}:a",
               "-af", f"adelay={round((PAD + extra(line))*1000)},apad,aresample=44100",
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
        cues.extend(captions(line["text"], offset + extra(line) + PAD, offset + extra(line) + PAD + then))
        offset += length
    (OUT / "overview.vtt").write_text("WEBVTT\n\n" + "\n\n".join(cues) + "\n")
    print(f"{offset:.1f}s", starts)


if __name__ == "__main__":
    render()
