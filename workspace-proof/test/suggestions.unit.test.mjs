// Unit tests: song suggestions (js/oot-suggestions.js) — tallies, order, what's waiting for a vote, accept once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SUG = require('../../js/oot-suggestions.js');

test('SUG-U1 tally, order and what waits for my vote', () => {
  const a = { id: 'a', title: 'A', yes: ['m1', 'm2'], no: ['m3'], status: 'open', createdAt: 1 };
  const b = { id: 'b', title: 'B', yes: ['m1'], no: [], status: 'open', createdAt: 2 };
  const c = { id: 'c', title: 'C', yes: ['m1', 'm2', 'm3'], no: [], status: 'accepted', createdAt: 3 };
  assert.deepEqual(SUG.tally(a, 'm3'), { yes: 2, no: 1, mine: 'no' });
  assert.deepEqual(SUG.tally(b, 'm9'), { yes: 1, no: 0, mine: '' });
  assert.deepEqual(SUG.sorted([c, b, a]).map((x) => x.id), ['b', 'a', 'c'], 'open first (net votes, then newest), then accepted');
  assert.deepEqual(SUG.pendingFor([a, b, c], 'm2').map((x) => x.id), ['b'], 'open and not yet voted');
  assert.equal(SUG.songIdFor('xyz'), 'sug-xyz');
});

test('SUG-U2 accept: one transaction writes the song and marks it accepted; a second accept returns the same song; a lost race reads back "accepted"', async () => {
  const docs = { 'bands/b/suggestions/s1': { title: 'Harbor Moon', artist: 'Juno Vale', ref: 'https://x', note: 'Closer', byName: 'Rachel', status: 'open' } };
  const ref = (p) => ({ path: p, get: async () => ({ exists: !!docs[p], data: () => docs[p] }) });
  const db = {
    doc: ref,
    runTransaction: async (fn) => { const w = []; const r = await fn({ get: (x) => x.get(), set: (x, d) => w.push([x.path, d]), update: (x, d) => w.push([x.path, { ...docs[x.path], ...d }]) }); for (const [p, d] of w) docs[p] = d; return r; }
  };
  const r1 = await SUG.accept(db, 'b', 's1', { memberId: 'u1', now: 5 });
  assert.deepEqual(r1, { songId: 'sug-s1', already: false });
  assert.deepEqual([docs['bands/b/library/sug-s1'].title, docs['bands/b/library/sug-s1'].yt, docs['bands/b/suggestions/s1'].status], ['Harbor Moon', 'https://x', 'accepted']);
  assert.equal(docs['bands/b/songdetails/sug-s1'].yt, 'https://x', 'the voted recording is the YouTube link');
  assert.equal(docs['bands/b/songdetails/sug-s1'].practice, undefined, 'one link, one place');
  assert.deepEqual(await SUG.accept(db, 'b', 's1', { memberId: 'u2' }), { songId: 'sug-s1', already: true });
  // Lost race: the transaction is refused, but by then it's accepted → same song.
  const raced = { doc: ref, runTransaction: async () => { throw Object.assign(new Error('denied'), { code: 'permission-denied' }); } };
  assert.deepEqual(await SUG.accept(raced, 'b', 's1', { memberId: 'u2' }), { songId: 'sug-s1', already: true });
  docs['bands/b/suggestions/s2'] = { title: 'X', status: 'open' };
  await assert.rejects(SUG.accept(raced, 'b', 's2', { memberId: 'u2' }), /denied/, 'a real refusal still reports');
});

test('SUG-U3 a pasted link: watch, youtu.be share links from a Galaxy (?si=), mobile, shorts — the same video; anything else is not a link', () => {
  for (const u of ['https://youtu.be/AbCdEfGhIj0?si=Xy12_ab-CD', 'https://www.youtube.com/watch?v=AbCdEfGhIj0&t=192s', 'https://m.youtube.com/watch?feature=share&v=AbCdEfGhIj0', 'https://youtube.com/shorts/AbCdEfGhIj0?si=x', '  https://youtu.be/AbCdEfGhIj0  '])
    assert.equal(SUG.youtubeId(u), 'AbCdEfGhIj0', u);
  for (const u of ['Valerie live', 'https://example.com/watch?v=AbCdEfGhIj0', 'https://youtu.be/short']) assert.equal(SUG.youtubeId(u), '', u);
  assert.equal(SUG.watchUrl('AbCdEfGhIj0'), 'https://www.youtube.com/watch?v=AbCdEfGhIj0');
});

test('SUG-U4 what a video says: the artist only when the title (or the artist\'s own Topic channel) says so; Live / Acoustic / Radio Edit kept as the version', () => {
  // An official release on the label's channel.
  assert.deepEqual(SUG.fromVideo('Amy Winehouse - Valerie (Official Video)', 'AmyWinehouseVEVO'), { title: 'Valerie', artist: 'Amy Winehouse', version: '', artistSure: true });
  // A live cover uploaded by someone else: the channel is a fan, not the artist → ask.
  assert.deepEqual(SUG.fromVideo('Valerie (Live at the Pier) | Night Owls cover', 'festivalfan88'), { title: 'Valerie', artist: '', version: 'Live at the Pier', artistSure: false });
  assert.deepEqual(SUG.fromVideo('Valerie - live cover at Harbor Days', 'Fan Cam 77'), { title: 'Valerie', artist: '', version: 'live cover at Harbor Days', artistSure: false });
  // The artist's auto-generated channel.
  assert.deepEqual(SUG.fromVideo('Northbound Train (Radio Edit)', 'Mira Holt - Topic'), { title: 'Northbound Train', artist: 'Mira Holt', version: 'Radio Edit', artistSure: true });
});

test('SUG-U5 the same recording already suggested is found by its video, whatever form its link took', () => {
  const list = [{ id: 'a', ref: 'https://youtu.be/AbCdEfGhIj0?si=q' }, { id: 'b', videoId: 'ZZZZZZZZZZZ' }];
  assert.equal(SUG.sameRecording(list, 'AbCdEfGhIj0').id, 'a');
  assert.equal(SUG.sameRecording(list, 'ZZZZZZZZZZZ').id, 'b');
  assert.equal(SUG.sameRecording(list, 'QQQQQQQQQQQ'), null);
});

test('SUG-U6 the lookup\'s details go with a suggestion (checked), and into Songs on accept; older rules: sent without them', async () => {
  const writes = []; let refuse = false;
  const db = { collection: () => ({ doc: () => ({ id: 'n1', set: async (d) => { if (refuse && 'dur' in d) throw Object.assign(new Error('denied'), { code: 'permission-denied' }); writes.push(d); } }) }) };
  const o = { title: 'Manic Monday', artist: 'The Bangles', ref: 'https://youtu.be/demoMonday2', by: 'm1', byName: 'Sam', dur: '3:10', bpm: '128', lyrics: 'https://lyrics.example.test/manic-monday', ytLen: '3:04', src: { bpm: 'GetSongBPM', lyrics: 'MusicBrainz', dur: 'Nowhere', owner: 'x' } };
  const made = await SUG.suggest(db, 'b', o);
  assert.deepEqual([made.dur, made.bpm, made.lyrics, made.ytLen, made.src], ['3:10', 128, 'https://lyrics.example.test/manic-monday', '3:04', { bpm: 'GetSongBPM', lyrics: 'MusicBrainz' }]);
  const bad = await SUG.suggest(db, 'b', { ...o, dur: '3 min', bpm: 'fast', lyrics: 'javascript:alert(1)', ytLen: '', src: {} });
  assert.deepEqual(['dur', 'bpm', 'lyrics', 'ytLen', 'src'].filter((k) => k in bad), [], 'malformed details are left out');
  refuse = true;
  const older = await SUG.suggest(db, 'b', o);
  assert.equal(older.detailsDropped, true); assert.equal(older.title, 'Manic Monday'); assert.ok(!('dur' in writes[writes.length - 1]));
  // Accept carries them into Songs.
  const docs = { 'bands/b/suggestions/s9': { ...made, status: 'open' } };
  const ref = (p) => ({ path: p, get: async () => ({ exists: !!docs[p], data: () => docs[p] }) });
  const tdb = { doc: ref, runTransaction: async (fn) => { const w = []; const r = await fn({ get: (x) => x.get(), set: (x, d) => w.push([x.path, d]), update: (x, d) => w.push([x.path, { ...docs[x.path], ...d }]) }); for (const [p, d] of w) docs[p] = d; return r; } };
  await SUG.accept(tdb, 'b', 's9', { memberId: 'u1', now: 5 });
  const lib = docs['bands/b/library/sug-s9'], det = docs['bands/b/songdetails/sug-s9'];
  assert.deepEqual([lib.dur, lib.bpm], ['3:10', 128]);
  assert.deepEqual([det.dur, det.bpm, det.lyrics, det.ytLen, det.sources, det.practice], ['3:10', 128, 'https://lyrics.example.test/manic-monday', '3:04', { bpm: 'GetSongBPM', lyrics: 'MusicBrainz' }, 'https://www.youtube.com/watch?v=demoMonday2']);
});

// Request 149: who still has to vote, reminders after 1 and 2 days, the leader at 7 days (or once
// everyone has voted), Re-propose restarts the cycle. Shared rules: js/oot-asks.js.
const ASKS = require('../../js/oot-asks.js');
const H = 3600 * 1000, D = 24 * H, T0 = Date.UTC(2026, 11, 1, 18);
const VOTERS = ['m1', 'm2', 'm3', 'm4'];
const sug = (extra = {}) => Object.assign({ id: 's1', title: 'Harbor Moon', artist: 'Juno Vale', by: 'm1', byName: 'Avery', createdAt: T0, yes: ['m1'], no: [], status: 'open' }, extra);
/** Apply one planned reminder to the suggestion, as the transaction does. */
const sent = (s, plan) => Object.assign({}, s, { reminderState: Object.assign({}, s.reminderState || {}, { [plan.outbox.to]: plan.reminderState }) });

test('SUG-U9 who still has to vote; the leader is due at 7 days, or at once when everyone has voted', () => {
  const s = sug({ no: ['m2'] });
  assert.deepEqual(SUG.owedIds(s, VOTERS), ['m3', 'm4']);
  assert.equal(SUG.leaderDue(s, T0 + 7 * D - 1, VOTERS), '');
  assert.equal(SUG.leaderDue(s, T0 + 7 * D, VOTERS), 'week-passed');
  assert.equal(SUG.leaderDue(sug({ yes: ['m1', 'm3'], no: ['m2', 'm4'] }), T0 + H, VOTERS), 'everyone-voted');
  assert.equal(SUG.leaderDue(sug({ status: 'accepted' }), T0 + 9 * D, VOTERS), '', 'decided: nothing due');
  assert.deepEqual(SUG.owedIds(sug({ status: 'declined' }), VOTERS), []);
  // Re-propose starts a new week.
  assert.equal(SUG.leaderDue(sug({ reopenedAt: T0 + 7 * D }), T0 + 13 * D, VOTERS), '');
  assert.equal(SUG.leaderDue(sug({ reopenedAt: T0 + 7 * D }), T0 + 14 * D, VOTERS), 'week-passed');
});

test('SUG-U10 automatic reminders: 1 day, then 2 days, then no more; never the suggester or someone who voted', () => {
  let s = sug();
  const plan = (mid, now, extra = {}) => SUG.planReminder(s, mid, Object.assign({ mode: 'auto', now, by: 'm2', voterIds: VOTERS }, extra));
  assert.equal(plan('m3', T0 + D - 1).reason, 'not-due');
  let p = plan('m3', T0 + D);
  assert.equal(p.send, true);
  assert.equal(p.notificationId, 'sug-s1-m3-r1');
  assert.deepEqual(Object.keys(p.outbox).sort(), ['createdAt', 'createdBy', 'message', 'mode', 'push', 'reminderNumber', 'suggestionId', 'title', 'to']);
  assert.equal(p.outbox.message, '“Harbor Moon” by Juno Vale · suggested by Avery');
  s = sent(s, p);
  assert.equal(plan('m3', T0 + D + 23 * H).reason, 'not-due');
  p = plan('m3', T0 + 2 * D);
  assert.equal(p.notificationId, 'sug-s1-m3-r2');
  s = sent(s, p);
  assert.equal(plan('m3', T0 + 6 * D).reason, 'not-due', 'two per cycle, no more');
  assert.equal(SUG.nextReminders(s, VOTERS).some((r) => r.memberId === 'm3'), false);
  assert.equal(plan('m1', T0 + D).reason, 'already-voted', 'the suggester voted yes');
  assert.equal(plan('m2', T0 + D).reason, 'self');
  assert.equal(plan('m9', T0 + D).reason, 'cannot-vote', 'a guest or removed member is never reminded');
  assert.equal(SUG.planReminder(sug({ no: ['m3'] }), 'm3', { mode: 'auto', now: T0 + D, by: 'm2', voterIds: VOTERS }).reason, 'already-voted');
  assert.equal(SUG.planReminder(sug({ status: 'accepted' }), 'm3', { mode: 'auto', now: T0 + D, by: 'm2', voterIds: VOTERS }).reason, 'closed');
  // The same reminder planned by a second phone or the scheduler finds its id written: nothing more.
  assert.equal(plan('m4', T0 + D, { outboxExists: true }).reason, 'duplicate');
});

test('SUG-U11 Re-propose: a notice now, then reminders 1 and 2 days later again; a Nudge does not use up the automatic ones', () => {
  let s = sug();
  for (const t of [T0 + D, T0 + 2 * D]) s = sent(s, SUG.planReminder(s, 'm3', { mode: 'auto', now: t, by: 'm2', voterIds: VOTERS }));
  const R = T0 + 7 * D;
  s = Object.assign({}, s, { reopenedAt: R, reopenedBy: 'm1' });
  const rp = SUG.planReminder(s, 'm3', { mode: 'repropose', actionId: 'rp' + R, now: R, by: 'm1', voterIds: VOTERS, note: 'Re-proposed: please vote' });
  assert.equal(rp.notificationId, `sug-s1-m3-r3-mrp${R}`);
  assert.equal(rp.outbox.mode, 'manual');
  assert.equal(rp.outbox.title, 'Song suggestion: please vote');
  s = sent(s, rp);
  assert.equal(SUG.planReminder(s, 'm3', { mode: 'repropose', actionId: 'rp' + R, now: R + 5, by: 'm1', voterIds: VOTERS }).reason, 'duplicate', 'a double tap asks once');
  assert.equal(SUG.reminderDue(s, 'm3', R + D - 1, VOTERS), null);
  assert.deepEqual(SUG.reminderDue(s, 'm3', R + D, VOTERS), { reminderNumber: 4, dueAt: R + D });
  // A Nudge a few hours in moves the clock (the next reminder is a day after the Nudge) but doesn't count as automatic.
  const nudge = SUG.planReminder(s, 'm3', { mode: 'manual', actionId: 'n1', now: R + D + H, by: 'm1', voterIds: VOTERS, note: 'Need this by Friday' });
  assert.equal(nudge.outbox.note, 'Need this by Friday');
  assert.equal(ASKS.autoInCycle(nudge.reminderState, R), 0);
});

test('ASK-U1 one rule set: rehearsal 24 h then every 10 h with no cap; suggestion 1 day then 1 day, two per cycle', () => {
  assert.deepEqual([ASKS.POLICY.rehearsal.firstMs, ASKS.POLICY.rehearsal.repeatMs, ASKS.POLICY.rehearsal.maxAuto], [24 * H, 10 * H, 0]);
  assert.deepEqual([ASKS.POLICY.suggestion.firstMs, ASKS.POLICY.suggestion.repeatMs, ASKS.POLICY.suggestion.maxAuto, ASKS.POLICY.suggestion.leaderAfterMs], [D, D, 2, 7 * D]);
  assert.deepEqual(ASKS.owed(['a', 'b', 'b', 'c', ''], ['a']), ['b', 'c'], 'no duplicates or blanks');
  assert.equal(ASKS.reminderId(ASKS.POLICY.rehearsal, 'P 1', 'Ed', 2), 'reh-p-1-ed-r2');
  // A cycle that started at the same moment as a reminder (Re-propose) still waits the first interval.
  const B = new Date(2026, 11, 1, 10).getTime();   // 10 AM: both answers land in waking hours (REMINDER-AWAKE)
  assert.equal(ASKS.nextDue(ASKS.POLICY.rehearsal, B, { lastSentAt: B }), B + 24 * H);
  assert.equal(ASKS.nextDue(ASKS.POLICY.rehearsal, B, { lastSentAt: B + 1 }), B + 1 + 10 * H);
});

test('ASK-U2 no late catch-up: once a week has passed it is the leader\'s call, and no automatic reminder goes out for that round', () => {
  const P = ASKS.POLICY.suggestion, t0 = new Date(2026, 11, 1, 10).getTime();   // 10 AM (REMINDER-AWAKE)
  const s = { status: 'open', createdAt: t0 };
  assert.deepEqual(ASKS.reminderDue(P, s, 'b', t0 + 2 * D), { reminderNumber: 1, dueAt: t0 + D }, 'two days on, nobody\'s phone opened: one catch-up');
  assert.equal(ASKS.reminderDue(P, s, 'b', t0 + 8 * D), null, 'eight days on: the leader decides; no reminder');
  // After a re-propose the round starts again.
  assert.deepEqual(ASKS.reminderDue(P, Object.assign({ reopenedAt: t0 + 8 * D }, s), 'b', t0 + 9 * D + 1), { reminderNumber: 1, dueAt: t0 + 9 * D });
  // Rehearsals have no leader window: reminders carry on until it closes or expires.
  assert.ok(ASKS.reminderDue(ASKS.POLICY.rehearsal, { status: 'open', proposedAt: t0 }, 'b', t0 + 30 * D));
});

// REMINDER-AWAKE (content audit, Dec 24): "every 10 h" put a reminder on a phone at 4:20 AM. Never overnight now.
test('ASK-U9 automatic reminders keep to waking hours (9 AM to 9 PM, the phone\'s clock)', () => {
  const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
  assert.equal(ASKS.awake(at(11, 4, 20)), at(11, 9), '4:20 AM waits until 9 AM');
  assert.equal(ASKS.awake(at(11, 21, 0)), at(12, 9), '9 PM waits until 9 AM the next day');
  assert.equal(ASKS.awake(at(11, 23, 59)), at(12, 9));
  assert.equal(ASKS.awake(at(11, 18, 20)), at(11, 18, 20), 'waking hours unchanged');
  assert.equal(ASKS.awake(at(11, 9, 0)), at(11, 9, 0));
  assert.equal(ASKS.awake(0), 0);
  // Proposed Thu 6:20 PM: first Fri 6:20 PM; then 10 h later is Sat 4:20 AM, so Sat 9 AM; then 7 PM.
  const R = ASKS.POLICY.rehearsal, base = at(10, 18, 20);
  assert.equal(ASKS.nextDue(R, base, {}), at(11, 18, 20));
  assert.equal(ASKS.nextDue(R, base, { lastSentAt: at(11, 18, 20) }), at(12, 9));
  assert.equal(ASKS.nextDue(R, base, { lastSentAt: at(12, 9) }), at(12, 19));
});

// BAND-TIMEZONE (Dec 24): waking hours are the band's, not the clock of whichever phone or server does the sweep. A band in
// Los Angeles was nudged at 1 AM because a New York phone (or a UTC server) read 4 AM as 9 AM-ish. Times below are fixed
// UTC moments, so the result doesn't depend on this machine's own zone.
test('ASK-U10 waking hours on the band\'s clock, across time zones and daylight-saving changes', () => {
  const U = (y, mo, d, h, mi = 0) => Date.UTC(y, mo - 1, d, h, mi);
  const LA = 'America/Los_Angeles', NY = 'America/New_York';
  // 1 AM in Los Angeles (4 AM New York, 9 AM UTC): the band waits until 9 AM its own time, whoever's clock runs the sweep.
  assert.equal(ASKS.awake(U(2026, 12, 11, 9), LA), U(2026, 12, 11, 17), '1 AM PST waits until 9 AM PST');
  assert.equal(ASKS.awake(U(2026, 12, 11, 9), 'UTC'), U(2026, 12, 11, 9), 'the same moment is 9 AM for a UTC band');
  assert.equal(ASKS.awake(U(2026, 12, 11, 18), NY), U(2026, 12, 11, 18), '1 PM in New York is waking hours');
  // 9 PM and later waits until 9 AM the next day there; 8:59 PM doesn't.
  assert.equal(ASKS.awake(U(2026, 12, 12, 5), LA), U(2026, 12, 12, 17), '9 PM PST → 9 AM PST next day');
  assert.equal(ASKS.awake(U(2026, 12, 12, 4, 59), LA), U(2026, 12, 12, 4, 59), '8:59 PM PST goes now');
  // Half-hour and far-east zones: Kolkata (+5:30) 3 AM → 9 AM; Sydney (+11 in December) 11 PM → 9 AM the next day.
  assert.equal(ASKS.awake(U(2026, 12, 10, 21, 30), 'Asia/Kolkata'), U(2026, 12, 11, 3, 30));
  assert.equal(ASKS.awake(U(2026, 12, 10, 12), 'Australia/Sydney'), U(2026, 12, 10, 22));
  // Daylight saving starts (US, Sun Mar 8 2026, 2 AM → 3 AM): 1:30 AM PST waits until 9 AM PDT (16:00 UTC, not 17:00).
  assert.equal(ASKS.awake(U(2026, 3, 8, 9, 30), LA), U(2026, 3, 8, 16));
  // 9:30 PM PST the night before: 9 AM PDT next morning, 10.5 h later on the wall clock but 9.5 h by the clock.
  assert.equal(ASKS.awake(U(2026, 3, 8, 5, 30), LA), U(2026, 3, 8, 16));
  // Daylight saving ends (Sun Nov 1 2026, 2 AM → 1 AM): 1:30 AM happens twice; both wait until 9 AM PST (17:00 UTC).
  assert.equal(ASKS.awake(U(2026, 11, 1, 8, 30), LA), U(2026, 11, 1, 17), 'first 1:30 AM (PDT)');
  assert.equal(ASKS.awake(U(2026, 11, 1, 9, 30), LA), U(2026, 11, 1, 17), 'second 1:30 AM (PST)');
  // Southern hemisphere (Sydney ends DST Sun Apr 5 2026, 3 AM → 2 AM): 2:30 AM AEST waits until 9 AM AEST.
  assert.equal(ASKS.awake(U(2026, 4, 4, 16, 30), 'Australia/Sydney'), U(2026, 4, 4, 23));
  // The reminder chain on the band's clock: proposed Thu 6:20 PM in LA; 24 h, then 10 h is 4:20 AM, so 9 AM, then 7 PM.
  const R = ASKS.POLICY.rehearsal, base = U(2026, 12, 11, 2, 20);   // Thu Dec 10, 6:20 PM PST
  assert.equal(ASKS.nextDue(R, base, {}, LA), U(2026, 12, 12, 2, 20));
  assert.equal(ASKS.nextDue(R, base, { lastSentAt: U(2026, 12, 12, 2, 20) }, LA), U(2026, 12, 12, 17));
  assert.equal(ASKS.nextDue(R, base, { lastSentAt: U(2026, 12, 12, 17) }, LA), U(2026, 12, 13, 3));
  // The open band's zone (setBandZone) is used when no zone is passed; unknown names fall back to this device's clock.
  try {
    assert.equal(ASKS.setBandZone(LA), LA);
    assert.equal(ASKS.awake(U(2026, 12, 11, 9)), U(2026, 12, 11, 17));
    assert.deepEqual(ASKS.reminderDue(R, { status: 'open', proposedAt: base }, 'b', U(2026, 12, 12, 3)), { reminderNumber: 1, dueAt: U(2026, 12, 12, 2, 20) });
    assert.equal(ASKS.setBandZone('Mars/Olympus_Mons'), '', 'an unknown zone is not kept');
    assert.equal(ASKS.validZone('Not a zone'), false);
    const local = new Date(2026, 11, 11, 4, 20).getTime();
    assert.equal(ASKS.awake(local), new Date(2026, 11, 11, 9).getTime(), 'no band zone: this device\'s clock, as before');
    assert.equal(ASKS.awake(local, 'Mars/Olympus_Mons'), new Date(2026, 11, 11, 9).getTime());
  } finally { ASKS.setBandZone(''); }
  // Through every hour of two years, in four zones: never overnight there, never earlier than asked, and at most 12 h
  // later (13 h across the night the clocks go back: 9:17 PM PDT waits until 9 AM PST).
  for (const tz of [LA, NY, 'Europe/London', 'Australia/Sydney']) {
    for (let t = U(2026, 1, 1, 0, 17); t < U(2028, 1, 1, 0); t += 3600 * 1000) {
      const a = ASKS.awake(t, tz), h = ASKS.zoneParts(a, tz).h;
      assert.ok(h >= 9 && h < 21 && a >= t && a - t <= 13 * 3600 * 1000, tz + ' ' + new Date(t).toISOString() + ' → ' + new Date(a).toISOString());
    }
  }
});
