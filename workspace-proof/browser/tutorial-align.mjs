// TAP-ALIGN and TAKE-QA Y LATE-TAP (remove-member timing review, Dec 28: "Band Chat" ended at 97.07 s and its tap showed at
// 97.27 s, though the kit had timed the press to 0.00 s on the phone's clock). A phone's recording runs up to ~0.2 s off
// that clock, so the finished film is measured instead: the first frame of each tap's mark, and the end of the line's last
// word in the mixed sound (-45 dB). The line is then moved (at most MAX_SHIFT) so its last word ends as the mark shows.
import { execFileSync } from 'node:child_process';
const W = 103, H = 222, COLS = 8, ROWS = 17;
export const LATE_TAP = 0.15, WARN_TAP = 0.12, MAX_SHIFT = 0.3, SOUND_DB = -45;
const ff = (args) => execFileSync('ffmpeg', ['-loglevel', 'error', ...args], { maxBuffer: 1 << 28 });
/** The film second at which a tap's mark first shows near `t` (the press, film s): the first frame in which any part of
 *  the phone changes and stays changed (the mark is drawn and the ring's dimming goes in the same frame). null: not seen. */
// `under` (stage-mode, Dec 29): film px from the top left out as well as the badge. Stage mode's two boxes there flash on
// every beat (0.28 s lit, 0.34 s dark), so one always changed in the 0.45 s before a tap and was taken for its mark.
export function tapMark(file, t, { before = 0.45, after = 0.5, fps = 30, under = 80 } = {}) {
  const from = Math.max(0, Math.round((t - before) * fps) / fps), n = Math.round((before + after) * fps) + 2;
  const raw = ff(['-ss', from.toFixed(4), '-i', file, '-frames:v', String(n), '-vf', `crop=iw:ih-${under}:0:${under},scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', '-']);
  const N = Math.floor(raw.length / (W * H)), px = (i, k) => raw[i * W * H + k];
  const moved = (a, b) => { let top = 0; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { let s = 0, m = 0;
    for (let y = Math.floor(r * H / ROWS); y < Math.floor((r + 1) * H / ROWS); y++) for (let x = Math.floor(c * W / COLS); x < Math.floor((c + 1) * W / COLS); x++) { s += Math.abs(px(a, y * W + x) - px(b, y * W + x)); m++; }
    top = Math.max(top, s / m); } return top; };
  for (let i = 1; i + 1 < N; i++) if (moved(0, i) > 7 && moved(0, i + 1) > 7) return from + i / fps;
  return null;
}
/** The end of the last sound over SOUND_DB between `a` and `b` (film s), in 5 ms steps; null: silence. */
export function soundEnd(file, a, b) {
  const R = 16000, raw = ff(['-ss', a.toFixed(3), '-t', Math.max(0.1, b - a).toFixed(3), '-i', file, '-vn', '-ac', '1', '-ar', String(R), '-f', 's16le', '-']);
  const step = R / 200, n = Math.floor(raw.length / 2 / step), lim = 32768 * 10 ** (SOUND_DB / 20);
  for (let i = n - 1; i >= 0; i--) { let m = 0; for (let k = i * step; k < (i + 1) * step; k++) m = Math.max(m, Math.abs(raw.readInt16LE(k * 2))); if (m > lim) return a + (i + 1) / 200; }
  return null;
}
/** For each tap [{ line, t }] with its line in `timed` [{ id, at }] (film s): { line, mark, word, d } (d: mark after word). */
export function measureTaps(file, timed, taps, dur) {
  return taps.map((tp) => {
    const i = timed.findIndex((c) => c.id === tp.line); if (i < 0) return null;
    const c = timed[i], next = i + 1 < timed.length ? timed[i + 1].at - 0.01 : Infinity;
    const mark = tapMark(file, tp.t, tp.under ? { under: tp.under } : {}), word = soundEnd(file, c.at, Math.min(next, c.at + dur(c.id) + 0.3));
    return { line: tp.line, mark, word, d: mark != null && word != null ? mark - word : null };
  }).filter(Boolean);
}
/** How far each tap's line moves so its last word ends as the mark shows: inside the gap to the lines either side. */
export function tapShifts(timed, measured, wordsEnd) {
  const out = {};
  for (const m of measured) {
    if (m.d == null || Math.abs(m.d) < 0.02 || Math.abs(m.d) > MAX_SHIFT) continue;
    const i = timed.findIndex((c) => c.id === m.line), c = timed[i], prev = timed[i - 1], next = timed[i + 1];
    let s = m.d;
    if (s < 0 && prev) s = Math.max(s, Math.min(0, wordsEnd(prev) + (out[prev.id] || 0) + 0.05 - c.at));
    if (s > 0 && next) s = Math.min(s, Math.max(0, next.at - 0.05 - wordsEnd(c)));
    if (c.at + s < 0.3) continue;
    if (Math.abs(s) >= 0.01) out[c.id] = +s.toFixed(3);
  }
  return out;
}
/** Y: a tap whose mark first shows more than LATE_TAP s from the end of its line's last word, on the finished film. */
export function lateTapProblems(measured) {
  return measured.filter((m) => m.d != null && Math.abs(m.d) > LATE_TAP)
    .map((m) => `Y LATE-TAP ${m.line} at film ${m.mark.toFixed(2)} s: its mark shows ${Math.abs(m.d).toFixed(2)} s ${m.d > 0 ? 'after' : 'before'} the last word ends (at most ${LATE_TAP} s)`);
}
/** Y, a tap the recorder didn't time (fill-details timing review, Dec 29: "…along with the beat" ended 0.36 s after its first
 *  tap's mark, and nothing was listed). Only R.tap and R.quick write a TAP-TIME; a tap pressed straight on the page (eight
 *  taps on a beat) had none, so LATE-TAP never measured its line. A line whose last sentence tells a tap ("Type the
 *  tempo, or tap the Tap button along with the beat.") and has no timed tap is measured too. `presses` are the take's own
 *  (film s): the first from the line's start to 1 s after its words, none if there were none. With no press log (an older
 *  take) the film is looked at where the words end. `timed`: [{ id, at }]; `text(id)`; `wordsEnd(c)`; `known`: lines with
 *  a tap already timed or freed. */
export const tellsTap = (text) => { const last = text.split(/(?<=[.!?])\s+/).pop(); return /(^|[,:;] |\b(?:or|and|then|can|to) )tap\b/i.test(last) || /\b[A-Z][a-z]+ taps\b/.test(last); };
export function untimedTaps(timed, known, presses, text, wordsEnd) {
  return timed.filter((c) => !known.has(c.id) && tellsTap(text(c.id))).map((c) => {
    const end = wordsEnd(c);
    if (!presses) return { line: c.id, t: end, untimed: true };
    const p = presses.filter((x) => x >= c.at && x <= end + 1).sort((a, b) => a - b)[0];
    return p == null ? null : { line: c.id, t: p, untimed: true };
  }).filter(Boolean);
}
