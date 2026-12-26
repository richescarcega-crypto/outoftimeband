// CONTACT-ROLES / CONTACT-TAP unit test: role groups, call/text/email links in the preferred order, the website link,
// venue suggestions and the line Pick from Contacts writes (js/oot-contacts.js). No shortcuts: the module the app loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const C = require('../../js/oot-contacts.js');

test('CT-U1 a chip label, a role typed before the chips, and one of the band\'s own', () => {
  assert.deepEqual(C.ROLES.map((r) => r.label), ['Venue / talent buyer', 'Booker / agent', 'Promoter', 'Sound engineer', 'Lighting', 'Stage manager', 'Photo / video']);
  for (const r of C.ROLES) assert.equal(C.roleGroup(r.label), r.k);
  const table = [['Sound', 'sound'], ['FOH engineer', 'sound'], ['Lighting, rigging', 'lighting'], ['Talent buyer', 'venue'],
    ['Booking agent', 'booker'], ['promoter', 'promoter'], ['Videographer', 'photo'], ['Stage manager', 'stage'], ['Merch table', 'other'], ['', ''], [null, '']];
  for (const [role, k] of table) assert.equal(C.roleGroup(role), k, role);
});

test('CT-U2 call, text and email links; the preferred one first; none without a number or address', () => {
  const c = { name: 'Pat', ph: '(555) 010-0100', em: 'pat@example.test' };
  assert.deepEqual(C.actions(c).map((a) => [a.kind, a.href, a.pref]), [['call', 'tel:5550100100', false], ['text', 'sms:5550100100', false], ['email', 'mailto:pat@example.test', false]]);
  assert.deepEqual(C.actions({ ...c, pref: 'email' }).map((a) => a.kind), ['email', 'call', 'text']);
  assert.deepEqual(C.actions({ ...c, pref: 'text' }).map((a) => a.kind), ['text', 'call', 'email']);
  assert.equal(C.actions({ ...c, pref: 'text' })[0].pref, true);
  assert.deepEqual(C.actions({ ph: '+44 20 7946 0000' }).map((a) => a.href), ['tel:+442079460000', 'sms:+442079460000']);
  assert.deepEqual(C.actions({ em: 'not an address' }), []);
  assert.deepEqual(C.actions({}), []);
});

test('CT-U3 website / social: http(s) only, a bare domain gets https, anything else stays text', () => {
  assert.equal(C.webHref('instagram.com/thelanternroom'), 'https://instagram.com/thelanternroom');
  assert.equal(C.webHref('https://example.test/band'), 'https://example.test/band');
  assert.equal(C.webHref('javascript:alert(1)'), null);
  assert.equal(C.webHref('@patpromotes'), null);
  assert.equal(C.webHref('two words'), null);
  assert.equal(C.webHref(''), null);
});

test('CT-U4 venue suggestions and the Pick from Contacts line', () => {
  const names = ['Harbor Lights Hall', 'The Lantern Room', 'harbor lights hall', 'Marigold Hall'];
  assert.deepEqual(C.venueMatches(names, '', 4), ['Harbor Lights Hall', 'Marigold Hall', 'The Lantern Room']);
  assert.deepEqual(C.venueMatches(names, 'hall', 4), ['Harbor Lights Hall', 'Marigold Hall']);
  assert.deepEqual(C.venueMatches(names, 'Marigold Hall', 4), [], 'the exact name typed: nothing left to suggest');
  assert.equal(C.pickLine({ name: 'Pat', ph: '555-0100', em: 'pat@example.test' }), 'Pat · 555-0100 · pat@example.test');
  assert.equal(C.pickLine({ name: 'Lee' }), 'Lee');
});

test('CT-U6 MATES-CONTACTS-COMPACT: A to Z by first name, letters, search and the thresholds', () => {
  assert.equal(C.SEARCH_FROM, 8); assert.equal(C.AZ_FROM, 15);
  const list = [{ id: 3, name: 'Zoe Hart' }, { id: 1, name: 'the Velvet Room' }, { id: 2, name: 'ana Ruiz' }, { id: 4, name: 'Émile Ford' }, { id: 5, name: '3 Doors Sound' }, { id: 6, name: 'Ana Ruiz' }];
  assert.deepEqual(C.sorted(list).map((c) => c.id), [5, 2, 6, 4, 1, 3], 'first name A to Z, case and accents ignored, "The" skipped, ties by id');
  assert.deepEqual(list.map((c) => c.id), [3, 1, 2, 4, 5, 6], 'the band\'s own array is not reordered');
  assert.deepEqual(['Zoe', 'the Velvet Room', 'Émile', '3 Doors', '', null].map(C.letterOf), ['Z', 'V', 'E', '#', '#', '#']);
  // Words that start a word, in any order; highlights merge.
  assert.deepEqual(C.hits('Rafael Ortega', 'ort raf'), [[0, 3], [7, 10]]);
  assert.equal(C.hits('Sara Lee', 'ra'), null, 'not the middle of a word');
  assert.deepEqual(C.hits('Uma Rao', 'ra'), [[4, 6]]);
  const q = { name: 'Quinn Avery', role: 'Radio DJ', org: 'KXRT 98.1', ph: '(555) 010-4000', em: 'quinn@example.test' };
  assert.equal(C.matchKind(q, 'qui'), 'name');
  assert.equal(C.matchKind(q, 'ra'), 'other', 'the role');
  assert.equal(C.matchKind(q, 'kxrt'), 'other', 'the venue or company');
  assert.equal(C.matchKind(q, 'example'), 'other', 'the email');
  assert.equal(C.matchKind(q, '010-40'), 'other', 'the phone, typed with a dash');
  assert.equal(C.matchKind(q, '01'), '', 'two digits are not enough for a phone');
  assert.equal(C.matchKind(q, 'zed'), '');
  assert.equal(C.matchKind(q, '  '), 'name', 'an empty search shows everyone');
});
