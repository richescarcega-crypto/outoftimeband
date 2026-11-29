// Unit tests for js/oot-drafts.js (per account, band and conversation; phone-only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const D = require(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../js/oot-drafts.js'));
function mem() {
  const m = new Map();
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

test('DR1 one draft per account, band and conversation', () => {
  const s = mem();
  D.save(s, 'uid-dana', 'alpha', 'band', 'bring the capo');
  D.save(s, 'uid-dana', 'alpha', 'a1', 'borrow your tuner?');
  D.save(s, 'uid-dana', 'bravo', 'band', 'hello bravo');
  assert.equal(D.load(s, 'uid-dana', 'alpha', 'band'), 'bring the capo');
  assert.equal(D.load(s, 'uid-dana', 'alpha', 'a1'), 'borrow your tuner?');
  assert.equal(D.load(s, 'uid-dana', 'bravo', 'band'), 'hello bravo');
  assert.equal(D.load(s, 'uid-dana', 'bravo', 'a1'), '', 'same member id in another band is another conversation');
  assert.equal(D.load(s, 'uid-other', 'alpha', 'band'), '', 'another account sees nothing');
  D.save(s, 'uid-dana', 'alpha', 'band', '   ');
  assert.equal(D.load(s, 'uid-dana', 'alpha', 'band'), '', 'blank clears');
  assert.equal(D.key('', 'alpha', 'band'), '', 'no account, no draft');
});
test('DR2 sign-out and lost access remove only that account\'s drafts', () => {
  const s = mem();
  D.save(s, 'uid-dana', 'alpha', 'band', 'a'); D.save(s, 'uid-dana', 'bravo', 'band', 'b'); D.save(s, 'uid-emery', 'bravo', 'band', 'e');
  s.setItem('oot_last_band', 'alpha');
  assert.equal(D.keepOnlyBands(s, 'uid-dana', ['alpha']), 1, 'left BRAVO');
  assert.equal(D.load(s, 'uid-dana', 'bravo', 'band'), '');
  assert.equal(D.load(s, 'uid-emery', 'bravo', 'band'), 'e');
  assert.equal(D.clearAccount(s, 'uid-dana'), 1);
  assert.equal(D.load(s, 'uid-dana', 'alpha', 'band'), '');
  assert.equal(D.load(s, 'uid-emery', 'bravo', 'band'), 'e');
  assert.equal(s.getItem('oot_last_band'), 'alpha', 'other settings untouched');
});
test('DR3 destination check: same band and same conversation only', () => {
  assert.equal(D.sameDestination({ bandId: 'alpha', to: 'band' }, { bandId: 'alpha', to: 'band' }), true);
  assert.equal(D.sameDestination({ bandId: 'alpha', to: 'band' }, { bandId: 'bravo', to: 'band' }), false);
  assert.equal(D.sameDestination({ bandId: 'alpha', to: 'a1' }, { bandId: 'alpha', to: 'band' }), false);
  assert.equal(D.sameDestination(null, { bandId: 'alpha', to: 'band' }), false);
  assert.equal(D.thread(undefined), 'band');
});
test('DR4 storage failures (private mode) never throw', () => {
  const bad = { get length() { throw new Error('x'); }, getItem() { throw new Error('x'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); }, key() { throw new Error('x'); } };
  assert.equal(D.save(bad, 'u', 'b', 'band', 'hi'), false);
  assert.equal(D.load(bad, 'u', 'b', 'band'), '');
  assert.equal(D.clearAccount(bad, 'u'), 0);
});
