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
  const h = P.html({ rowClass: 'med-pick-row', chooseClass: 'med-file med-file-any', platform: 'android' });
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

// PICKER-PLATFORM (content audit, Dec 24): the Files → ☰ → Gallery steps are Android's; an iPhone and a computer get their own words.
test('PC-U9 each platform gets its own words; the Files hint is Android only', () => {
  const GALAXY = 'Mozilla/5.0 (Linux; Android 14; SM-S921U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36';
  assert.equal(P.platform({ userAgent: GALAXY, maxTouchPoints: 5 }), 'android');
  assert.equal(P.platform({ userAgent: IPHONE, maxTouchPoints: 5 }), 'ios');
  assert.equal(P.platform({ userAgent: IPAD, maxTouchPoints: 5 }), 'ios', 'an iPad says Macintosh but has touch');
  assert.equal(P.platform({ userAgent: IPAD, maxTouchPoints: 0 }), 'other', 'a Mac');
  assert.equal(P.platform({ userAgent: LINUX, maxTouchPoints: 0 }), 'other', 'a computer');
  const ios = P.html({ platform: 'ios' });
  assert.match(ios, /Tap Photo Library, or Choose File for iCloud Drive and Dropbox\./);
  assert.doesNotMatch(ios, /Gallery|☰|Swipe back/);
  assert.doesNotMatch(ios, /pc-hint/);
  const other = P.html({ platform: 'other' });
  assert.match(other, /Pick one from your photos or files\./);
  assert.doesNotMatch(other, /Gallery|☰|Swipe back|pc-hint/);
  assert.match(P.html({ platform: 'android' }), /class="pc-hint"/);
});

test('PC-U3 MEDIA-SHEET-SIMPLE: a sheet can set the rows\' order and titles, and keep a sub-line only where it helps', () => {
  const h = P.html({ labelClass: 'med2-mrow', chooseClass: 'med-file med-file-any', platform: 'android', order: ['camera', 'choose', 'recent'],
    titles: { camera: '📷 Take a photo', choose: '🖼️ Choose from phone', recent: '⚡ Recent photos' }, subsFor: ['choose'] });
  const titles = [...h.matchAll(/<span class="med-pick-t">([^<]+)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(titles, ['📷 Take a photo', '🖼️ Choose from phone', '⚡ Recent photos']);
  const inputs = [...h.matchAll(/<input type="file" class="([^"]+)" accept="([^"]+)"( capture="([^"]+)")?/g)].map((m) => [m[1], m[2], m[4] || null]);
  assert.deepEqual(inputs, [
    ['pc-file pc-file-camera', 'image/*', 'environment'],
    ['pc-file pc-file-choose med-file med-file-any', 'image/*,application/pdf', null],
    ['pc-file pc-file-recent', 'image/*', null]
  ], 'each row keeps its own input and accept values in its new place');
  assert.match(h, /Tap Files, then ☰ at the top left, then Gallery/, 'Choose from phone keeps its Android steps');
  assert.doesNotMatch(h, /Use the camera now|Quick list of your latest photos/, 'the camera and recent rows drop their sub-lines');
  assert.match(h, /class="med2-mrow med-pick pc-pick pc-pick-camera"/);
  // Defaults unchanged for every other sheet.
  const d = P.html({ platform: 'android' });
  assert.deepEqual([...d.matchAll(/<span class="med-pick-t">([^<]+)<\/span>/g)].map((m) => m[1]), P.ROWS.map((r) => r.title));
  assert.match(d, /Use the camera now\./);
});
