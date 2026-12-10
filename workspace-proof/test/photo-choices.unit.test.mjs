// PHOTO-CHOOSER unit test (Galaxy review, Dec 10): the three rows every image sheet shows, in order, with the accept
// values that decide what Chrome on Android opens, and which picked files are turned away (js/oot-photo-choices.js).
// No shortcuts: the module the app loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../../js/oot-photo-choices.js');

test('PC-U1 three rows in order: Files (Gallery, Dropbox), camera, recent photos', () => {
  assert.deepEqual(P.ROWS.map((r) => r.title), ['🖼️ Choose a photo', '📷 Take a new photo', '⚡ Recent photos']);
  const h = P.html({ rowClass: 'med-pick-row', chooseClass: 'med-file med-file-any' });
  const inputs = [...h.matchAll(/<input type="file" class="([^"]+)" accept="([^"]+)"( capture="([^"]+)")?/g)].map((m) => [m[1], m[2], m[4] || null]);
  assert.deepEqual(inputs, [
    ['pc-file pc-file-choose med-file med-file-any', 'image/*,application/pdf', null],
    ['pc-file pc-file-camera', 'image/*', 'environment'],
    ['pc-file pc-file-recent', 'image/*', null]
  ]);
  assert.match(h, /Tap Files, then ☰ at the top left, then Gallery\. Dropbox shows with its blue icon\./);
  assert.match(h, /Files → ☰ → Gallery<\/span><span class="pc-hint-2">To leave without picking: ☰ → Recent, then swipe back\./);
  assert.doesNotMatch(h, /Gallery or another|Pictures on this phone|Dropbox, Drive or another/);
  assert.match(P.html({ capture: 'user' }), /capture="user"/);
  assert.match(P.html({ chooseTitle: '🖼️ Choose the poster image' }), /🖼️ Choose the poster image/);
});

test('PC-U2 a PDF or a document is turned away; photos (HEIC included, for its own message) go on', () => {
  assert.equal(P.notPhoto({ type: 'application/pdf', name: 'set-times.pdf' }), true);
  assert.equal(P.notPhoto({ type: '', name: 'notes.docx' }), true);
  for (const f of [{ type: 'image/jpeg', name: 'a.jpg' }, { type: '', name: 'b.PNG' }, { type: '', name: 'c.heic' }, { type: 'image/heic', name: 'd' }]) assert.equal(P.notPhoto(f), false, f.name);
  assert.equal(P.NOT_PHOTO, 'Please pick a photo (JPG, PNG or WebP).');
});
