// WORD-PHOTO (request 502, the bandleader: "Do not use the word picture"): what people read in the app says photo.
// Search words may keep "picture", so a person who types it still finds the right screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
test('WORD-PHOTO no button, note or label in the app says picture', () => {
  const bad = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter((n) => n.endsWith('.js') && n !== 'oot-release-notes.js')) {
    fs.readFileSync(path.join(ROOT, 'js', f), 'utf8').split('\n').forEach((l, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(l) || /\bwords: '/.test(l) || (f === 'oot-help.js' && /^    '[a-z-]+': '[a-z ]+',?$/.test(l))) return;
      const code = l.replace(/(^|\s)\/\/ .*$/, '').replace(/__home-pictures|'band-pictures'|picture: true/g, '');
      if (/\bpictures?\b/i.test(code)) bad.push(`${f}:${i + 1} ${code.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(bad, []);
});
