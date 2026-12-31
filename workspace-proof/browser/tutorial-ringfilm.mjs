// TAKE-QA Z RING-ON-FILM (Dec 30, add-song 4582ce4d, rejected twice for the same fault): the page drew the ring round
// "Saltwater Shuffle" for the whole result line, its own frame log said lit, and the finished film showed the plain
// list with no ring and no dim. Z RING-LOST trusted the page's log; this check reads the finished mp4's pixels instead.
//
// For every ring span the take logged (film time a..b, the ring element's box on the page), frames are read from the
// finished film at 10 a second and the ring's gold edge is looked for where the box is on film. A span whose ring is
// missing from the film for more than 0.3 s fails. Where the gold edge shows, the dim is checked too: the band just
// outside the ring must be darker than the same band in the nearest film frame without a ring (when one is near and
// the screen under it hasn't changed), else a warning.
import { execFileSync } from 'node:child_process';

const FILM = { W: 824, H: 1780, BAR: 80, PHONE_W: 412, PHONE_H: 850 };   // template 2 (T2): the phone at 2× under the badge bar
export const RING_FPS = 10, RING_GONE_S = 0.3, EDGE_LIT = 0.5;
const S = FILM.W / FILM.PHONE_W;

/** The ring box ("the ring at x,y (w×h px)", page CSS px) on the film, in film px. */
export function filmBox(info) {
  const m = /the ring at (-?\d+),(-?\d+) \((\d+)×(\d+) px\)/.exec(info || '');
  if (!m) return null;
  const [x, y, w, h] = m.slice(1).map(Number);
  return { x: x * S, y: FILM.BAR + y * S, w: w * S, h: h * S };
}
const gold = (r, g, b) => r > 200 && g > 140 && g < 225 && b < 110 && r - b > 120;
/** The share of points along the ring's border (3 CSS px = 6 film px wide, sampled 3 px in) that are gold. */
// The ring is drawn 3 CSS px wide on the page; on film its edge lands a few px off the logged box (padding, rounding,
// scaling; the log gives the box asked for, the ring adds up to 7 CSS px of padding), so each point looks along a short
// line across the edge, from 20 film px outside to 12 inside.
// A list's cards have thin gold edges of their own (Songs), so one side's gold isn't a ring: all four sides must show it,
// and the result is the weakest side's share.
export function edgeLit(px, W, H, box) {
  const g = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return false; const k = (y * W + x) * 3; return gold(px[k], px[k + 1], px[k + 2]); };
  const side = (pts) => { if (!pts.length) return 1; let hit = 0; for (const [x, y, dx, dy] of pts) { for (let d = -20; d <= 12; d++) if (g(x + dx * d, y + dy * d)) { hit++; break; } } return hit / pts.length; };
  const { x, y, w, h } = box, step = 6, c = 18;   // corners (rounded) left out
  const T = [], B = [], Lf = [], Rt = [];
  for (let u = x + c; u <= x + w - c; u += step) { T.push([u, y, 0, 1]); B.push([u, y + h, 0, -1]); }
  for (let v = y + c; v <= y + h - c; v += step) { Lf.push([x, v, 1, 0]); Rt.push([x + w, v, -1, 0]); }
  // A side pushed off the film (a ring pulled in at the screen's edge) is looked for where it was pulled to.
  return Math.min(side(T), side(B), side(Lf), side(Rt));
}
/** Mean brightness of the band 14–40 film px outside the ring (left and right sides and below), and its points. */
function outsideBand(px, W, H, box, top = 0) {
  let s = 0, n = 0;
  const at = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < top || x >= W || y >= H) return; const k = (y * W + x) * 3; s += px[k] + px[k + 1] + px[k + 2]; n++; };
  for (let d = 14; d <= 40; d += 6) for (let v = box.y; v <= box.y + box.h; v += 8) { at(box.x - d, v); at(box.x + box.w + d, v); }
  for (let d = 14; d <= 40; d += 6) for (let u = box.x; u <= box.x + box.w; u += 8) at(u, box.y + box.h + d);
  return n ? s / n / 3 : null;
}
// Only the ring's surroundings are read (its box and 48 px round it), so a long span stays small.
function grab(file, a, d, box) {
  const m = 48, x0 = Math.max(0, Math.floor(box.x - m)) & ~1, y0 = Math.max(0, Math.floor(box.y - m)) & ~1;
  const W = (Math.min(FILM.W, Math.ceil(box.x + box.w + m)) - x0) & ~1, H = (Math.min(FILM.H, Math.ceil(box.y + box.h + m)) - y0) & ~1;
  const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-ss', a.toFixed(3), '-i', file, '-t', d.toFixed(3), '-vf', `fps=${RING_FPS},crop=${W}:${H}:${x0}:${y0}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 2 ** 31 - 1 });
  const one = W * H * 3, n = Math.floor(raw.length / one);
  return { n, fr: (i) => raw.subarray(i * one, (i + 1) * one), W, H, box: { x: box.x - x0, y: box.y - y0, w: box.w, h: box.h }, top: FILM.BAR - y0 };
}
/** spans: the take's log entries of kind 'span' ({ who, a, b, info }), film time. */
export function ringFilm(file, spans) {
  const out = [], warn = [], rows = [];
  const all = spans.filter((x) => x.k === 'span' && filmBox(x.info) && x.b - x.a >= 0.4).sort((p, q) => p.a - q.a);
  for (const sp of all) {
    const box = filmBox(sp.info), a = sp.a + 0.15, b = sp.b - 0.15;
    const g = grab(file, a, b - a, box);
    let gone = 0, worst = 1, run = 0, from = null, lens = [];
    for (let i = 0; i < g.n; i++) {
      const lit = edgeLit(g.fr(i), g.W, g.H, g.box);
      worst = Math.min(worst, lit);
      if (lit < EDGE_LIT) { gone += 1 / RING_FPS; if (from == null) from = a + i / RING_FPS; run += 1 / RING_FPS; } else { if (from != null) lens.push([from, run]); from = null; run = 0; }
    }
    if (from != null) lens.push([from, run]);
    const row = { who: sp.who, a: +sp.a.toFixed(2), b: +sp.b.toFixed(2), info: sp.info, frames: g.n, goneS: +gone.toFixed(1) };
    rows.push(row);
    if (gone > RING_GONE_S + 0.01) {   // 3 frames (0.3 s) of lag are allowed
      const where = lens.filter(([, r]) => r >= 0.2).map(([f, r]) => `${f.toFixed(1)}–${(f + r).toFixed(1)} s`).join(', ');
      out.push(`Z RING-ON-FILM ${sp.who} at film ${sp.a.toFixed(1)}–${sp.b.toFixed(1)} s: ${sp.info} was drawn on the page, but the film shows no ring there for ${gone.toFixed(1)} s${where ? ` (${where})` : ''}`);
      continue;
    }
    // The dim: against the nearest earlier film frame with no ring span, within 1.5 s, if the screen hasn't changed.
    const prev = all.filter((x) => x.who === sp.who && x.b <= sp.a).map((x) => x.b).concat([sp.a - 1.5]).reduce((m, v) => Math.max(m, v), -Infinity);
    const t0 = Math.max(prev + 0.6, sp.a - 1.5), t1 = sp.a - 0.1;   // the dim lingers 0.26 s after a ring goes
    if (t1 - t0 >= 0.1 && t0 >= 0) {
      const r = grab(file, t1, 0.11, box), mid = grab(file, a + (b - a) / 2, 0.11, box);
      if (r.n && mid.n) {
        const before = outsideBand(r.fr(0), r.W, r.H, r.box, r.top), during = outsideBand(mid.fr(0), mid.W, mid.H, mid.box, mid.top);
        if (before != null && during != null && before > 25 && during > before * 0.9) warn.push(`WARN RING-DIM ${sp.who} at film ${sp.a.toFixed(1)} s: the band outside the ring is ${during.toFixed(0)} against ${before.toFixed(0)} just before (no dim, or the screen changed)`);
      }
    }
  }
  return { problems: out, warnings: warn, rows };
}
