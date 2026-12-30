#!/usr/bin/env node
// Poster frames, lengths and cache revs for the Help lessons (js/oot-help.js).
//
//   node tools/tutorials/posters.mjs          writes tutorials/posters/<file name>.jpg and prints each lesson's len and rev
//   node tools/tutorials/posters.mjs --check  only checks: every listed lesson's len and rev match its .mp4, and its
//                                             poster exists and is at most 60 KB
//
// The poster is a payoff frame near the end: just before the closing "Next: …" caption (template 2, from the lesson's
// .vtt, before the UP NEXT card fades in); else one second before the end of the last phone segment in
// docs/.../samples/tutorials/<slug>/<slug>.json; or the time in AT for the lessons made another way.
// After re-recording a lesson, run this, then copy the printed len and rev into js/oot-help.js.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const H = createRequire(import.meta.url)(path.join(ROOT, 'js', 'oot-help.js'));
const SAMPLES = path.join(ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tutorials');
// Seconds. No segment file for the first one; the others end on a menu, a sheet or a blurred link, so an earlier
// payoff: create-band the new band's Home with its logo and photo;
// chat the band chat with a reply; (build-setlist's pin went with its template-2 re-cut: 0.3 s before "Next:"); share-setlist the stage page with its version.
// book-gig left this list with its template-2 re-take (Dec 14): 0.3 s before "Next:", as the kit cuts it. overview (Dec 14
// re-take) ends on the Help menu itself, so its poster is Pat's Home just after the opening line, before any ring.
const AT = {
  'share-rehearsal-options': 40, 'join-band': 42, 'create-band': 61,
  chat: 47.5, 'share-setlist': 157.5, overview: 4.8,
  contacts: 143.3,   // Marco's card just before its last ring dims the screen; set again when filmed or cut again
  'change-gig': 38.8,   // it ends on a plain Calendar, so its poster is Change the gig
};
const MAX = 60 * 1024;

export function lessons() { return [H.TUTORIALS.overview, ...H.TUTORIALS.topics.flatMap((t) => t.lessons)].filter((l) => l.file); }
export function duration(file) { return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim()); }
export function rev(file) { return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 8); }
export function posterAt(slug, len) {
  if (AT[slug] != null) return AT[slug];
  // Template 2: the payoff screen just before the closing "Next: …" line, when the UP NEXT card fades in.
  const vtt = path.join(ROOT, 'tutorials', slug + '.vtt');
  if (fs.existsSync(vtt)) {
    const cue = fs.readFileSync(vtt, 'utf8').split(/\n\n+/).find((b) => /\nNext:/.test('\n' + b.split('\n').slice(1).join('\n')));
    const m = cue && /^(\d+):(\d+):([\d.]+) -->/.exec(cue);
    if (m) return Math.max(0, Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) - 0.3);
  }
  const j = path.join(SAMPLES, slug, slug + '.json');
  const segs = fs.existsSync(j) ? (JSON.parse(fs.readFileSync(j, 'utf8')).segments || []) : [];
  const last = [...segs].reverse().find((g) => !g.card);
  return last ? Math.max(0, last.off + last.len - 1) : Math.max(0, len - 3);
}
/** A JPEG of the frame at `t`, 412 px wide, as small as it needs to be to stay under 60 KB. */
export function makePoster(mp4, t, out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  for (const q of [5, 7, 9, 11, 14, 18]) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(t), '-i', mp4, '-frames:v', '1', '-vf', 'scale=412:-2', '-q:v', String(q), out]);
    if (fs.statSync(out).size <= MAX) return fs.statSync(out).size;
  }
  throw new Error(out + ' is over 60 KB');
}

/** The CLI (only when run, not when the recording kit imports makePoster). */
function main() {
  const check = process.argv.includes('--check');
  const bad = [];
  for (const l of lessons()) {
    const slug = path.basename(l.file), mp4 = path.join(ROOT, l.file + '.mp4');
    const d = duration(mp4), r = rev(mp4), out = path.join(ROOT, H.posterOf(l));
    if (!check) makePoster(mp4, posterAt(slug, d), out);
    const size = fs.existsSync(out) ? fs.statSync(out).size : 0;
    console.log(`${l.id.padEnd(18)} len '${H.fmtLen(d)}' rev '${r}'  poster ${(size / 1024).toFixed(1)} KB`);
    if (H.fmtLen(d) !== l.len) bad.push(`${l.id}: len is ${l.len} in oot-help.js, the video is ${H.fmtLen(d)}`);
    if (r !== l.rev) bad.push(`${l.id}: rev is ${l.rev} in oot-help.js, the video's is ${r}`);
    if (!size || size > MAX) bad.push(`${l.id}: poster ${size ? 'over 60 KB' : 'missing'}`);
  }
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
