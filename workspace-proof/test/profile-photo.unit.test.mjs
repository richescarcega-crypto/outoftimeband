// Unit tests: the profile photo prompt's rules (js/oot-profile-photo.js). Pure; no Firestore, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const PP = require('../../js/oot-profile-photo.js');

const base = { bandMode: true, bandId: 'b1', uid: 'u1', me: { id: 'u1', name: 'Sam Example' }, linked: [], dismissed: false };
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };

test('PP-U1 a musician in a band with no profile photo is asked; with one, or after Not now, never', () => {
  assert.equal(PP.shouldPrompt(base), true);
  assert.equal(PP.shouldPrompt({ ...base, me: { ...base.me, portraitAssetId: 'a1' } }), false, 'has their own photo');
  assert.equal(PP.shouldPrompt({ ...base, dismissed: true }), false, 'said Not now');
});

test('PP-U2 a photo from the original app (the stand-in linked to the account) counts as theirs', () => {
  assert.equal(PP.shouldPrompt({ ...base, linked: [{ id: 'r968-3', sample: true, portraitAssetId: 'r968-portrait-3' }] }), false);
  assert.equal(PP.shouldPrompt({ ...base, linked: [{ id: 'r968-3', sample: true }] }), true, 'a stand-in with no photo');
});

test('PP-U3 not for sample mates, removed members, the original app\'s band, or before the roster has loaded', () => {
  assert.equal(PP.shouldPrompt({ ...base, me: { ...base.me, sample: true } }), false);
  assert.equal(PP.shouldPrompt({ ...base, me: { ...base.me, status: 'removed' } }), false);
  assert.equal(PP.shouldPrompt({ ...base, bandMode: false }), false);
  assert.equal(PP.shouldPrompt({ ...base, me: null }), false);
  assert.equal(PP.shouldPrompt({ ...base, uid: '' }), false);
});

test('PP-U4 Not now is kept per musician per band; storage that throws (private window) means "not dismissed"', () => {
  const s = store();
  assert.equal(PP.isDismissed(s, 'b1', 'u1'), false);
  PP.dismiss(s, 'b1', 'u1');
  assert.equal(PP.isDismissed(s, 'b1', 'u1'), true);
  assert.equal(PP.isDismissed(s, 'b2', 'u1'), false, 'another band asks again');
  assert.equal(PP.isDismissed(s, 'b1', 'u2'), false, 'another musician on the same phone');
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.doesNotThrow(() => PP.dismiss(broken, 'b1', 'u1'));
  assert.equal(PP.isDismissed(broken, 'b1', 'u1'), false);
  assert.equal(PP.isDismissed(null, 'b1', 'u1'), false);
});

test('PPU5: no prompt while the band still has original-app musicians waiting to be linked', () => {
  const base = { bandMode: true, bandId: 'b1', uid: 'u9', me: { id: 'u9', name: 'Sam' } };
  assert.equal(PP.shouldPrompt({ ...base, members: [{ id: 'r968-3', sample: true, r968Id: 3 }] }), false);
  assert.equal(PP.shouldPrompt({ ...base, members: [{ id: 'r968-3', sample: true, r968Id: 3, status: 'removed' }] }), true);
  assert.equal(PP.shouldPrompt({ ...base, members: [{ id: 's1', sample: true }] }), true);
});
