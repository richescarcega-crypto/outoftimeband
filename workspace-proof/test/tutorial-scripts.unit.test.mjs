// Unit tests TUT-RECUT (the bandleader, Dec 12: "there's duplication… at the end of every video it should lead to the
// next video"). Reads every recorded lesson's narration script (docs/.../samples/tutorials/<file>/script.json) in the
// order Help plays them and checks:
//   TS1 each video ends by naming the lesson Help plays next ("Next: <title>."), and the last one says it's the last;
//   TS2 no two videos teach the same run of taps (three or more tapped labels in a row, in the same order).
// Until the recut lands, OOT_TUT_RECUT_STRICT is unset and both report what's wrong as a todo instead of failing;
// the recut sets `strict: true` below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const H = require('../../js/oot-help.js');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SAMPLES = path.join(ROOT, 'docs/audit/2026-11-29-app-audit/samples/tutorials');
const strict = process.env.OOT_TUT_RECUT_STRICT === '1';
const opts = strict ? {} : { todo: 'TUT-RECUT: the videos are being recut' };

const lessons = H.order(H.TUTORIALS, {});
const scriptOf = (l) => {
  const f = path.join(SAMPLES, l.file.replace(/^tutorials\//, ''), 'script.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
};
const lastLine = (s) => (s && s.lines.length ? s.lines[s.lines.length - 1].text.trim() : '');

test('TS0 every recorded lesson has its narration script', () => {
  const missing = lessons.filter((l) => !scriptOf(l)).map((l) => l.id);
  // share-rehearsal is rendered from stills (tools/tutorials/render-share-rehearsal.py) and goes in the recut.
  assert.deepEqual(missing.filter((id) => id !== 'share-rehearsal'), []);
});

test('TS1 each video ends by saying which lesson comes next in Help', opts, () => {
  const bad = [];
  lessons.forEach((l, i) => {
    const s = scriptOf(l); if (!s) return;
    const nx = lessons[i + 1], said = lastLine(s);
    const want = nx ? 'Next: ' + nx.title + (/[?!.]$/.test(nx.title) ? '' : '.') : 'That\'s every lesson. Help is always in the three dots on Home.';
    if (said !== want) bad.push(`${l.id}: ends "${said}" — should end "${want}"`);
  });
  assert.deepEqual(bad, []);
});

test('TS2 no two videos teach the same run of three taps', opts, () => {
  const runs = new Map(), bad = [];
  for (const l of lessons) {
    const s = scriptOf(l); if (!s) continue;
    const taps = s.lines.flatMap((x) => x.taps || []).map((t) => t.toLowerCase());
    const seen = new Set();
    for (let i = 0; i + 3 <= taps.length; i++) {
      const k = taps.slice(i, i + 3).join(' › ');
      if (seen.has(k)) continue; seen.add(k);
      if (runs.has(k) && runs.get(k) !== l.id) bad.push(`${l.id} repeats ${runs.get(k)}: ${k}`); else runs.set(k, l.id);
    }
  }
  assert.deepEqual(bad, []);
});
