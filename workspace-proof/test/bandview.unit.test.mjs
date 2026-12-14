// Unit tests: "How your bandmates see you" pure helpers (js/oot-bandview.js). No Firestore, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BV = require('../../js/oot-bandview.js');

test('BV-U1 Read by faces: the photo when there is one, initials otherwise, names escaped', () => {
  const html = BV.faceList([{ id: 'a', name: 'Rowan Example', color: '#f5c518' }, { id: 'b', name: 'Sam <b>Example</b>' }], (m) => (m.id === 'a' ? 'data:image/png;base64,AAA' : ''));
  assert.match(html, /^<span class="oot-bv-chip"><img class="oot-bv-face" alt="" width="22" height="22" src="data:image\/png;base64,AAA">Rowan Example<\/span>, /);
  assert.match(html, /<span class="oot-bv-face oot-bv-ini" aria-hidden="true" data-i="S&lt;" style="background:#4a9eff"><\/span>Sam &lt;b&gt;Example&lt;\/b&gt;<\/span>$/);
  assert.equal(BV.faceList([], () => ''), '');
});

test('BV-U2 initials: first and last name, one name, empty', () => {
  assert.equal(BV.initials('Rowan Example'), 'RE');
  assert.equal(BV.initials('Cher'), 'C');
  assert.equal(BV.initials('  Mary Ann  Smith '), 'MS');
  assert.equal(BV.initials(''), '?');
});

test('BV-U3 nothing is pending until a save (and no DOM needed to load)', () => {
  assert.equal(BV.isPending(), false);
  assert.equal(BV.mount(null, 'b1'), null);
});
