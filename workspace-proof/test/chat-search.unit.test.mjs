// Unit tests: Chat search and Shared items (js/oot-chat-search.js). Pure; no Firestore.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const CS = require('../../js/oot-chat-search.js');
const row = (id, txt, ms, extra, thread) => ({ m: Object.assign({ id, txt, ts: { toMillis: () => ms } }, extra || {}), thread: thread || 'band' });

test('CS-U1 every word, any order; accents and curly quotes don\'t matter; newest first', () => {
  const rows = [row('a', 'Café gig moved to Friday', 1), row('b', 'Don’t forget the capo', 3), row('c', 'friday at the CAFE, bring cables', 2)];
  assert.deepEqual(CS.search(rows, 'cafe friday').map((r) => r.m.id), ['c', 'a']);
  assert.deepEqual(CS.search(rows, "don't").map((r) => r.m.id), ['b']);
  assert.deepEqual(CS.search(rows, '   ').map((r) => r.m.id), []);
  assert.deepEqual(CS.search([row('d', 'x', 1, { exportFilename: 'Practice_Set_A.csv' })], 'practice_set_a').map((r) => r.m.id), ['d'], 'a shared file\'s name counts');
});
test('CS-U2 the snippet centres on the first word found, with the match marked', () => {
  const s = CS.snippet('We should open the second set with Valerie and close with Proud Mary tonight at the pier', 'valerie', 40);
  assert.equal(s.hit, 'Valerie');
  assert.ok(s.before.startsWith('…') && s.after.endsWith('…'));
});
test('CS-U3 Shared items: setlists (one or all), flyers, links, others; ordinary messages left out', () => {
  const g = CS.shared([row('1', 'Setlist: Practice Set A', 5, { shareType: 'setlist:s1' }), row('2', 'All setlists', 4, { shareType: 'setlists' }), row('3', '', 3, { shareType: 'flyer:g1:2:2026-12-14' }),
    row('4', 'Tickets: https://tickets.example.test/show?x=1.', 2), row('5', 'Song library', 1, { shareType: 'songs' }), row('6', 'see you there', 6)]);
  assert.deepEqual(g.setlist.map((r) => r.m.id), ['1', '2']);
  assert.deepEqual(g.flyer.map((r) => r.m.id), ['3']);
  assert.deepEqual(g.link.map((r) => [r.m.id, r.links[0]]), [['4', 'https://tickets.example.test/show?x=1']], 'a trailing full stop is not part of the link');
  assert.deepEqual(g.other.map((r) => r.m.id), ['5']);
});
