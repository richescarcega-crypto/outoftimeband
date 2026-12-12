// Unit test SCRIPTS-PARSE: every inline <script> in index.html and every js/ file parses. A slip in one line (Dec 12: a
// comment that swallowed the end of a one-line function) stops the whole app from starting; this catches it in a second,
// before any browser test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

const parses = (code, name) => { try { new vm.Script(code, { filename: name }); return null; } catch (e) { return name + ': ' + e.message; } };

test('SP1 every inline script in index.html parses', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const bad = [];
  const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) {
    if (/type=["'](?!text\/javascript|module)/.test(m[1]) || !m[2].trim()) continue;
    const line = html.slice(0, m.index).split('\n').length;
    const err = parses(m[2], 'index.html script at line ' + line); if (err) bad.push(err);
  }
  assert.deepEqual(bad, []);
});

test('SP2 every script in js/ parses', () => {
  const bad = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f); else if (e.name.endsWith('.js')) { const err = parses(fs.readFileSync(f, 'utf8'), path.relative(ROOT, f)); if (err) bad.push(err); }
  });
  walk(path.join(ROOT, 'js'));
  assert.deepEqual(bad, []);
});
