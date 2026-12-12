// Unit BS1–BS6: the beta study's time rules and the Beta Dashboard's maths (js/oot-beta-study.js).
// Pure logic with a fake clock; no Firebase. Fictional people only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const B = require('../../js/oot-beta-study.js');
const S = 1000, MIN = 60 * S, DAY = 24 * 3600 * S;

function rig() {
  let t = 1_000_000; const out = []; const mem = {};
  const store = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; },
    get length() { return Object.keys(mem).length; }, key: (i) => Object.keys(mem)[i] };
  const tr = B.createTracker({ now: () => t, emit: (e) => out.push(e), store, sid: 'sid1' });
  return { tr, out, store, mem, tick: (ms) => { t += ms; }, at: () => t };
}

test('BS1 visible time pauses in the background; active time stops 60 s after the last touch', () => {
  const r = rig();
  r.tr.screen('setlist');                  // opened by a tap
  r.tick(30 * S); r.tr.touch();            // scrolls at 30 s
  r.tick(10 * MIN);                        // reads on the music stand for 10 minutes, no touches
  r.tr.visible(false);                     // phone locks
  r.tick(60 * MIN);                        // locked for an hour: counts nothing
  r.tr.visible(true);                      // unlocks (counts as a touch)
  r.tick(20 * S); r.tr.screen('home');
  const times = r.out.filter((e) => e.k === 't');
  assert.equal(times.length, 2, 'one stretch before the lock, one after');
  assert.deepEqual(times.map((e) => e.n), ['setlist', 'setlist']);
  assert.equal(times[0].v, 30 * S + 10 * MIN, 'visible: the whole time it was on screen');
  assert.equal(times[0].a, 30 * S + MIN, 'active: up to the scroll, plus one minute after it');
  assert.equal(times[1].v, 20 * S); assert.equal(times[1].a, 20 * S);
  assert.equal(r.out.filter((e) => e.k === 's' && e.n === 'setlist').length, 1, 'coming back from the lock screen is not a second visit');
  assert.equal(r.out.filter((e) => e.k === 'a' && e.n === 'setlist.opened').length, 1);
});

test('BS2 repeat taps count once; glimpses under a second are not time', () => {
  const r = rig();
  r.tr.screen('flyer_view');
  assert.equal(r.tr.action('flyer.share_opened'), true);
  r.tick(500); assert.equal(r.tr.action('flyer.share_opened'), false, 'double tap');
  r.tick(5 * S); assert.equal(r.tr.action('flyer.share_opened'), true, 'a later, separate share');
  r.tr.screen('home'); r.tick(400); r.tr.screen('calendar');
  assert.equal(r.out.filter((e) => e.k === 't' && e.n === 'home').length, 0);
  assert.equal(r.tr.action('not.in.catalogue'), false, 'only catalogue names are ever sent');
  // Back on a screen after a sheet closes: on the path, not "opened" again.
  r.tick(3 * S); r.tr.screen('flyer_view'); r.tick(3 * S); r.tr.screen('flyer_share'); r.tick(3 * S); r.tr.screen('flyer_view');
  assert.equal(r.out.filter((e) => e.k === 'a' && e.n === 'flyer.viewed').length, 2, 'the first visit and the later one, not the return from Share');
  assert.equal(r.out.filter((e) => e.k === 's' && e.n === 'flyer_view').length, 3);
  assert.ok(r.out.every((e) => B.validName(e.n)));
  assert.equal(new Set(r.out.map((e) => e.id)).size, r.out.length, 'every event has its own id');
  // Two things in the same millisecond keep the order they happened in.
  const same = [{ id: 'x-s0012', k: 's', n: 'flyer_editor', ct: 5 }, { id: 'x-a0013', k: 'a', n: 'flyer.previewed', ct: 5 }];
  assert.deepEqual(B.sessions(same.slice().reverse())[0].events.map((e) => e.id), ['x-s0012', 'x-a0013']);
  // Ids never repeat, even after 10 000 events on one page.
  const ids = new Set(); const emit2 = []; const t2 = B.createTracker({ now: (() => { let n = 0; return () => (n += 3000); })(), emit: (e) => emit2.push(e.id), sid: 'many' });
  for (let i = 0; i < 10050; i++) t2.action(i % 2 ? 'chat.opened' : 'song.opened');
  emit2.forEach((id) => ids.add(id)); assert.equal(ids.size, emit2.length); assert.ok(emit2.some((id) => /-a10\d{3}$/.test(id)));
});

test('BS3 a refresh or lost connection resends a stretch under the same id until the server has it', () => {
  const r = rig();
  r.tr.screen('chat'); r.tick(40 * S); r.tr.touch(); r.tick(5 * S); r.tr.checkpoint();
  // The page reloads here (no chance to close the stretch): the next load finds it.
  let again = B.pendingSegments(r.store);
  assert.equal(again.length, 1); assert.equal(again[0].n, 'chat'); assert.equal(again[0].v, 45 * S); assert.equal(again[0].a, 45 * S);
  assert.match(again[0].id, /^sid1-t/);
  B.forgetSegment(r.store, undefined, again[0].id);
  assert.equal(B.pendingSegments(r.store).length, 0, 'once the server has it, nothing more is sent');
  // Stretches closed while offline stay on the phone until the server acknowledges each one.
  r.tr.screen('home'); r.tick(3 * S); r.tr.visible(false);
  const sent = r.out.filter((e) => e.k === 't').map((e) => e.id);
  assert.deepEqual(B.pendingSegments(r.store).map((e) => e.id).sort(), sent.slice().sort());
  r.tr.ack(sent[0]);
  assert.deepEqual(B.pendingSegments(r.store).map((e) => e.id), [sent[1]]);
  r.tr.ack(sent[1]);
  assert.equal(B.pendingSegments(r.store).length, 0);
});

function ev(id, k, n, ct, extra) { return Object.assign({ id, k, n, ct, b: 'band-a' }, extra || {}); }
const NOW = Date.UTC(2026, 11, 4, 18);

function fixture() {
  // Pat (leader) uses the flyer all the way; Sam tried it once 20 days ago, stopped at the poster, never came back;
  // Lee answered a rehearsal proposal today and came back on another day; Kim joined but only looked at Home.
  const pat = [ev('p1', 's', 'calendar', NOW - 2 * DAY), ev('p2', 's', 'gig_details', NOW - 2 * DAY + 5 * S), ev('p3', 'a', 'gig.opened', NOW - 2 * DAY + 5 * S),
    ev('p4', 'a', 'flyer.started', NOW - 2 * DAY + 20 * S), ev('p4s', 's', 'flyer_editor', NOW - 2 * DAY + 20 * S), ev('p5', 'a', 'flyer.previewed', NOW - 2 * DAY + 22 * S), ev('p6', 'a', 'flyer.saved', NOW - 2 * DAY + 90 * S),
    ev('p7', 'a', 'flyer.share_opened', NOW - 2 * DAY + 95 * S), ev('p7s', 's', 'flyer_share', NOW - 2 * DAY + 95 * S), ev('p8', 't', 'flyer_editor', NOW - 2 * DAY + 20 * S, { v: 70 * S, a: 65 * S }),
    // a second try the same day, later: started only
    ev('p9', 'a', 'flyer.started', NOW - 2 * DAY + 3 * 3600 * S)];
  const sam = [ev('s1', 's', 'calendar', NOW - 20 * DAY), ev('s2', 'a', 'flyer.started', NOW - 20 * DAY + 10 * S), ev('s3', 'a', 'flyer.previewed', NOW - 20 * DAY + 12 * S),
    ev('s4', 't', 'flyer_editor', NOW - 20 * DAY + 10 * S, { v: 4 * MIN, a: 50 * S })];
  const lee = [ev('l1', 's', 'chat', NOW - 9 * DAY), ev('l2', 'a', 'rehearsal.proposals_opened', NOW - 3600 * S), ev('l3', 'a', 'rehearsal.responded', NOW - 3500 * S)];
  const kim = [ev('k1', 's', 'home', NOW - DAY), ev('k2', 't', 'home', NOW - DAY, { v: 30 * S, a: 10 * S })];
  return [{
    id: 'band-a', name: 'Harbor Street Band', addedAt: NOW - 40 * DAY,
    memberships: [
      { uid: 'u-pat', memberId: 'u-pat', displayName: 'Pat', role: 'owner', status: 'active', joinedAt: NOW - 40 * DAY },
      { uid: 'u-sam', memberId: 'u-sam', displayName: 'Sam', role: 'member', status: 'active', joinedAt: NOW - 25 * DAY, inviteToken: 'tok-open-1' },
      { uid: 'u-lee', memberId: 'u-lee', displayName: 'Lee', role: 'member', status: 'active', joinedAt: NOW - 12 * DAY, inviteToken: 'tok-open-2' },
      { uid: 'u-kim', memberId: 'u-kim', displayName: 'Kim', role: 'member', status: 'active', joinedAt: NOW - 3 * DAY },
      { uid: 'u-ash', memberId: 'u-ash', displayName: 'Ash', role: 'member', status: 'active', joinedAt: NOW - 3 * DAY },
      { uid: 'u-gone', memberId: 'u-gone', displayName: 'Former', role: 'member', status: 'removed', joinedAt: NOW - 30 * DAY }
    ],
    roster: [{ id: 'u-pat', name: 'Pat' }, { id: 'r968-4', name: 'Jo (original app)' }, { id: 'sample-1', name: 'Sample mate', sample: true }],
    invites: [
      { token: 'tok-open-1', createdAt: NOW - 26 * DAY, expiresAt: NOW + DAY, status: 'active' },
      { token: 'tok-open-2', createdAt: NOW - 13 * DAY, expiresAt: NOW + DAY, status: 'active' },
      { token: 'tok-open-3', createdAt: NOW - 2 * DAY, expiresAt: NOW + 5 * DAY, status: 'active' },
      { token: 'tok-named', forName: 'Jo Rivera', createdAt: NOW - 4 * DAY, expiresAt: NOW + 5 * DAY, status: 'active' },
      { token: 'tok-revoked', forName: 'Old Name', createdAt: NOW - 4 * DAY, expiresAt: NOW + 5 * DAY, status: 'revoked' }
    ],
    participants: { 'u-pat': { state: 'in', notice: 2 }, 'u-sam': { state: 'in', notice: 2 }, 'u-lee': { state: 'in', notice: 2 }, 'u-kim': { state: 'in', notice: 2 }, 'u-ash': { state: 'out', notice: 2, everIn: false } },
    events: { 'u-pat': pat, 'u-sam': sam, 'u-lee': lee, 'u-kim': kim }
  }];
}

test('BS4 statuses: invited by name, outside the study, never used a feature, active, quiet', () => {
  const d = B.build(fixture(), 'all', NOW);
  const by = Object.fromEntries(d.people.map((p) => [p.name, p]));
  assert.equal(by.Pat.status.key, 'active');
  assert.equal(by.Sam.status.key, 'quiet14', 'last meaningful action 20 days ago');
  assert.equal(by.Lee.status.key, 'active');
  assert.equal(by.Kim.status.key, 'no-feature', 'only Home');
  assert.equal(by.Ash.status.key, 'outside', 'said no: outside the study, not inactive');
  assert.equal(by.Ash.status.label, 'Declined the beta');
  assert.equal(by['Jo (original app)'].status.label, 'No account yet');
  assert.equal(by['Jo Rivera'].kind, 'invite', 'a named invitation nobody used');
  assert.ok(!by['Old Name'], 'a cancelled invitation is not an invited person');
  assert.ok(!by.Former, 'removed members are not listed');
  assert.ok(!by['Sample mate'], 'sample mates are not people');
  const band = d.bands[0];
  assert.equal(band.openLinks, 1, 'the unused open link is counted, never given a name');
  assert.equal(band.invitedNamed, 1);
  assert.equal(band.inStudy, 4); assert.equal(band.outside, 2);
  const f = (k) => d.people.filter((p) => B.matchesFilter(p, k)).map((p) => p.name).sort();
  assert.deepEqual(f('invited'), ['Jo Rivera']);
  assert.deepEqual(f('quiet7'), ['Sam']); assert.deepEqual(f('quiet30'), []);
  assert.deepEqual(f('active'), ['Lee', 'Pat']);
});

test('BS5 funnels count people and tries apart; where they left; ranges', () => {
  const all = B.build(fixture(), 'all', NOW);
  const fl = all.features.find((x) => x.id === 'flyer');
  assert.deepEqual(fl.steps.map((s) => s.people), [2, 2, 1, 1], 'Pat and Sam opened it; only Pat saved and shared');
  assert.deepEqual(fl.steps.map((s) => s.tries), [3, 2, 1, 1], 'Pat’s second try counts as a try, not a person');
  assert.equal(fl.started, 2); assert.equal(fl.finished, 1); assert.equal(fl.left, 1);
  assert.equal(fl.steps[1].leftHere, 1, 'Sam left after seeing the poster');
  const reh = all.features.find((x) => x.id === 'rehearsal');
  assert.equal(reh.finished, 1);
  const week = B.build(fixture(), '7d', NOW);
  assert.equal(week.features.find((x) => x.id === 'flyer').started, 1, 'Sam’s try was 20 days ago');
  const editor = all.screens.find((x) => x.name === 'flyer_editor');
  assert.equal(editor.visible, 70 * S + 4 * MIN); assert.equal(editor.active, 65 * S + 50 * S);
});

test('BS6 the timeline reads as a path; came back = used on two different days', () => {
  const d = B.build(fixture(), 'all', NOW);
  const pat = d.people.find((p) => p.name === 'Pat');
  const tl = B.timeline(pat._all);
  assert.deepEqual(tl[tl.length - 1].steps, ['Calendar', 'Gig details', 'Make flyer', 'Saw the poster preview', 'Saved a flyer', 'Share flyer']);
  const sam = d.people.find((p) => p.name === 'Sam');
  assert.equal(sam.cameBack, false); assert.equal(sam.lastMeaningful.label, 'Saw the poster preview');
  const lee = d.people.find((p) => p.name === 'Lee');
  assert.equal(lee.cameBack, true);
  assert.equal(B.fmtDuration(65 * MIN), '1 h 5 min');
});

test('BS-G the private-beta gate: the same decision the rules make (betaClear)', () => {
  const band = { name: 'Neon' };
  assert.equal(B.NOTICE_VERSION, 2, 'usage reporting became a condition of the beta at notice 2');
  assert.equal(B.gateState(null, null), 'open', 'a band outside the beta is never gated');
  assert.equal(B.gateState(band, null), 'ask');
  assert.equal(B.gateState(band, { state: 'in', notice: 1, everIn: true }), 'renew', 'an existing tester sees the new terms before anything new is collected');
  assert.equal(B.gateState(band, { state: 'in', notice: 2, everIn: true }), 'ok');
  assert.equal(B.gateState(band, { state: 'out', notice: 2, everIn: false }), 'ask', 'declined: asked again next time');
  assert.equal(B.gateState(band, { state: 'out', notice: 2, everIn: true }), 'left');
  assert.equal(B.gateState(band, { state: 'in', notice: 2, everIn: true, revoked: true }), 'revoked');
  assert.equal(B.gateState(band, { revoked: true }), 'revoked', 'revoked before ever answering');
  assert.equal(B.gateState(band, { state: 'in', notice: 2, everIn: true, revoked: false }), 'ok', 'restored');
  assert.equal(B.gateState({ name: 'Neon', removed: true }, { state: 'in', notice: 2, everIn: true }), 'removed');
  // The answer a tester saves never carries Rich's fields (saved with merge, so a revocation stays).
  const a = B.answerDoc('in', { state: 'out', everIn: true, revoked: true }, 'TS');
  assert.deepEqual(a, { state: 'in', notice: 2, at: 'TS', everIn: true });
  assert.equal(B.answerDoc('out', { everIn: true }, 'TS').everIn, true, 'having taken part stays on record');
  assert.equal(B.coverageOf({ state: 'in', notice: 1 }), 'renew');
  assert.equal(B.coverageOf({ state: 'in', notice: 2, revoked: true }), 'revoked');
  assert.equal(B.coverageOf(null), 'no-answer');
});

test('BS-T TUTORIAL-TRACK: a lesson started and watched to the end, by name only; anything else is refused', () => {
  assert.equal(B.tutorialAction('started', 'book-gig'), 'tutorial.started.book_gig');
  assert.equal(B.tutorialAction('finished', 'overview'), 'tutorial.finished.overview');
  assert.equal(B.tutorialAction('paused', 'overview'), null, 'only started and finished');
  assert.equal(B.tutorialAction('started', 'Robert\'); drop'), null, 'never free text');
  assert.ok(B.isAction('tutorial.started.gig_day') && !B.isAction('tutorial.started.') && !B.isAction('tutorial.started.Gig'));
  for (const n of ['tutorial.started.share_rehearsal', 'tutorial.finished.propose_rehearsal']) assert.match(n, /^[a-z][a-z0-9_.]{0,47}$/, n + ' fits the rules\' event name (no rules change)');
  const evs = [
    { k: 'a', n: 'tutorial.started.gig_day', ct: 1000 }, { k: 'a', n: 'tutorial.finished.gig_day', ct: 40000 },
    { k: 'a', n: 'tutorial.started.gig_day', ct: 90000 }, { k: 'a', n: 'tutorial.started.overview', ct: 100000 }, { k: 'a', n: 'chat.opened', ct: 5000 }
  ];
  const t = B.tutorialsOf(evs);
  assert.deepEqual(t.map((r) => [r.id, r.plays, r.firstStarted, r.finished]), [['gig_day', 2, 1000, 40000], ['overview', 1, 100000, 0]]);
  // Starting a lesson counts as using the app (Active this week), like any other feature.
  assert.match(JSON.stringify(B.lastMeaningful([{ k: 'a', n: 'tutorial.started.overview', ct: 7 }])), /Started lesson: /);
});
