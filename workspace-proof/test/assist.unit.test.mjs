// Unit tests for js/oot-assist.js (ASSIST-P0): the prefill registry and its role checks. No AI, no Firebase.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const A = require(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../js/oot-assist.js'));

/** A registry whose person has `who` as their band role; refusals and opens are recorded. */
function band(who) {
  const log = { opened: [], refused: [] };
  const r = A.create({ role: () => who, refuse: (x) => log.refused.push(x) });
  r.register('gig', { roles: A.LEADERS, deny: 'Only the bandleader (owner or admin) can book gigs.', open: (p) => log.opened.push(['gig', p]) });
  r.register('rehearsal', { roles: A.MEMBERS, open: (p) => log.opened.push(['rehearsal', p]) });
  r.register('suggestSong', { roles: A.MEMBERS, open: (p) => log.opened.push(['suggestSong', p]) });
  r.register('addSongs', { roles: A.LEADERS, deny: 'Only the bandleader adds songs.', suggest: 'suggestSong', toSuggest: (p) => ({ title: p.songs[0] }), open: (p) => log.opened.push(['addSongs', p]) });
  return { r, log };
}

test('AS1 list(role) gives the actions that role may open, in the order they were registered', () => {
  const { r } = band('owner');
  assert.deepEqual(r.list('owner'), ['gig', 'rehearsal', 'suggestSong', 'addSongs']);
  assert.deepEqual(r.list('admin'), ['gig', 'rehearsal', 'suggestSong', 'addSongs']);
  assert.deepEqual(r.list('member'), ['rehearsal', 'suggestSong']);
  assert.deepEqual(r.list('guest'), []);
  assert.deepEqual(r.list(null), []);
});

test('AS2 open checks the role first: a leader opens the form with the prefill; nothing is refused', () => {
  const { r, log } = band('admin');
  assert.deepEqual(r.open('gig', { date: '2027-01-15', venue: 'Elks Lodge' }), { ok: true });
  assert.deepEqual(log.opened, [['gig', { date: '2027-01-15', venue: 'Elks Lodge' }]]);
  assert.equal(log.refused.length, 0);
});

test('AS3 a member asking for a leader-only action is refused with the app\'s permission wording, and the form never opens', () => {
  const { r, log } = band('member');
  const res = r.open('gig', { venue: 'Elks Lodge' });
  assert.deepEqual(res, { ok: false, reason: 'role', suggest: '' });
  assert.equal(log.opened.length, 0);
  assert.equal(log.refused.length, 1);
  assert.equal(log.refused[0].text, 'Only the bandleader (owner or admin) can book gigs.');
  assert.equal(log.refused[0].suggest, '');
});

test('AS4 where a suggest path exists and the role may use it, the refusal offers it, with the prefill turned into a suggestion', () => {
  const { r, log } = band('member');
  const res = r.open('addSongs', { songs: ['Mustang Sally'] });
  assert.equal(res.ok, false);
  assert.equal(res.suggest, 'suggestSong');
  assert.deepEqual(log.refused[0].prefill, { title: 'Mustang Sally' });
  assert.equal(r.suggestFor('addSongs', 'member'), 'suggestSong');
  // A guest may not suggest either: no offer.
  assert.equal(r.suggestFor('addSongs', 'guest'), '');
  const g = band('guest');
  assert.deepEqual(g.r.open('addSongs', { songs: ['x'] }), { ok: false, reason: 'role', suggest: '' });
});

test('AS5 outside a band (no role) nothing opens; an unknown action is reported, not thrown', () => {
  const { r, log } = band(null);
  assert.deepEqual(r.open('rehearsal', {}), { ok: false, reason: 'no-band', suggest: '' });
  assert.equal(log.opened.length, 0);
  assert.deepEqual(r.open('nope', {}), { ok: false, reason: 'unknown' });
});

test('AS6 register refuses a spec without open() or without a known role; roles default to band members', () => {
  const r = A.create({ role: () => 'member' });
  assert.throws(() => r.register('x', {}), /open\(prefill\)/);
  assert.throws(() => r.register('x', { roles: ['boss'], open() {} }), /at least one role/);
  r.register('y', { open() {} });
  assert.deepEqual(r.get('y').roles, ['owner', 'admin', 'member']);
  // Registering again replaces the spec but keeps its place.
  r.register('z', { open() {} });
  r.register('y', { roles: ['owner'], open() {} });
  assert.deepEqual(r.list('owner'), ['y', 'z']);
});

test('AS7 a clean() step runs before the form opens, and before the refusal builds its suggestion', () => {
  const opened = [];
  const r = A.create({ role: () => 'owner' });
  r.register('busy', { clean: (o) => A.pick(o, ['date', 'note'], 11), open: (p) => opened.push(p) });
  r.open('busy', { date: '2027-01-15', note: '  Out of town all weekend  ', secret: 'never passed on' });
  assert.deepEqual(opened, [{ date: '2027-01-15', note: 'Out of town' }]);
});

test('AS8 time24 reads the ways people write a time; a bare evening hour means PM; nonsense is blank', () => {
  assert.equal(A.time24('7'), '19:00');
  assert.equal(A.time24('7pm'), '19:00');
  assert.equal(A.time24('7:30 PM'), '19:30');
  assert.equal(A.time24('10 a.m.'), '10:00');
  assert.equal(A.time24('12am'), '00:00');
  assert.equal(A.time24('12'), '12:00');
  assert.equal(A.time24('19:00'), '19:00');
  assert.equal(A.time24('25:00'), '');
  assert.equal(A.time24('soon'), '');
});

test('AS9 pick keeps known keys only, trimmed and capped; blanks dropped; named nested objects passed whole', () => {
  assert.deepEqual(A.pick({ a: ' x ', b: '', c: null, d: 'no' }, ['a', 'b', 'c']), { a: 'x' });
  assert.deepEqual(A.pick({ terms: { fee: 'flat' }, t: 'abcdef' }, ['terms', 't'], 3, ['terms']), { terms: { fee: 'flat' }, t: 'abc' });
  assert.deepEqual(A.pick(null, ['a']), {});
});

test('AS10 each entry says what its main button starts (request 430), for the Assistant box to tell the person', () => {
  const r = A.create({ role: () => 'owner' });
  r.register('rehearsal', { button: 'Post proposal', sends: 'Sends the proposal to the band: everyone votes.', open() {} });
  assert.deepEqual(r.get('rehearsal'), { action: 'rehearsal', roles: ['owner', 'admin', 'member'], label: 'rehearsal', button: 'Post proposal', sends: 'Sends the proposal to the band: everyone votes.', suggest: '' });
});
