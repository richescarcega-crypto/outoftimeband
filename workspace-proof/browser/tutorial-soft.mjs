// SOFT-FRAMES (find-your-way timing review, Dec 29: "two smeared frames at 0:09.5 and 0:29.0"): the phones' recorder
// (Playwright's VP8 webm) writes a whole new picture every 5.12 s, coarse at first and sharp again one to three frames
// later. On film that is a blink of blur. The cut leaves those frames out, so the sharp frame before is held 0.04–0.12 s.
import { spawnSync, execFileSync } from 'node:child_process';
const EDGE = '0 -1 0 -1 4 -1 0 -1 0';
/** Which frames of `v` (each frame's sharpness) are soft: `keys` are the whole new pictures' places in it. A frame counts
 *  only when the frames before it and after it are both sharper, so a real change of screen is never left out. */
export function softIn(v, keys = []) {
  const out = new Set();
  for (const k of keys) {
    if (k < 1) continue;
    const lim = 0.96 * Math.min(v[k - 1], Math.max(...v.slice(k, k + 9)));
    for (let i = k; i < Math.min(k + 6, v.length) && v[i] < lim; i++) out.add(i);
  }
  for (let i = 2; i + 1 < v.length; i++) if (v[i] < 0.85 * Math.min(Math.max(v[i - 2], v[i - 1]), Math.max(...v.slice(i + 1, i + 4)))) out.add(i);
  return [...out].sort((a, b) => a - b);
}
/** The soft frames' times in a recording. */
export function softFrames(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', file, '-vf', `scale=412:-2,format=gray,convolution=${[EDGE, EDGE, EDGE, EDGE].join(':')},signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-`, '-an', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const t = [...r.stdout.matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1]), v = [...r.stdout.matchAll(/YAVG=([\d.]+)/g)].map((m) => +m[1]);
  if (!t.length || t.length !== v.length) throw new Error(`SOFT-FRAMES: ${file} could not be measured`);
  const ks = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time,flags', '-of', 'csv=p=0', file], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').filter((x) => /,K/.test(x)).map(parseFloat);
  return softIn(v, ks.map((k) => t.findIndex((x) => Math.abs(x - k) < 0.02)).filter((i) => i > 0)).map((i) => t[i]);
}
/** The filter that leaves them out of the section [s, e] (its own clock starts at 0), or ''. Its first frame always stays. */
export function withoutSoft(times, s, e) {
  const xs = times.filter((t) => t > s + 0.06 && t < e).map((t) => t - s);
  return xs.length ? `select='not(${xs.map((t) => `between(t,${(t - 0.019).toFixed(3)},${(t + 0.019).toFixed(3)})`).join('+')})',` : '';
}
