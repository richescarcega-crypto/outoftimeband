// WINDOWS-CENTRED (the bandleader, Dec 29): "they can't be sitting at the bottom of the screen ... they should be centered or
// even a little higher." Every full-screen overlay that holds a window centres it. Reads the app's own CSS and the styles its
// scripts add; a new window placed at the bottom fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const files = ['index.html', ...['css', 'js'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.(css|js)$/.test(f)).map((f) => d + '/' + f))];

test('WIN1 no window opens at the bottom of the screen', () => {
  const low = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
    // One declaration block: a CSS rule's body, an inline style, or a cssText string.
    for (const m of text.matchAll(/[^{}'"`]*position:\s*fixed[^{}'"`]*/g)) {
      if (/align-items:\s*(flex-)?end/.test(m[0])) low.push(f + ': ' + m[0].trim().slice(0, 90));
    }
    for (const m of text.matchAll(/([^{}'"`]*(?:-ov|-sheet|-modal|-backdrop|overlay)[^{}'"`\s]*)\s*\{([^{}]*align-items:\s*(?:flex-)?end[^{}]*)\}/g)) {
      if (!/\s/.test(m[1].trim())) low.push(f + ': ' + m[1].trim());
    }
  }
  assert.deepEqual(low, []);
});
