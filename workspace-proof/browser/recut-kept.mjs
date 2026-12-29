// Re-cut a kept take (OOT_TUTORIAL_KEEP) with the current kit: same footage, same timings, no new filming. For a change
// to the cut alone (the badge, the Up next card, the whose-phone splash going away).
//   OOT_TUTORIAL_NARRATION_ROOT=<narration> node browser/recut-kept.mjs <keep dir>/<slug> [<recording log>]
// The kept cut.json holds the footage, the cues, the segments and (since Dec 13) the logged VIDEO-DRIFT markers. A take
// kept before then has no markers in it: pass its recording log, and the "markers logged at …" lines are read from it
// (the times the phones logged, to 0.01 s). A take with no markers at all can't be checked for drift: re-film it.
import fs from 'node:fs';
import path from 'node:path';
import { lesson, cut2, anchors, CAST } from './tutorial-kit.mjs';

const [dir, log] = process.argv.slice(2);
const slug = path.basename(dir);
const kept = JSON.parse(fs.readFileSync(path.join(dir, 'cut.json'), 'utf8'));
let marks = kept.anchors;
if (!marks) {
  if (!log) throw new Error(`${slug}: this take kept no markers; pass its recording log`);
  marks = {};
  const text = fs.readFileSync(log, 'utf8');
  for (const who of Object.keys(kept.src)) {
    const m = text.match(new RegExp(`VIDEO-DRIFT ${slug} ${who}: markers? logged at ([\\d., ]+) s;`));
    if (!m) throw new Error(`${slug} ${who}: no logged markers in ${log} (a take from before the markers: re-film it)`);
    const ts = m[1].split(',').map(Number);
    const start = kept.segs.find((g) => g.who === who && g.startMark);
    marks[who] = ts.map((t) => (start && Math.abs(start.startMark.t - t) < 0.01 ? start.startMark : { kind: 'end', t, e: Math.max(...kept.segs.filter((g) => g.who === who && g.e < t).map((g) => g.e)) }));
  }
}
anchors(marks);
// A whose-phone badge the test added at run time (kept with the take since Dec 13), or given in the kept cut.json.
for (const [who, c] of Object.entries(kept.cast || {})) if (c && !CAST[who]) CAST[who] = c;
const L = lesson(slug, { v2: true });
if (kept.upNextAt) L.upNextAt = kept.upNextAt;   // UP-NEXT-AT, kept with the take or set in its cut.json
console.log(`[RECUT ${slug}]`, JSON.stringify(cut2(L, kept.src, kept.cues, kept.segs)));
