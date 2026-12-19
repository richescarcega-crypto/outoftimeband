// CAPS-FIX and STILL-MISSING unit tests (js/oot-song-fixes.js). No shortcuts: the module is the one the app loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const F = require('../../js/oot-song-fixes.js');

test('CAPSFIX-U1 only a contraction ending after an apostrophe is lowered; names and all-capitals titles stay', () => {
  const table = [
    ["Don'T Stop Believin'", "Don't Stop Believin'"],
    ["I'M Yours", "I'm Yours"],
    ["Jessie'S Girl", "Jessie's Girl"],
    ["Ain'T No Mountain High Enough", "Ain't No Mountain High Enough"],
    ["We'Re Not Gonna Take It", "We're Not Gonna Take It"],
    ["You'Ll Be in My Heart", "You'll Be in My Heart"],
    ["Should'Ve Known Better", "Should've Known Better"],
    ["I'D Rather Go Blind", "I'd Rather Go Blind"],
    ["You'LL Never Walk Alone", "You'll Never Walk Alone"],
    ["Hold On, I'M Comin'", "Hold On, I'm Comin'"],
    ['Don’T Stop Believin’', 'Don’t Stop Believin’'],          // typographic apostrophe
    ["Destiny'S Child", "Destiny's Child"],
    // left alone
    ["O'Brien", "O'Brien"],
    ["D'Angelo", "D'Angelo"],
    ["Sinéad O'Connor", "Sinéad O'Connor"],
    ["O'Shea Jackson", "O'Shea Jackson"],
    ["Rock 'N' Roll", "Rock 'N' Roll"],
    ["Ain't Talkin' 'Bout Love", "Ain't Talkin' 'Bout Love"],
    ["Guns N' Roses", "Guns N' Roses"],
    ["DON'T STOP BELIEVIN'", "DON'T STOP BELIEVIN'"],           // typed all in capitals
    ["Don't Stop Believin'", "Don't Stop Believin'"],
    ['', ''],
  ];
  for (const [a, b] of table) assert.equal(F.fixCaps(a), b, a);
});

test('CAPSFIX-U2 the plan lists each before -> after once, with every place, and edits only what changes', () => {
  const lib = [{ id: 1, title: "Don'T Stop Believin'", artist: 'Journey' }, { id: 2, title: "O'Brien Reel", artist: "Destiny'S Child" }, { id: 3, title: 'Valerie', artist: 'Amy Winehouse' }];
  const sets = [{ id: 's1', name: 'Friday set', songs: [{ id: 'a', t: "Don'T Stop Believin'", libId: '1' }, { id: 'd', t: 'Set 2', divider: true }, { id: 'b', t: 'Valerie' }] }, { id: 's2', name: 'Clean', songs: [{ id: 'c', t: 'Valerie' }] }];
  const agendas = { e1: { songs: ["Don'T Stop Believin'"], cues: { "Don'T Stop Believin'": 'Work on the ending' } } };
  const p = F.capsPlan(lib, sets, agendas, () => 'Rehearsal · Fri, Dec 11');
  assert.deepEqual(p.changes.map((c) => [c.before, c.after, c.where]), [
    ["Don'T Stop Believin'", "Don't Stop Believin'", ['Songs', 'Setlist: Friday set', 'Rehearsal: Rehearsal · Fri, Dec 11']],
    ["Destiny'S Child", "Destiny's Child", ['Artist in Songs']],
  ]);
  assert.deepEqual(p.edits.map((e) => e.kind + ':' + e.id), ['library:1', 'library:2', 'setlist:s1', 'agenda:e1']);
  assert.deepEqual(p.edits[1].patch, { artist: "Destiny's Child" }, "O'Brien Reel is left alone");
  assert.equal(p.edits[2].songs[0].t, "Don't Stop Believin'"); assert.equal(p.edits[2].songs[0].libId, '1'); assert.equal(p.edits[2].songs[1].divider, true);
  assert.deepEqual(p.edits[3].cues, { "Don't Stop Believin'": 'Work on the ending' });
  assert.equal(sets[0].songs[0].t, "Don'T Stop Believin'", 'the input is not changed');
  assert.deepEqual(F.capsPlan([{ id: 3, title: 'Valerie' }], [], {}).changes, []);
});

test('STILL-U1 blanks, what a lookup checked, and the memory going stale when title, artist or recording changes', () => {
  const cur = { title: 'Paper Moon Waltz', artist: 'The Tidewaters', dur: '', bpm: '0', lyrics: '', yt: 'https://www.youtube.com/watch?v=demoPaper01' };
  assert.deepEqual(F.blanks(cur), ['dur', 'bpm', 'lyrics']);
  assert.deepEqual(F.unchecked(cur, null), ['dur', 'bpm', 'lyrics']);
  const lk = F.remember(cur, ['bpm', 'lyrics', 'title'], 1000);
  assert.deepEqual([lk.checked, lk.notFound], [['dur', 'bpm', 'lyrics'], ['bpm', 'lyrics']]);
  assert.deepEqual(F.unchecked(cur, lk), []);
  assert.deepEqual(F.unchecked({ ...cur, title: 'PAPER MOON WALTZ' }, lk), [], 'capitals don\'t matter (Fix capitals keeps it)');
  assert.deepEqual(F.unchecked({ ...cur, title: 'Paper Moon' }, lk), ['dur', 'bpm', 'lyrics'], 'a new title: looked up again');
  assert.deepEqual(F.unchecked({ ...cur, artist: 'Someone Else' }, lk), ['dur', 'bpm', 'lyrics']);
  assert.deepEqual(F.unchecked({ ...cur, yt: 'https://youtu.be/demoOther01' }, lk), ['dur', 'bpm', 'lyrics'], 'a new recording');
  assert.deepEqual(F.unchecked({ ...cur, yt: 'https://youtu.be/demoPaper01' }, lk), [], 'the same video in another link form');
  assert.equal(F.keepLookup({ lookup: lk }, { title: 'Paper Moon Waltz', artist: 'The Tidewaters', yt: cur.yt }), lk);
  assert.equal(F.keepLookup({ lookup: lk }, { title: 'Paper Moon Waltz', artist: 'Tidewaters', yt: cur.yt }), null);
  const blankArtist = { ...cur, artist: '' }, lk2 = F.remember(blankArtist, [], 5);
  const moved = F.resig(lk2, blankArtist, { artist: 'The Tidewaters' });
  assert.deepEqual(F.unchecked({ ...cur, dur: '3:10' }, moved), [], 'the lookup filled the artist: its memory still holds');
  const s = F.summary([{ s: { title: 'B' }, cur, lookup: lk }, { s: { title: 'A' }, cur: { ...cur, title: 'A' }, lookup: null }, { s: { title: 'C' }, cur: { title: 'C', artist: 'x', dur: '1:00', bpm: '90', lyrics: 'https://l.example.test' } }]);
  assert.deepEqual([s.miss.map((m) => m.s.title), s.fresh.map((m) => m.s.title)], [['A', 'B'], ['A']]);
});

test('LOOKUP-BUSY a busy or offline lookup is not "not found"; memories from before the fix are looked up again', () => {
  const rows = [
    { field: 'dur', action: 'none', note: 'MusicBrainz busy; try again in a minute' },
    { field: 'bpm', action: 'none', note: 'Tempo lookup no connection' },
    { field: 'lyrics', action: 'none', note: 'No verified lyrics page for this song' },
    { field: 'artist', action: 'fill', note: '' }];
  assert.deepEqual(F.notFoundOf(rows), ['lyrics']);
  assert.deepEqual(F.notFoundOf([{ field: 'bpm', action: 'none', note: 'Deezer has no tempo for this recording' }]), ['bpm']);
  assert.deepEqual(F.notFoundOf([{ field: 'bpm', action: 'none', note: 'Left blank until the version is chosen' }]), []);
  const cur = { title: 'Paper Moon Waltz', artist: 'The Tidewaters', yt: '', dur: '', bpm: '', lyrics: '' };
  const lk = F.remember(cur, ['dur'], 1);
  assert.equal(lk.v, 2);
  const { v, ...old } = lk;
  assert.deepEqual(F.unchecked(cur, old), ['dur', 'bpm', 'lyrics'], 'a memory saved before Dec 17 may hold busy answers');
});

test('BPM-RECHECK a BPM "not found" from before the helper update is asked again; other fields stay looked up', () => {
  const cur = { title: 'Love Shack', artist: "The B-52's", yt: '', dur: '', bpm: '', lyrics: '' };
  const lk = F.remember(cur, ['dur', 'bpm', 'lyrics'], 1);
  assert.equal(lk.bv, 2);
  assert.deepEqual(F.unchecked(cur, lk), []);
  const { bv, ...old } = lk;
  assert.deepEqual(F.unchecked(cur, old), ['bpm'], 'only the tempo is asked again');
  const s = F.summary([{ s: { title: 'Love Shack' }, cur, lookup: old }]);
  assert.deepEqual(s.miss[0].notFound, ['dur', 'lyrics']);
  const noArtist = { ...cur, artist: '' };
  assert.equal(F.resig(F.remember(noArtist, ['bpm'], 1), noArtist, { artist: "The B-52's" }).bv, 2, 'a filled artist keeps it');
});

test('STILL-U2 tap tempo', () => {
  assert.equal(F.tapBpm([0]), 0);
  assert.equal(F.tapBpm([0, 500, 1000, 1500]), 120);
  assert.equal(F.tapBpm([0, 600, 1210, 1800]), 100);
  assert.equal(F.tapBpm([0, 10]), 400);
});
