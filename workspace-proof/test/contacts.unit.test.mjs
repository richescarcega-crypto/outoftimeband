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
