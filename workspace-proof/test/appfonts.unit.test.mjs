// REAL-FONTS: a lesson shows the app in its own lettering, from saved copies, and the check fails without them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FACES, FONT_CSS, fontAnswer, fontProblems, missingFaces, readScene, realFonts } from '../browser/appfonts.mjs';
import { CTX, CTX2 } from '../browser/tutorial-kit.mjs';

const index = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const link = /https:\/\/fonts\.googleapis\.com\/css2[^"]+/.exec(index)[0];

test('REAL-FONTS the saved faces are the ones index.html asks for', () => {
  const want = [...link.matchAll(/family=([^:&]+)(?::wght@([\d;]+))?/g)].flatMap(([, n, w]) => (w || '400').split(';').map((x) => `${x} 16px '${n.replace(/\+/g, ' ')}'`));
  assert.equal(want.length, 7);
  assert.deepEqual([...FACES].sort(), want.sort());
});
test('REAL-FONTS the stylesheet and every font file in it are answered from the saved copies', () => {
  assert.match(fontAnswer(link).body, /Russo One/);
  const urls = [...new Set(FONT_CSS.match(/https:\/\/fonts\.gstatic\.com\/[^)]+/g))];
  assert.ok(urls.length >= 3);
  for (const u of urls) assert.equal(fontAnswer(u).body.subarray(0, 4).toString(), 'wOF2', u);
  assert.equal(fontAnswer('https://fonts.gstatic.com/s/other/v1/x.woff2'), null);
  assert.equal(fontAnswer('https://example.com/css2'), null);
});
test('REAL-FONTS every lesson phone asks for them', () => { assert.equal(CTX.appFonts, true); assert.equal(CTX2.appFonts, true); });
test('REAL-FONTS a phone without the faces stops the take, and one with them goes on', async () => {
  await assert.rejects(realFonts({ evaluate: async () => ["400 16px 'Russo One'"] }, 'Pat'), /REAL-FONTS Pat.*Russo One/);
  await realFonts({ evaluate: async () => [] }, 'Pat');
});
test('REAL-FONTS a face the page has no copy of, is still fetching or failed to fetch is missing; one no text uses is not', () => {
  const was = globalThis.document, at = (status) => { globalThis.document = { fonts: status ? [{ family: '"Exo 2"', weight: '400', status }] : [] }; return missingFaces(["400 16px 'Exo 2'"]).length; };
  try { assert.deepEqual([at(null), at('loading'), at('error'), at('unloaded'), at('loaded')], [1, 1, 1, 0, 0]); } finally { globalThis.document = was; }
});
test('REAL-FONTS a scene without them, or one that could not be read, is a fault', () => {
  assert.deepEqual(fontProblems([{ who: 'pat', n: 1, missing: [] }]), []);
  assert.match(fontProblems([{ who: 'sam', n: 2, missing: ["400 16px 'Exo 2'"] }])[0], /sam scene 2.*Exo 2/);
  assert.match(fontProblems([{ who: 'sam', n: 3, missing: null }])[0], /couldn't be read/);
});
test('REAL-FONTS a page read while it reloads is read again, and one that never can be is a fault', async () => {
  let n = 0; const page = { isClosed: () => false, evaluate: async () => { if (n++ < 1) throw new Error('Execution context was destroyed'); return []; } };
  assert.deepEqual(await readScene(page), []);
  assert.equal(await readScene({ isClosed: () => false, evaluate: async () => { throw new Error('x'); } }, 2), null);
});
