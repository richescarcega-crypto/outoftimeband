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
  assert.equal(docs['bands/b/songdetails/sug-s1'].practice, 'https://x', 'the voted recording is the Practice recording');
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
