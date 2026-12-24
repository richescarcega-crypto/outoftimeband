// ASSIST-P2 unit tests: the parts of the Assistant box that decide things without a screen. Setlists from a
// description (OUR song picks from the band's library, the time added up, and an honest note when tempo or energy
// can't be judged), read-only answers from the band's own data, the nearest form for what it can't do, and a
// musician's gig idea worded for Band chat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const UI = require('../../js/oot-assist-ui.js');

const LIB = [
  { id: 1, title: 'Brown Eyed Girl', artist: 'Van Morrison', dur: '3:03', bpm: 150 },
  { id: 2, title: 'Mustang Sally', artist: 'Wilson Pickett', dur: '4:00', bpm: 104 },
  { id: 3, title: 'Superstition', artist: 'Stevie Wonder', dur: '4:26', bpm: 100 },
  { id: 4, title: 'Sweet Home Chicago', artist: 'Blues Brothers', dur: '5:00', bpm: 0 },
  { id: 5, title: 'Get Lucky', artist: 'Daft Punk', dur: '4:08', bpm: 116 },
  { id: 6, title: 'Valerie', artist: 'Amy Winehouse', dur: '3:39', bpm: 120 },
  { id: 7, title: 'At Last', artist: 'Etta James', dur: '3:00', bpm: 60 },
  { id: 8, title: 'September', artist: 'Earth, Wind & Fire', dur: '3:35', bpm: 126 },
  { id: 9, title: 'Uptown Funk', artist: 'Bruno Mars', dur: '4:30', bpm: 115 },
  { id: 10, title: 'Shout', artist: 'Isley Brothers', dur: '', bpm: 130 }
];

test('AUI1 setlist from a description: opener first, closer last, excluded songs out, the time added up within the asked length', () => {
  const r = UI.buildSetlist(LIB, { minutes: 20, opener: 'september', closer: 'shout', exclude: ['Mustang Sally'] });
  const t = r.songs.map((s) => s.title);
  assert.equal(t[0], 'September');
  assert.equal(t[t.length - 1], 'Shout');
  assert.ok(!t.includes('Mustang Sally'));
  assert.equal(new Set(t).size, t.length, 'no song twice');
  assert.ok(r.total <= 20 * 60 + 90 && r.total >= 20 * 60 - 5 * 60, 'about 20 minutes: ' + UI.clock(r.total));
  assert.equal(r.total, r.songs.reduce((a, s) => a + (UI.secsOf(s) || 240), 0), 'the total is the songs\' own lengths');
  assert.ok(r.notes.some((n) => /1 song has no length yet; each is counted as 4:00/.test(n)), r.notes.join(' | '));
});

test('AUI2 energy: high sorts by BPM fastest first and says which songs can\'t be judged; no BPMs at all says energy can\'t be judged', () => {
  const r = UI.buildSetlist(LIB, { minutes: 60, energy: 'high' });
  const bpms = r.songs.map((s) => s.bpm).filter((b) => b > 0);
  assert.deepEqual(bpms, bpms.slice().sort((a, b) => b - a));
  assert.equal(r.songs[r.songs.length - 1].title, 'Sweet Home Chicago', 'the song with no BPM comes after');
  assert.ok(r.notes.some((n) => /Tempo can’t be judged for 1 song with no BPM/.test(n)), r.notes.join(' | '));
  const bare = LIB.map((s) => Object.assign({}, s, { bpm: 0 }));
  const r2 = UI.buildSetlist(bare, { minutes: 30, energy: 'high' });
  assert.ok(r2.notes.some((n) => /Energy can’t be judged: none of your songs has a BPM yet/.test(n)));
  assert.deepEqual(r2.songs.map((s) => s.id).slice(0, 3), [1, 2, 3], 'library order');
});

test('AUI3 songs that aren\'t in the library are named, never invented; a short library says how much it fills; no length aims for an hour', () => {
  const r = UI.buildSetlist(LIB, { opener: 'Free Bird', include: ['Valerie'] });
  assert.ok(!r.songs.some((s) => /Free Bird/.test(s.title)));
  assert.deepEqual(r.missing, ['Free Bird']);
  assert.ok(r.notes.some((n) => /“Free Bird” isn’t in your songs\./.test(n)));
  assert.ok(r.notes.some((n) => /No length was said, so this aims for about an hour/.test(n)));
  assert.ok(r.notes.some((n) => /Your library only fills .* of the 1:00:00 asked for/.test(n)));
  assert.equal(r.songs[0].title, 'Valerie', 'an included song comes in first');
  assert.deepEqual(UI.buildSetlist(LIB, { minutes: 45 }).songs.map((s) => s.id), UI.buildSetlist(LIB, { minutes: 45 }).songs.map((s) => s.id), 'the same words give the same draft');
});

const DATA = {
  today: '2026-12-24', me: 'u1',
  members: [{ id: 'u1', name: 'Rich Lead' }, { id: 'u2', name: 'Sam Okafor' }, { id: 'u3', name: 'Eli Park' }],
  events: [
    { id: 'g1', type: 'gig', date: '2027-01-15', title: 'Maple Hall Friday' },
    { id: 'g0', type: 'gig', date: '2026-12-01', title: 'Old gig' },
    { id: 'r1', type: 'rehearsal', date: '2027-01-10', startTime: '19:00', location: 'Sam’s garage' },
    { id: 'b1', type: 'blackout', date: '2027-01-16', scope: 'member', memberId: 'u3' }
  ],
  details: { g1: { venue: 'Maple Hall', street: '14 Elm Row', city: 'Port Fiction', loadin: '6:00 PM', settime: '9:00 PM' } },   // as the gig form stores them
  proposals: [{ id: 'p1', status: 'open', title: 'January rehearsal', options: [{ date: '2027-01-15' }] }],
  owed: () => ['u1', 'u2'],
  sets: [{ id: 5, name: 'Maple Hall set', linkedGigId: 'g1', songs: [{ t: 'A' }, { t: 'B' }, { divider: true }] }]
};
test('AUI4 read-only answers come from the band\'s own data, never from the AI', () => {
  const a = (kind, date) => UI.answer(Object.assign({ kind, date }, DATA)).text;
  assert.equal(a('nextGig'), 'Next gig: Fri Jan 15 at Maple Hall, set at 9:00 PM.');
  assert.equal(a('nextRehearsal'), 'Next rehearsal: Sun Jan 10 at 7:00 PM, Sam’s garage. 1 proposal is also waiting for votes.');
  assert.equal(a('whoNotAnswered', '2027-01-15'), 'January rehearsal: still waiting on Sam.', 'the person asking isn\'t listed');
  assert.equal(a('whoNotAnswered', '2027-02-01'), 'Nothing for Mon Feb 1 is waiting on answers.');
  assert.equal(a('whoIsBusy', '2027-01-16'), 'Busy on Sat Jan 16: Eli.');
  assert.equal(a('whoIsBusy', '2027-01-17'), 'Nobody has marked Sun Jan 17 as busy.');
  assert.equal(a('setlistFor', '2027-01-15'), 'The Fri Jan 15 setlist is “Maple Hall set”, 2 songs, not published yet.');
  assert.equal(a('gigDetails', '2027-01-15'), 'Fri Jan 15: Maple Hall · 14 Elm Row, Port Fiction · load-in 6:00 PM · set 9:00 PM.');
  assert.equal(UI.answer(Object.assign({ kind: 'myPay' }, DATA)).open, 'pay', 'pay is shown where it is private');
});

test('AUI5 the nearest form for what it can\'t do, by role; a musician\'s gig idea has no money in it', () => {
  assert.equal(UI.nearest('email everyone about Friday', ['announcement', 'rehearsal']), 'announcement');
  assert.equal(UI.nearest('email everyone about Friday', ['rehearsal']), '', 'a musician isn\'t offered the leader\'s form');
  assert.equal(UI.nearest('cancel the 15th', ['gigChange']), 'gigChange');
  assert.equal(UI.gigIdea({ date: '2027-01-15', venue: 'Blue Moon Saloon', settime: '21:00', endtime: '23:59' }), 'Gig idea: Fri Jan 15 · Blue Moon Saloon · 9:00 PM–11:59 PM. Are we in? (For the bandleader to book.)');
});
