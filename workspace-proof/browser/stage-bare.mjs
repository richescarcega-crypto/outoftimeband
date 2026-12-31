// Stage mode by itself on a bare page: the app's own modules and styles, one invented 80-line song, no sign-in, no band and
// no database. For what must be read off the screen while the page is kept busy, where the whole app would only add noise.
// (A shortcut a musician can't take: the setlist is handed to Stage mode by the page. stagelyrics.browser.test.mjs walks
// the real way in.) OOT_STAGE_ROOT=<dir> serves another copy of the app, to see a test fail on it.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.OOT_STAGE_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CSS = ['oot-app', 'oot-accounts', 'oot-sheets', 'oot-tablet', 'oot-sideways'], JS = ['oot-brand', 'oot-tablet', 'oot-lyrics', 'oot-stage-mode', 'oot-stage-click', 'oot-stage-voice', 'oot-stage-settings', 'oot-stage-tempo', 'oot-stage-lyrics', 'oot-close'];
const FONTS = process.env.OOT_FONTS && fs.existsSync(process.env.OOT_FONTS) ? fs.readFileSync(process.env.OOT_FONTS, 'utf8') : '';

/** In the page: open Stage mode on an invented song. o: { bpm, ts, lines, first (seconds before line 1), gap, bars, settle, mode } */
function stage(o) {
  o = Object.assign({ bpm: 120, ts: '4/4', lines: 80, first: 0, gap: 3, bars: 3, settle: 1, mode: 'visual' }, o);
  const A = ['Fog on the water, the ferry runs slow', 'Radio humming a tune that we know', 'You with your coat on your arm', 'Me with my hand on the wheel and the road going under the bridge', 'Harbor lights, carry me home', 'Over the water, over the foam'];
  const parts = [], times = [];
  for (let i = 0; i < o.lines; i++) { if (i % 8 === 0) parts.push({ label: i % 16 ? 'Chorus' : 'Verse ' + (i / 16 + 1), lines: [] }); parts[parts.length - 1].lines.push(A[i % A.length]); times.push(o.first + i * o.gap); }
  if (o.bpm) window.OOT_STAGE_CLICK.setPrefs({ mode: o.mode, settleBars: o.settle, countBars: o.bars });
  const song = (id, t) => ({ t, libId: id }), lyr = { parts, timing: { t: times }, countSec: 3 };
  window.OOT_STAGE_MODE.open({ key: 'bare' + Math.random(), songs: [song('s1', 'Harbor Lights'), song('s2', 'Midnight Ferry'), song('s3', 'Paper Moon')],
    lookup: (s) => ({ libId: s.libId, bpm: o.bpm || '', ts: o.ts, key: 'G', artist: 'The Fictionals', lyrics: s.libId === 's3' ? null : lyr }) });
}

export async function startStage() {
  const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${FONTS}</style>${CSS.map((x) => `<link rel="stylesheet" href="/css/${x}.css">`).join('')}</head><body><script>var members=[],songDetails={},ME='1';function toast(){}</script>${JS.map((x) => `<script src="/js/${x}.js"></script>`).join('')}<script>window.stage=${stage}</script></body></html>`;
  const srv = http.createServer((q, r) => {
    const u = q.url.split('?')[0]; if (u === '/') { r.setHeader('content-type', 'text/html'); return r.end(page); }
    const f = path.join(ROOT, path.normalize(u)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', /css$/.test(f) ? 'text/css' : /js$/.test(f) ? 'text/javascript' : 'application/octet-stream'); r.end(fs.readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { origin: 'http://127.0.0.1:' + srv.address().port + '/', close: () => new Promise((ok) => srv.close(ok)) };
}

/** A PNG's pixels (8-bit RGB or RGBA): { w, h, at(x, y) -> [r, g, b] }. */
export function pixels(buf) {
  let p = 8, w = 0, h = 0, ch = 4; const idat = [];
  while (p < buf.length) {
    const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n); p += 12 + n;
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = d[9] === 6 ? 4 : 3; if (d[8] !== 8 || d[12]) throw new Error('png kind'); } else if (t === 'IDAT') idat.push(d);
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), row = w * ch, out = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= ch ? out[y * row + x - ch] : 0, b = y ? out[(y - 1) * row + x] : 0, c = x >= ch && y ? out[(y - 1) * row + x - ch] : 0;
      let e = 0; if (f === 1) e = a; else if (f === 2) e = b; else if (f === 3) e = (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); e = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * row + x] = (raw[y * (row + 1) + 1 + x] + e) & 255;
    }
  }
  return { w, h, at: (x, y) => { const i = Math.min(h - 1, Math.round(y)) * row + Math.min(w - 1, Math.round(x)) * ch; return [out[i], out[i + 1], out[i + 2]]; } };
}
