// FIRST-OPEN-SPEED: the published copy's scripts and styles are trimmed (production/trim.mjs) and still the same code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { trimText, trimHtml } from '../../production/trim.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('TRIM1 every script and style trims, every script still parses, and every top-level function keeps its name', () => {
  let before = 0, after = 0;
  for (const dir of ['js', 'css']) for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!/\.(js|css)$/.test(f) || /\.min\./.test(f)) continue;
    const src = fs.readFileSync(path.join(ROOT, dir, f), 'utf8'), out = trimText(dir + '/' + f, src);
    before += gzipSync(src).length; after += gzipSync(out).length;
    if (dir === 'css') continue;
    assert.doesNotThrow(() => new vm.Script(out, { filename: f }), f);
    for (const m of src.matchAll(/^(?:async )?function\*? *([\w$]+)\s*\(/gm)) assert.ok(out.includes('function ' + m[1] + '(') || out.includes('function*' + m[1] + '('), f + ' keeps ' + m[1]);
  }
  assert.ok(after < before * 0.8, 'at least a fifth smaller to download: ' + before + ' → ' + after);
});

test('TRIM2 a file that is not valid code stops the build', () => {
  assert.throws(() => trimText('js/broken.js', 'function ( {'));
});

test('TRIM3 both builds trim, after What\'s New is dated', () => {
  for (const f of ['production/build-live.mjs', 'staging/build-staging.mjs']) {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(s.indexOf('= trimBuild(') > s.indexOf('= releaseNotesForBuild('), f);
  }
});

test('TRIM4 the page loses its comments only: every tag, script and style is still there', () => {
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), out = trimHtml(src);
  const bare = (h) => h.replace(/<(script|style|textarea|pre)\b[\s\S]*?<\/\1>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const tags = (h) => bare(h).match(/<[a-z\/][^>]*>/gi);
  const code = (h) => h.match(/<(script|style|textarea|pre)\b[\s\S]*?<\/\1>/gi);
  assert.deepEqual(tags(out), tags(src));
  assert.deepEqual(code(out), code(src));
  assert.ok(!/<!--/.test(out.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')));
  assert.ok(out.length < src.length * 0.7);
  assert.equal(trimHtml('<p>a<!-- x --></p><script>var s="<!-- keep -->";</script>'), '<p>a</p><script>var s="<!-- keep -->";</script>');
});

test('TRIM5 the original band\'s logo pictures load only where they are shown', () => {
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const imgs = src.match(/<img\b[^>]*(?:Logo-display\.png|logo\.jpg)[^>]*>/g);
  assert.ok(imgs.length >= 8);
  for (const i of imgs) assert.match(i, /loading="lazy"/);
});
