// TAKE-QA K FLASH-FRAME (Dec 28, phone-calendar review at 0:40.5): one frame that differs sharply from the frames on
// both sides of it, which match each other (a screen that blinks away for a frame and comes back, e.g. a sheet the
// phone's recorder caught without its layer). Read from the finished film itself, so it runs over any lesson.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const W = 32, H = 66;   // a small grey copy is enough to see a whole screen change
export const FLASH_JUMP = 10, FLASH_BACK = 3;   // phone-calendar's blink: 33.6 in, 0.2 back; next-worst frame 1.0   // mean grey-level change in, and the neighbours' difference (0–255)
// Every frame as encoded (a resample to fewer frames can drop the very frame that blinks), as small grey copies.
function frames(file) {
  const [nu, de] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', file]).toString().trim().split('/').map(Number);
  const fps = nu / (de || 1);
  const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-vf', `scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
  const n = Math.floor(raw.length / (W * H)), fr = (i) => raw.subarray(Math.max(0, Math.min(n - 1, i)) * W * H, (Math.max(0, Math.min(n - 1, i)) + 1) * W * H);
  const d = (a, b) => { let s = 0; for (let k = 0; k < a.length; k++) s += Math.abs(a[k] - b[k]); return s / a.length; };
  return { fps, n, fr, d };
}
export function flashFrames(file) {
  const { fps, n, fr, d } = frames(file);
  const out = [];
  for (let i = 1; i + 1 < n; i++) {
    const a = fr(i - 1), b = fr(i), c = fr(i + 1);
    const back = d(a, c), jump = Math.min(d(a, b), d(b, c));
    if (jump >= FLASH_JUMP && back <= FLASH_BACK) out.push({ t: +(i / fps).toFixed(2), jump: +jump.toFixed(1), back: +back.toFixed(1) });
  }
  return out;
}
export function flashProblems(file) {
  return flashFrames(file).map((f) => `K FLASH-FRAME at ${f.t.toFixed(2)} s: one frame differs from the frames either side (by ${f.jump}; they differ by ${f.back}): a screen blinks away and back`);
}
/** TAKE-QA L TAP-NO-ANSWER (Dec 28, phone-calendar 0:40.2–42.5): a tap's mark shows, the screen stays as it was, and
 *  only changes wholly more than MAX_LAG later (a viewer reads a tap that didn't work). taps: [{ t (film s, the press),
 *  line }] from the take's own tap log. A tap that changes nothing big (a toggle) never trips it. */
export const LATE_S = 3;
/** A tap answered by the phone, not the app, by name (the coordinator's yes, Dec 30, for this one tap only): on a real phone the
 *  words can't show before a file is picked, and the phone's own file list can't be filmed. The line said after it (`line`) says
 *  so; the app's answer must be up within MAX_LAG of the end of its words `upTo`, or L fails it like any other tap. */
export const PHONE_ANSWERS = { 'stage-mode': { file: { line: 'pick', upTo: 'pick the lyrics file', why: 'the phone\'s own file list can\'t be filmed' } } };
/** The taps of lesson `slug`, the named one with its ceiling `by` (film s). said(line, words): when those words end on film. */
export const phoneAnswered = (slug, taps, said) => taps.map((x) => {
  const e = (PHONE_ANSWERS[slug] || {})[x.line], end = e ? said(e.line, e.upTo) : null;
  return end == null || !(end > x.t) ? x : { ...x, by: end + MAX_LAG, why: e.why };
});
export function lateAnswers(file, taps) { return lateAnswersIn(frames(file), taps); }
/** Each tap with the next tap's time (`next`) and the next ring's (`ring`) on the film, where there are any. */
export const withNext = (taps, presses, rings) => taps.map((x) => {
  const after = (xs, by) => { const ys = xs.filter((y) => y > x.t + by); return ys.length ? Math.min(...ys) : undefined; };
  return { ...x, next: after(presses, 0.3), ring: after(rings, 0.1) };
});
/** The same over small grey frames already read: { fps, fr(i) } (the unit test's made-up films come in here). */
export function lateAnswersIn({ fps, fr }, taps) {
  const out = [];
  for (const tp of taps) {
    const i0 = Math.round((tp.t - 0.15) * fps), base = fr(i0); let answeredAt = null;
    // Whose change is it? (lyrics-timing, Dec 29: Pause and Play answered at once in small parts of a dark screen, then the
    // next ring, and the next tap on the beat, were read as answers 2.4 s late.) From the next tap on (its log runs up to 0.1 s late), a change is that
    // tap's. From the next ring on, the ring itself redraws parts, so only a whole new screen counts as this tap's answer.
    const end = Math.min(Math.max(tp.t, tp.by ? tp.by - MAX_LAG : 0) + LATE_S, (tp.next ?? Infinity) - 0.1), ringAt = tp.ring == null ? Infinity : tp.ring - 0.2;   // its log runs late too
    const ans = (i) => (i / fps >= ringAt ? shape(base, fr(i)) >= ANSWER : answered(base, fr(i)));
    for (let i = i0 + 1; i <= Math.round(end * fps); i++) {
      if (ans(i) && ans(i + 1) && ans(i + 2)) {
        const lag = i / fps - tp.t;
        if (tp.by != null ? i / fps > tp.by : lag > MAX_LAG) out.push(`L TAP-NO-ANSWER ${tp.line} at ${tp.t.toFixed(2)} s: the screen only answers the tap ${lag.toFixed(2)} s later`);
        answeredAt = i / fps; break;
      }
    }
    if (tp.by != null && answeredAt == null) out.push(`L TAP-NO-ANSWER ${tp.line} at ${tp.t.toFixed(2)} s: nothing answers it by its ceiling, ${tp.by.toFixed(2)} s`);
    else if (tp.by != null && answeredAt <= tp.by) console.log(`# PHONE-ANSWERS ${tp.line} at ${tp.t.toFixed(2)} s: ${tp.why}; answered at ${answeredAt.toFixed(2)} s, its ceiling ${tp.by.toFixed(2)} s`);
  }
  return out;
}
/** The same over a finished film, from its captions. Measured by shape, not brightness (1 − correlation of the grey
 *  copies), so the dim lifting or a ring moving doesn't count as an answer: the tap mark is ~0.02, a new screen 0.2+.
 *  From 1 s before a tap line's caption ends (its ring already up), the tap mark's onset is the first frame past MARK,
 *  the answer the first lasting (3-frame) frame past ANSWER; the lag between them is listed past MAX_LAG. */
export const MARK = 0.008, ANSWER = 0.15, MAX_LAG = 1.0;   // the app's own slowest answers on film (a tab switch) take ~0.6 s
const shape = (a, b) => { const n = a.length; let ma = 0, mb = 0; for (let k = 0; k < n; k++) { ma += a[k]; mb += b[k]; } ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0; for (let k = 0; k < n; k++) { const x = a[k] - ma, y = b[k] - mb; sab += x * y; saa += x * x; sbb += y * y; } return 1 - sab / Math.sqrt(saa * sbb + 1e-9); };
/** An answer: the whole screen changes shape, or a quarter of its parts do. Stage-setlist take 2 (Dec 29): tapping Phone
 *  redrew the setlist page under the buttons 0.4 s after the tap, but the page is mostly white and the top of the sheet
 *  stayed, so the whole screen's figure was only 0.04 until the sheet scrolled, and the answer was timed at 1.43 s. Parts
 *  are 8 × 6 px of the small copy, flat ones left out. Measured on 15 taps of two films: the tap's mark and the ring
 *  going change at most 4 of 44 parts (9 %); the Phone tap's answer 13 of 42 (31 %); every other answer 39 % or more. */
export const PART = 0.3, PARTS = 0.25;
const CW = 8, CH = 6, FLAT = 20;
export function answered(a, b) {
  if (shape(a, b) >= ANSWER) return true;
  let n = 0, ch = 0;
  for (let r = 0; r + CH <= H; r += CH) for (let c = 0; c + CW <= W; c += CW) {
    const p = [], q = []; for (let y = r; y < r + CH; y++) for (let x = c; x < c + CW; x++) { p.push(a[y * W + x]); q.push(b[y * W + x]); }
    const vary = (v) => { const m = v.reduce((s, x) => s + x, 0) / v.length; return v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length; };
    if (Math.max(vary(p), vary(q)) < FLAT) continue;
    n++; if (shape(p, q) >= PART) ch++;
  }
  return n > 0 && ch / n >= PARTS;
}
export function tapLags(file, taps) {
  const { fps, fr } = frames(file), out = [];
  for (const tp of taps) {
    const i0 = Math.round((tp.t - 1) * fps), base = fr(i0);
    let mark = null, ans = null;
    for (let i = i0 + 1; i <= Math.round((tp.t + LATE_S) * fps); i++) {
      const x = shape(base, fr(i));
      if (answered(base, fr(i)) && answered(base, fr(i + 1)) && answered(base, fr(i + 2))) { ans = i / fps; break; }
      if (mark == null && x >= MARK) mark = i / fps;
    }
    out.push({ line: tp.line, cap: tp.t, mark, ans, lag: mark != null && ans != null ? ans - mark : null });
  }
  return out;
}
export function lateFromCaptions(file, taps) {
  return tapLags(file, taps).filter((x) => x.lag != null && x.lag > MAX_LAG).map((x) => `L TAP-NO-ANSWER "${x.line}": the tap mark at ${x.mark.toFixed(2)} s, the screen answers at ${x.ans.toFixed(2)} s (${x.lag.toFixed(2)} s later)`);
}
// Over a finished film with no tap log: each caption that says "tap" ends about when its tap lands (check F), so its
// end stands in for the tap time. Candidates to look at, not proof.
export function vttTaps(vtt) {
  const out = []; const cues = fs.readFileSync(vtt, 'utf8').split(/\n\n+/);
  const sec = (x) => { const [h, m, s2] = x.split(':'); return +h * 3600 + +m * 60 + +s2; };
  let text = '', start = null;
  for (const c of cues) { const m = c.match(/(\d+:\d+:[\d.]+) --> (\d+:\d+:[\d.]+)\n([\s\S]*)/); if (!m) continue;
    text += ' ' + m[3].replace(/\n/g, ' '); if (/[.!?]["”]?\s*$/.test(m[3].trim())) { if (/\btap\b/i.test(text)) out.push({ t: sec(m[2]), line: text.trim().slice(0, 50) }); text = ''; } }
  return out;
}
/** TAKE-QA X MARKER-ON-FILM (remove-member review, Dec 28, 82.40 s): the recorder's magenta drift marker (top left of the
 *  phone, meant to show off camera only) is in a kept frame. Only the film's top left corner is read, in colour. */
export function markerFrames(file) {
  const w = 12, h = 20;
  const [nu, de] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', file]).toString().trim().split('/').map(Number);
  const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-vf', `crop=iw*0.06:ih*0.09:0:0,scale=${w}:${h}:flags=area,format=rgb24`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
  const size = w * h * 3, out = [];
  for (let i = 0; i < Math.floor(raw.length / size); i++) {
    let n = 0; for (let k = i * size; k < (i + 1) * size; k += 3) if (raw[k] > 180 && raw[k + 1] < 90 && raw[k + 2] > 180) n++;
    if (n >= 4) out.push(+(i * (de || 1) / nu).toFixed(2));
  }
  return out;
}
export function markerProblems(file) {
  const t = markerFrames(file);
  return t.length ? [`X MARKER-ON-FILM at ${t.slice(0, 6).map((x) => x.toFixed(2)).join(', ')} s (${t.length} frame${t.length > 1 ? 's' : ''}): the recorder's magenta marker shows top left`] : [];
}
if (process.argv[1] && process.argv[1].endsWith('tutorial-flash.mjs')) {
  if (process.argv[2] === '--taps') { for (const f of process.argv.slice(3)) { const p = lateFromCaptions(f, vttTaps(f.replace(/\.mp4$/, '.vtt'))); console.log(f.split('/').pop(), p.length ? '\n  ' + p.join('\n  ') : 'none'); } process.exit(0); }
  for (const f of process.argv.slice(2)) { const p = [...flashProblems(f), ...markerProblems(f)]; console.log(f.split('/').pop(), p.length ? '\n  ' + p.join('\n  ') : 'none'); }
}
