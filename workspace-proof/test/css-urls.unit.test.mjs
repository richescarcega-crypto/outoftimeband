// Unit test CSS-URLS (ARCH-INDEX-SPLIT, Dec 21): styles moved out of index.html into css/ resolve their image paths from
// the css/ folder, so a path copied over unchanged would point at a missing file and the picture would silently vanish.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('CU1 every image a style file points to exists (paths count from the style file\'s own folder)', () => {
  const files = ['css', '.'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.css')).map((f) => path.join(d, f)));
  const missing = [];
  let checked = 0;
  for (const f of files) {
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of text.matchAll(/url\(\s*["']?([^"')]+?)["']?\s*\)/g)) {
      const u = m[1].trim();
      if (/^(data:|https?:|\/\/|#)/.test(u)) continue;
      checked++;
      const target = path.resolve(ROOT, path.dirname(f), u.split(/[?#]/)[0]);
      if (!fs.existsSync(target)) missing.push(f + ' → ' + u);
    }
  }
  assert.ok(checked >= 4, 'the moved styles\' images are among those checked (' + checked + ')');
  assert.deepEqual(missing, []);
});

test('CU2 index.html keeps no style block of its own: the app\'s styles live in css/oot-app.css and css/oot-accounts.css', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const head = html.slice(0, html.indexOf('<body'));
  assert.doesNotMatch(head, /<style>/, 'no inline style block in the page head');
  const a = head.indexOf('href="css/oot-app.css"'), b = head.indexOf('href="css/oot-accounts.css"'), c = head.indexOf('href="css/oot-sheets.css"');
  assert.ok(a > 0 && a < b && b < c, 'same order as before: main styles, then accounts, then the later style files');
});
