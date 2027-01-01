// STAGE-LYRICS: pasted lyrics split into parts, the lines Stage mode steps through, and the line follower that moves
// the gold line from the tapped timing (pure; js/oot-lyrics.js). The lyrics are invented for this test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../../js/oot-lyrics.js');
const S = require('../../js/oot-stage-mode.js');

test('labels: brackets, "Verse 2:", "Chorus x2", (x2), a label with its first line, repeats; sung lines are never labels', () => {
  const cases = {
    '[Verse 1]': { label: 'Verse 1', times: 1 }, '[Chorus: Mira Holt]': { label: 'Chorus', times: 1 }, '[Chorus x2]': { label: 'Chorus', times: 2 },
    'Verse 2:': { label: 'Verse 2', times: 1 }, 'CHORUS (x2)': { label: 'CHORUS', times: 2 }, 'Chorus x2': { label: 'Chorus', times: 2 },
    'Guitar solo - 16 bars': { label: 'Guitar solo - 16 bars', times: 1 }, 'Pre-chorus': { label: 'Pre-chorus', times: 1 },
    'Repeat chorus x2': { label: 'Chorus', times: 2, repeat: true }, '(Repeat Chorus)': { label: 'Chorus', times: 1, repeat: true },
    'Chorus: Copper lights': { label: 'Chorus', times: 1, rest: 'Copper lights' }
  };
  for (const [line, want] of Object.entries(cases)) assert.deepEqual(Object.assign({ repeat: undefined }, L.labelOf(line)), Object.assign({ repeat: undefined }, want), line);
  for (const line of ['(oh oh oh)', 'Break my heart again', 'Hook, line and sinker', 'The verse I never wrote', 'Hold on, hold on']) assert.equal(L.labelOf(line), null, line);
});

test('blank lines separate parts; a label alone repeats an earlier part, or is an instrumental; site leftovers dropped', () => {
  const p = L.parse('[Verse 1]\nThe harbor hums a quiet tune\nUnder a borrowed paper moon\n\nChorus x2\nCopper lights on the water\nHold on, hold on\n\n' +
    'Verse 2:\nThe gulls go home before the rain\n\n[Chorus]\n\nGuitar solo\n\nYou might also like\n12 Embed');
  assert.deepEqual(p, [
    { label: 'Verse 1', lines: ['The harbor hums a quiet tune', 'Under a borrowed paper moon'] },
    { label: 'Chorus', lines: ['Copper lights on the water', 'Hold on, hold on'], times: 2 },
    { label: 'Verse 2', lines: ['The gulls go home before the rain'] },
    { label: 'Chorus', lines: ['Copper lights on the water', 'Hold on, hold on'] },
    { label: 'Guitar solo', lines: [], inst: true }
  ]);
});

test('no labels at all: a block sung twice is the Chorus, the others are verses in order; text kept exactly as typed', () => {
  const p = L.parse('Salt on the window\nCarry me home\n\nOh the river <runs> & "slow"\n\nSalt on the window\nCarry me home\n\nLast one\r\n');
  assert.deepEqual(p.map((x) => x.label), ['Chorus', 'Verse 1', 'Chorus', 'Verse 2']);
  assert.equal(p[1].lines[0], 'Oh the river <runs> & "slow"');
  // A label in the middle of a block starts a part too.
  assert.deepEqual(L.parse('[Verse]\na\nb\n[Chorus]\nc').map((x) => [x.label, x.lines.length]), [['Verse', 2], ['Chorus', 1]]);
});

test('x2 written out, or kept once; text round-trips through the editor form', () => {
  const p = L.parse('[Chorus] x2\nla la\n\n[Solo]');
  assert.deepEqual(L.expandRepeats(p).map((x) => x.label), ['Chorus', 'Chorus', 'Solo']);
  assert.deepEqual(L.keepOnce(p), [{ label: 'Chorus', lines: ['la la'] }, { label: 'Solo', lines: [], inst: true }]);
  const q = L.parse('[Verse 1]\none\ntwo\n\nChorus x2\nthree\n\nGuitar solo\n\nVerse 2:\nfour');
  assert.deepEqual(L.parse(L.toText(q)), q);
  assert.equal(L.toText(q), '[Verse 1]\none\ntwo\n\n[Chorus] x2\nthree\n\n[Guitar solo]\n\n[Verse 2]\nfour');
});

test('the stage lines: every sung line, one step per instrumental; part starts; counts; saved record shape', () => {
  const p = L.expandRepeats(L.parse('[Verse 1]\na\nb\n\n[Chorus] x2\nc\n\n[Solo]\n\n[Verse 2]\nd'));
  assert.deepEqual(L.lines(p).map((l) => [l.text, l.label, l.first, !!l.inst]), [
    ['a', 'Verse 1', true, false], ['b', 'Verse 1', false, false], ['c', 'Chorus', true, false], ['c', 'Chorus', true, false], ['Solo', 'Solo', true, true], ['d', 'Verse 2', true, false]]);
  assert.deepEqual(L.partStarts(p).map((x) => [x.label, x.at]), [['Verse 1', 0], ['Chorus', 2], ['Chorus', 3], ['Solo', 4], ['Verse 2', 5]]);
  assert.deepEqual(L.summary(p), { parts: 5, lines: 5, steps: 6 });
  const rec = L.record(7, p, 'm1', null);
  assert.deepEqual(Object.keys(rec).sort(), ['parts', 'songId', 'text', 'timing', 'updatedBy']);
  assert.equal(rec.songId, '7'); assert.equal(rec.parts[3].lines.length, 0); assert.equal(rec.parts[3].inst, true);
  // Timing only counts while it has one time per stage line.
  assert.ok(L.timingFor({ parts: p, timing: { t: [0, 1, 2, 3, 4, 5] } }));
  assert.equal(L.timingFor({ parts: p, timing: { t: [0, 1, 2] } }), null, 'lines changed since');
  assert.equal(L.timingFor({ parts: p, timing: null }), null);
});

test('follower: the clock starts at the song\'s start (after the count-in); intro until the first line; moves on time; guesses after 3 lines with no tap', () => {
  const f = L.follower([4, 6, 8, 10, 12, 14]);   // an intro of 4 s, then a line every 2 s
  assert.deepEqual(f.at(0), { i: -1, guessing: false, scale: 1 });
  f.start(1000);
  assert.equal(f.at(4999).i, -1, 'intro'); assert.equal(f.until(0, 3000), 2, 'first line in 2 s');
  assert.equal(f.at(5000).i, 0); assert.equal(f.at(7000).i, 1);
  assert.equal(f.at(7000).guessing, false);
  assert.deepEqual(f.at(9000), { i: 2, guessing: true, scale: 1 }, 'three lines with no tap');
  // The band is slower tonight: the singer reaches line 3 (map 10 s) after 12 s.
  const a = f.snap(3, 13000);
  assert.equal(a.i, 3); assert.equal(a.guessing, false);
  assert.ok(a.scale > 1 && a.scale <= 1.33, 'slower: ' + a.scale);
  assert.equal(f.at(13000 + 2000).i, 3, 'the next line comes later than the map says');
  assert.equal(f.at(13000 + 2000 * a.scale + 10).i, 4);
});

test('follower: a jump (part label, going back) moves the place without learning; a long stop is ignored; never past the ends', () => {
  const f = L.follower([0, 2, 4, 6, 8, 10]);
  f.start(0);
  f.snap(4, 1000, { jump: true });
  assert.equal(f.state().scale, 1); assert.equal(f.state().learned, 0);
  f.snap(2, 2000);
  assert.equal(f.state().scale, 1, 'going back never learns');
  f.snap(5, 60000);
  assert.equal(f.state().scale, 1, 'a long stop (a break, a vamp) is not a tempo');
  assert.equal(f.at(999999).i, 5);
  assert.equal(f.snap(99, 1).i, 5);
  assert.equal(f.snap(-3, 1).i, 0);
  const g = L.follower([0, 2, 4, 6]); g.start(0); g.snap(1, 2000); g.snap(2, 4000); g.snap(3, 6000);
  assert.equal(g.state().scale, 1, 'presses on time keep the tempo');
});

test('one clock: taps become beats from the song\'s start; tonight\'s BPM turns them back into seconds; the count-in', () => {
  const m = L.mapFromTaps(10, [14, 16, 17.5], 120);
  assert.deepEqual(m, { t: [4, 6, 7.5], n: 3, start: 10, bpm: 120, b: [8, 12, 15] });
  assert.deepEqual(L.timesAt(m, 120), [4, 6, 7.5]);
  assert.deepEqual(L.timesAt(m, 96), [5, 7.5, 9.375], 'slower BPM: the same beats, later');
  assert.deepEqual(L.timesAt(L.mapFromTaps(10, [14], 0), 120), [4], 'no BPM: seconds as tapped');
  // STAGE-GIG-FIXES (Rich Dec 25: "i need two more bars of count in"): 3 bars by default, it was 1.
  assert.deepEqual(L.countIn({}, 500, 4), { bars: 3, clicks: 4, beatMs: 500, cueMs: 2000, ms: 6000 }, 'a cue bar (2 s) and 3 bars of count-in (6 s) at 120 BPM');
  assert.deepEqual(L.countIn({ countBars: 1 }, 500, 4).bars, 3, 'a song saved with the timing screen\'s old default (1) takes the new default');
  assert.deepEqual(L.countIn({ countBars: 2 }, 625, 3, 1), { bars: 2, clicks: 3, beatMs: 625, cueMs: 1875, ms: 3750 }, '2 bars of 3/4 at 96: the song\'s 2 is a floor under a device set to 1');
  assert.deepEqual(L.countIn({}, 500, 4, 1).bars, 1, 'Gig setup → Count-in 1 bar');
  assert.deepEqual(L.countIn({}, 500, 4, 8).ms, 16000, 'up to 8 bars');
  assert.deepEqual(L.countIn({}, 500, 4, 9).bars, 8);
  assert.deepEqual(L.countIn({ countSec: 5 }, 0, 0), { bars: 0, clicks: 0, beatMs: 1000, cueMs: 0, ms: 5000, secs: 5 }, 'no BPM: a countdown in seconds');
});

test('Gig mode cards carry a song\'s lyrics only when there are parts', () => {
  const doc = { parts: L.parse('a\nb') };
  const it = S.items([{ t: 'A', libId: 1 }, { t: 'B', libId: 2 }], (s) => ({ lyrics: s.libId === 1 ? doc : { parts: [] } }), () => false);
  assert.equal(it[0].lyrics, doc);
  assert.equal(it[1].lyrics, null);
});

test('the click: beats on one clock from its start; the bar\'s first beat; the count-in starts on the next beat', () => {
  const { OOT_STAGE_CLICK: C } = require('../../js/oot-stage-click.js');
  const c = C.create({ bpm: 120 });
  assert.equal(c.beatMs, 500);
  assert.equal(c.beatAt(0), null, 'not running');
  c.start(1000);
  assert.deepEqual(c.beatAt(1000), { n: 0, inBar: 0, side: 0, phase: 0 });
  assert.equal(c.beatAt(1499).n, 0); assert.equal(c.beatAt(1500).n, 1);
  assert.equal(c.beatAt(3000).inBar, 0, 'beat 5 starts bar 2');
  assert.equal(c.nextBeat(1200), 1500); assert.equal(c.nextBeat(1500), 1500);
  c.stop(); assert.equal(c.running(), false);
  assert.equal(C.create({ bpm: 0 }).beatMs, 0, 'no BPM: no click');
});

test('the cue bar and the count-in follow the meter: READY SET 3 4 then 1 2 3 4; 3/4, 2/4, 5/4; 6/8 and 12/8 by the big pulse or every eighth', () => {
  const { OOT_STAGE_CLICK: C } = require('../../js/oot-stage-click.js');
  const w = (ts, by, bars) => { const m = C.meter(ts, by); return L.cueWords(m.clicks, bars || 1); };
  assert.deepEqual(w('4/4'), { cue: ['READY', 'SET', '3', '4'], count: ['1', '2', '3', '4'] });
  assert.deepEqual(w('3/4'), { cue: ['READY', 'SET', '3'], count: ['1', '2', '3'] });
  assert.deepEqual(w('2/4'), { cue: ['READY', 'SET'], count: ['1', '2'] });
  assert.deepEqual(w('5/4').cue, ['READY', 'SET', '3', '4', '5']);
  assert.deepEqual(w('6/8'), { cue: ['READY', 'SET'], count: ['1', '2'] }, '6/8: the big pulse');
  assert.deepEqual(w('12/8').count, ['1', '2', '3', '4']);
  assert.deepEqual(w('6/8', 'each').count, ['1', '2', '3', '4', '5', '6'], 'every eighth');
  assert.deepEqual(w('7/8').count, ['1', '2', '3', '4', '5', '6', '7'], 'odd meters: every beat');
  assert.deepEqual(w('4/4', null, 2).count, ['1', '2', '3', '4', '2', '2', '3', '4'], 'two bars: each starts with its number');
  for (const ts of ['3/4', '4/4', '6/8']) for (const bars of [1, 2, 3, 4, 8]) {
    const n = C.meter(ts).clicks, got = w(ts, null, bars).count;
    assert.equal(got.length, n * bars); got.forEach((x, i) => assert.equal(x, String(i % n ? i % n + 1 : i / n + 1), ts + ', ' + bars + ' bars, click ' + (i + 1)));
  }
  const V = require('../../js/oot-stage-voice.js').OOT_STAGE_VOICE || global.OOT_STAGE_VOICE;
  if (V) for (const x of ['1', '2', '3', '4', '5', '6', '7', '8']) assert.ok(V.words.includes(x), 'the voice says ' + x);
  assert.equal(C.meter('6/8').note, '♩.', 'BPM is the dotted quarter in 6/8');
  assert.equal(C.create({ bpm: 120, meter: C.meter('6/8', 'each') }).beatMs, 500 / 3, 'every eighth: three clicks to the pulse');
  assert.equal(C.create({ bpm: 120, meter: C.meter('3/4') }).beatsPerBar, 3, 'beat 1 of each 3/4 bar is the accent');
});

test('get ready is whole bars at the song\'s tempo: 1 bar of its meter by default (Rich Dec 24); a device or song setting of 0-4 bars; seconds with no BPM', () => {
  const store = {};
  global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  try {
    const { OOT_STAGE_CLICK: C } = require('../../js/oot-stage-click.js');
    assert.equal(C.prefs().settleBars, null, 'the default by default');
    assert.deepEqual(C.settleFor(1000, 4), { bars: 1, ms: 4000, auto: true }, '60 BPM 4/4: 1 bar, 4 s');
    const fast = C.settleFor(60000 / 180, 4);
    assert.equal(fast.bars, 1); assert.ok(Math.abs(fast.ms - 1333.33) < 0.01, '180 BPM: still 1 bar (4 clicks), 1.33 s');
    assert.deepEqual(C.settleFor(500, 3), { bars: 1, ms: 1500, auto: true }, '3/4 at 120: 1 bar of 3 clicks');
    assert.equal(C.settleFor(1000, 2).ms, 2000, '6/8 counted in the big pulse: 2 pulses');
    assert.deepEqual(C.settleFor(500, 4, 0), { bars: 0, ms: 0, auto: false }, 'a song can have none');
    assert.deepEqual(C.settleFor(0, 0), { bars: 0, ms: 2000, secs: 2 }, 'no BPM: 2 seconds');
    C.savePrefs(Object.assign(C.prefs(), { settleBars: 3 }));
    assert.equal(C.settleFor(1000, 4).bars, 3, 'this device: 3 bars');
    assert.equal(C.settleFor(1000, 4, 1).bars, 1, 'the song\'s own setting wins');
    C.savePrefs(Object.assign(C.prefs(), { settleBars: 9 }));
    assert.equal(C.prefs().settleBars, 4, 'at most 4 bars');
    // Every word lands on a click at both tempos: settle, the cue bar and the count-in are whole clicks from Start.
    for (const bpm of [60, 180]) {
      const beat = 60000 / bpm, st = C.settleFor(beat, 4, null).ms, cnt = L.countIn({}, beat, 4, C.prefs().countBars);
      assert.ok(Math.abs((st / beat) - Math.round(st / beat)) < 1e-9 && Math.abs(cnt.cueMs / beat - 4) < 1e-9 && Math.abs(cnt.ms / beat - 12) < 1e-9, bpm + ' BPM (3 bars of count-in)');
    }
  } finally { delete global.localStorage; }
});

test('a saved song keeps its count-in bars, how a compound meter counts, and its own get-ready bars', () => {
  const r = L.record('1', L.parse('a'), 'm', null, { countBars: 2, countBy: 'each', countSec: 4, settleBars: 6 });
  assert.equal(r.countBars, 2); assert.equal(r.countBy, 'each'); assert.equal(r.countSec, 4); assert.equal(r.settleBars, 4);
  const d = L.record('1', L.parse('a'), 'm', null, { countBars: 5, countBy: 'odd', settleBars: null });
  assert.equal(d.countBars, 1); assert.equal('countBy' in d, false); assert.equal('settleBars' in d, false, 'each device\'s own setting');
});

// STAGE-LYRICS-CHORDPRO: ChordPro files (Songbook by Linkesoft and other chord apps) into the band's parts. The files
// in test/fixtures/chordpro/ are invented for these tests (invented songs and lyrics).
const C = require('../../js/oot-chordpro.js');
const fsx = require('node:fs');
const fixture = (n) => fsx.readFileSync(new URL('./fixtures/chordpro/' + n, import.meta.url), 'utf8');

test('ChordPro: title, artist, key, tempo, time and capo; sections, {chorus}, comments as notes or part names, chords kept', () => {
  const r = C.parse(fixture('lantern-road.cho'));
  assert.deepEqual(r.meta, { title: 'Lantern Road', artist: 'The Fictionals', key: 'D', tempo: 96, time: '3/4', capo: '2' });
  assert.deepEqual(r.parts.map((p) => [p.label, p.lines.length, !!p.inst]), [['Intro', 0, true], ['Verse 1', 3, false], ['Chorus', 2, false], ['Verse 2', 2, false],
    ['Chorus', 2, false], ['Fiddle solo', 0, true], ['Bridge', 1, false], ['Last chorus', 1, false]]);
  const [intro, v1, ch, v2, ch2, , br, last] = r.parts;
  assert.deepEqual(intro.chords, ['[D] [G] [D] [A]'], 'a chords-only block is an instrumental part, its chords kept');
  assert.deepEqual(v1.lines, ['Lantern road and the lamps burn low', 'I follow the light where the river goes', 'Every mile is a song I know'], 'chords out of the words');
  assert.equal(v1.chords[1], 'I [A]follow the light where the [D]river goes', 'kept, line by line, for the chords feature');
  assert.deepEqual(v1.fmt, ['', '', 'b'], '<b> makes the line bold');
  assert.deepEqual(v1.notes, [{ at: 0, text: 'Build slowly, drums on the second line' }], '{c:} is a performer note');
  assert.deepEqual(ch.fmt, ['h', ''], 'Songbook {soh}…{eoh}: a highlighted line');
  assert.deepEqual(v2.notes, [{ at: 1, text: 'softer here', s: 'i' }], '{ci:} inside a section: an italic note before its line');
  assert.deepEqual(ch2.lines, ch.lines, '{chorus} repeats the last chorus');
  assert.deepEqual(br.fmt, ['i']);
  assert.deepEqual(last.notes, [{ at: 0, text: 'Last chorus: everyone sings', s: 'h' }], '{highlight:} is a highlighted note');
  assert.deepEqual(r.ignored, { define: 1 });
  assert.equal(r.stats.notes, 3);
  assert.ok(r.stats.chords >= 20);
});

test('ChordPro: two songs in one file, {st:} as the artist, [Chorus] lines as labels and repeats, tab left out, tempo "120bpm"', () => {
  const songs = C.split(fixture('two-songs-songbook.chopro'));
  assert.equal(songs.length, 2);
  const a = C.parse(songs[0]), b = C.parse(songs[1]);
  assert.deepEqual(a.meta, { title: 'Quiet Pier', artist: 'The Fictionals', key: 'Am', tempo: 84 });
  assert.deepEqual(a.parts.map((p) => p.label), ['Verse 1', 'Chorus', 'Chorus'], 'a [Chorus] alone later repeats it');
  assert.deepEqual(a.parts[1].fmt, ['h', ''], '<span background="yellow">: highlighted');
  assert.deepEqual(b.meta, { title: 'Salt Road', artist: 'Copper Lane', tempo: 120, time: '6/8' });
  assert.deepEqual(b.parts.map((p) => p.label), ['Chorus', 'Chorus'], 'a block sung twice is the Chorus');
  assert.equal(b.stats.skipped, 1, 'the tab section is left out');
  assert.ok(!b.parts.some((p) => p.lines.some((l) => /e\|/.test(l))));
});

test('ChordPro: detection, bad meta ignored, tags and entities never kept as markup, plain .txt is not ChordPro', () => {
  assert.equal(C.looksLike(fixture('plain.txt')), false);
  assert.equal(C.looksLike('{title: X}\nWords'), true);
  assert.equal(C.looksLike('[G]One [C]two [D]three'), true);
  assert.equal(C.looksLike('[Chorus]\nHold on'), false, 'a label in brackets is not a chord');
  const r = C.parse('{tempo: 900}\n{time: 3/5}\n{key: Bb major please}\n<b onclick="x()">Hello &amp; <script>bye</script></b>');
  assert.deepEqual(r.meta, { key: 'Bb' });
  assert.deepEqual(r.parts[0].lines, ['Hello & bye']);
  assert.deepEqual(r.parts[0].fmt, ['b']);
  assert.equal(C.isChord('F#m7/C#'), true); assert.equal(C.isChord('Chorus'), false); assert.equal(C.isChord('N.C.'), true);
});

test('ChordPro extras survive the record, the stage lines, x2 written out, and an edit of other lines (carry)', () => {
  const parts = C.parse(fixture('lantern-road.cho')).parts;
  const rec = L.record('s1', parts, 'm', null);
  assert.deepEqual(rec.parts[1].fmt, ['', '', 'b']);
  assert.equal(rec.parts[1].chords.length, 3);
  assert.deepEqual(rec.parts[0], { label: 'Intro', lines: [], inst: true, chords: ['[D] [G] [D] [A]'] });
  assert.ok(!/\[(D|G|A|Bm)\]/.test(rec.text), 'the plain text has no chords');
  const ls = L.lines(rec.parts);
  assert.deepEqual(ls[1].notes, [{ at: 0, text: 'Build slowly, drums on the second line' }]);
  assert.equal(ls[3].fmt, 'b');
  const bad = L.record('s1', [{ label: 'A', lines: ['x'], fmt: ['<b>'], notes: [{ at: 9, text: ' n ', s: 'zz' }] }], 'm', null);
  assert.deepEqual([bad.parts[0].fmt, bad.parts[0].notes], [undefined, [{ at: 1, text: 'n' }]], 'only known marks; notes clamped');
  assert.deepEqual(L.expandRepeats([Object.assign({}, rec.parts[2], { times: 2 })]).map((p) => p.fmt), [['h', ''], ['h', '']]);
  // The editor: the singer changes one word of Verse 1's second line; the others keep their formatting and notes.
  const edited = L.parse(L.toText(rec.parts).replace('I follow the light', 'We follow the light'));
  const kept = L.carry(rec.parts, edited);
  const v1 = kept.find((p) => p.label === 'Verse 1');
  assert.deepEqual(v1.fmt, ['', '', 'b']);
  assert.deepEqual(v1.chords.map(Boolean), [true, false, true], 'the changed line loses its chords');
  assert.deepEqual(v1.notes, [{ at: 0, text: 'Build slowly, drums on the second line' }]);
  assert.deepEqual(L.carry([{ label: 'A', lines: ['x'] }], [{ label: 'A', lines: ['x'] }]), [{ label: 'A', lines: ['x'] }], 'nothing to carry: unchanged');
});

// The simpler stage screen (Dec 24): the click's Visual / Audio / Both / Off, the spoken cue booked on the beat, sizes kept
// per song or for all songs, and a stomp box's learned buttons. All on this device (a stand-in localStorage here).
function fakeStore() { const store = {}; global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }; return store; }

test('the click: Visual by default; older on/off switches read as the same choice; Audio and Both make sound', () => {
  const store = fakeStore();
  try {
    const { OOT_STAGE_CLICK: C } = require('../../js/oot-stage-click.js');
    assert.deepEqual([C.prefs().mode, C.prefs().visual, C.prefs().sound, C.prefs().volume], ['visual', true, false, 0.85]);
    store.oot_click_prefs = JSON.stringify({ visual: true, sound: true }); assert.equal(C.prefs().mode, 'both');
    store.oot_click_prefs = JSON.stringify({ visual: false, sound: true }); assert.equal(C.prefs().mode, 'audio');
    store.oot_click_prefs = JSON.stringify({ visual: false }); assert.equal(C.prefs().mode, 'off');
    const p = C.setPrefs({ mode: 'audio', settleBars: 2 });
    assert.deepEqual([p.mode, p.visual, p.sound, p.settleBars], ['audio', false, true, 2]);
    assert.deepEqual(C.MODES, ['visual', 'audio', 'both', 'off']);
  } finally { delete global.localStorage; }
});

test('the spoken cue and count are booked at their beats on the audio clock, with the clicks; a missing word is a tone; Visual books nothing', () => {
  fakeStore();
  const booked = []; let audio;
  class Node { connect() {} }
  global.AudioContext = class { constructor() { audio = this; this.currentTime = 50; this.state = 'running'; this.destination = {}; }
    createOscillator() { const o = new Node(); o.frequency = {}; o.start = (w) => booked.push(['osc', w]); o.stop = () => {}; return o; }
    createGain() { const g = new Node(); g.gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 1 }; return g; }
    createBufferSource() { const s = new Node(); s.start = (w, off) => booked.push(['word', w, off]); return s; } };
  global.self = global; const realNow = Date.now; let t = 1000000; Date.now = () => t;
  const perf = Object.getOwnPropertyDescriptor(global, 'performance'); Object.defineProperty(global, 'performance', { value: { now: () => t }, configurable: true, writable: true });
  try {
    delete require.cache[require.resolve('../../js/oot-stage-click.js')];
    require('../../js/oot-stage-click.js');
    const C = global.OOT_STAGE_CLICK;   // with `self` present the module attaches to it, as in a browser
    global.OOT_STAGE_VOICE = { get: (w) => (w === 'READY' ? { buf: {}, off: 0.004 } : null), load() {} };
    C.setPrefs({ mode: 'both' });
    const k = C.create({ bpm: 60, meter: C.meter('4/4') });
    k.start();
    assert.deepEqual(C.log.map((e) => [e.type, e.at, e.when]), [['click', t + 15, 50.015]], 'the first click at Start: 15 ms on, so it can sound on time');
    const o = k.origin();
    k.say([{ at: o + 4000, word: 'READY', kind: 'cue', down: true }, { at: o + 5000, word: 'SET', kind: 'cue' }]);
    t += 3915; audio.currentTime += 3.915; k.start();   // the look-ahead pass, 100 ms before READY
    const ready = C.log.find((e) => e.word === 'READY');
    assert.deepEqual([ready.type, ready.at, Math.round((ready.when - ready.ctxAt) * 1000)], ['voice', 1004015, 100], 'READY 1 bar after Start, 100 ms ahead on the audio clock');
    assert.ok(booked.some((b) => b[0] === 'word' && b[2] === 0.004), 'from where the word starts in its clip');
    t += 1000; audio.currentTime += 1; k.start();
    assert.equal(C.log.find((e) => e.word === 'SET').type, 'tone', 'no clip: a tone on the beat');
    C.log.length = 0; C.setPrefs({ mode: 'visual' }); t += 1000; audio.currentTime += 1; k.start();
    assert.equal(C.log.length, 0, 'Visual: no sound booked');
    k.stop();
  } finally { Date.now = realNow; Object.defineProperty(global, 'performance', perf); delete global.AudioContext; delete global.OOT_STAGE_VOICE; delete global.OOT_STAGE_CLICK; delete global.self; delete global.localStorage; delete require.cache[require.resolve('../../js/oot-stage-click.js')]; }
});

// CLICK-ACCURACY (Dec 31, the drummer's request): every gap is the beat, whatever the phone does. The phone here is a stand-in:
// its own clock can be changed, its sound clock moves in 10.7 ms blocks, runs 60 parts a million fast, stops for a call,
// and comes out late.
test('the click keeps its beat: gaps under 1 ms through a changed clock and late timers; heard on the beat through slow headphones; back on the grid after a call', () => {
  fakeStore();
  let wall = 5e8, mono = 1000, sound = 3, audio, state = 'running', made = [];
  class Node { connect() {} disconnect() {} stop(w) { if (w === 0) this.cut = true; } }
  global.AudioContext = class { constructor() { audio = this; this.destination = {}; this.outputLatency = 0.18; }
    get state() { return state; } resume() {}
    get currentTime() { return Math.floor(sound / 0.0107) * 0.0107; }
    createOscillator() { const o = new Node(); o.frequency = {}; o.start = (w) => { o.w = w; made.push(o); }; return o; }
    createGain() { const g = new Node(); g.gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {} }; return g; } };
  global.self = global; const realNow = Date.now; Date.now = () => wall;
  const perf = Object.getOwnPropertyDescriptor(global, 'performance'); Object.defineProperty(global, 'performance', { value: { now: () => mono }, configurable: true, writable: true });
  const timers = [], si = global.setInterval, ci = global.clearInterval;
  global.setInterval = (f, ms) => timers.push({ f, ms, due: mono + ms }); global.clearInterval = (i) => { if (timers[i - 1]) timers[i - 1].f = null; };
  let late = 0;
  const run = (ms) => { for (let e = 0; e < ms; e++) { mono++; wall++; if (state === 'running') sound += 0.001 * 1.00006;
    timers.forEach((x) => { if (x.f && mono >= x.due) { late = (late * 7 + 5) % 23; x.due = mono + x.ms + late; x.f(); } }); } };
  try {
    delete require.cache[require.resolve('../../js/oot-stage-click.js')]; require('../../js/oot-stage-click.js');
    const C = global.OOT_STAGE_CLICK; C.setPrefs({ mode: 'both' }); C.unlock(); run(400);
    const k = C.create({ bpm: 97, meter: C.meter('4/4') }), beat = 60 / 97; k.start();
    const o = k.origin(), m0 = mono, s0 = sound;
    assert.ok(o - C.now() > 180 && o - C.now() < 200, 'Start waits for the headphones: the first click is heard with its flash');
    run(20000); wall += 3600000; run(20000); wall -= 7200000; run(20000);   // the phone's clock: an hour on, then two back
    const heard = () => made.filter((x) => !x.cut).map((x) => x.w), w = heard();
    const gaps = w.slice(1).map((x, i) => Math.abs(x - w[i] - beat) * 1000);
    assert.ok(w.length >= 96, 'every click there: ' + w.length); assert.ok(Math.max(...gaps) < 0.25, 'worst gap ' + Math.max(...gaps) + ' ms');
    const off = (x, n) => m0 + (x - s0) * 1000 / 1.00006 + 180 - (m0 + (o - (C.now() - (mono - m0))) + n * beat * 1000);   // when it's heard against its beat, ms
    w.forEach((x, n) => assert.ok(Math.abs(off(x, n)) < 12, 'click ' + n + ' heard with its beat: ' + off(x, n)));
    const n0 = w.length; state = 'interrupted'; run(4000); assert.ok(heard().length - n0 <= 1, 'nothing piles up during a call'); state = 'running'; run(4000);
    const back = C.log.filter((e) => e.type === 'click').slice(-4);
    back.forEach((e) => { const x = (e.at - o) / 1000 / beat; assert.ok(Math.abs(x - Math.round(x)) < 1e-6, 'on the same beat as before the call'); });
    back.slice(1).forEach((e, i) => assert.ok(Math.abs(e.when - back[i].when - beat) < 0.001, 'and evenly spaced again'));
    const before = made.length; k.stop(); assert.ok(made.slice(0, before).every((x) => x.cut || x.w <= audio.currentTime + 0.03), 'Stop is stop: nothing sounds after it');
  } finally { Date.now = realNow; global.setInterval = si; global.clearInterval = ci; Object.defineProperty(global, 'performance', perf); for (const g of ['AudioContext', 'OOT_STAGE_CLICK', 'self', 'localStorage']) delete global[g]; delete require.cache[require.resolve('../../js/oot-stage-click.js')]; }
});

// CLICK-LATE-NOT-SILENT (Dec 31): sounds are sent early by the delay the headphones report, so slow ones need them booked further ahead.
test('slow headphones: every click and count word sounds, once, at any reported delay; a delay that changes mid-song; Stop and new words leave nothing late behind; after a call, only what is still to come', () => {
  fakeStore();
  let mono, made, timers, lat, audio, cut, held, block = 0.0107;   // cut: the sound is stopped, as by a call; held: for how long in all, ms
  const realNow = Date.now, si = global.setInterval, ci = global.clearInterval, perf = Object.getOwnPropertyDescriptor(global, 'performance'), path = require.resolve('../../js/oot-stage-click.js');
  class Node { connect() {} disconnect() {} stop(w) { if (w === 0) this.cut = true; } }
  const run = (ms) => { for (let e = 0; e < ms; e++) { mono++; if (cut) held++; if (cut !== 'locked') timers.forEach((x) => { if (x.f && mono >= x.due) { x.due = mono + x.ms + mono % 9; x.f(); } }); } };
  const fresh = (delay) => {
    mono = 1000; made = []; timers = []; lat = delay; cut = false; held = 0;
    global.AudioContext = class { constructor() { audio = this; this.destination = {}; }
      get state() { return cut === 'said' || cut === 'locked' ? 'interrupted' : 'running'; } get outputLatency() { return lat; } resume() {} get currentTime() { return Math.floor((mono - 400 - held) / 1000 / block) * block; }
      createOscillator() { const o = new Node(); o.frequency = {}; o.start = (w) => { o.w = w; made.push(o); }; return o; }
      createGain() { const g = new Node(); g.gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {} }; return g; } };
    delete require.cache[path]; delete global.OOT_STAGE_CLICK; require(path);
    const C = global.OOT_STAGE_CLICK; C.setPrefs({ mode: 'both' }); C.unlock(); run(300); return C;
  };
  const sentAt = (e) => e.when * 1000 + 400;   // when it's sent to the headphones, on the page's clock
  const clear = (name) => assert.ok(made.every((x) => x.cut || x.w * 1000 + 400 <= mono + 31), name + 'nothing sounds after Stop');
  const clearAfter = (name) => assert.ok(made.every((x) => x.cut || x.w <= audio.currentTime + 0.042), name + 'nothing sounds after Stop');
  const count = (o, B) => ['READY', 'SET', '1', '2', '3', '4'].map((word, i) => ({ at: o + (i < 2 ? i * 2 : i + 2) * B, word, kind: i < 2 ? 'cue' : 'count', down: !i }));
  global.self = global; Date.now = () => 5e8 + mono; Object.defineProperty(global, 'performance', { value: { now: () => mono }, configurable: true, writable: true });
  global.setInterval = (f, ms) => timers.push({ f, ms, due: mono + ms }); global.clearInterval = (i) => { if (timers[i - 1]) timers[i - 1].f = null; };
  try {
    for (const bpm of [60, 114, 240]) for (const d of [0, 0.18, 0.25, 0.3, 0.4, 0.5, 0.8, 30, Infinity]) {
      const C = fresh(d), k = C.create({ bpm, meter: C.meter('4/4') }), B = 60000 / bpm, name = bpm + ' BPM, ' + d + ' s: '; k.start(); const o = k.origin(); k.say(count(o, B));
      assert.ok(o - C.now() <= 520, name + 'Start never waits longer than half a second');
      run(o - C.now() + 20 * B - 5);
      const L = C.log.filter((e) => e.type === 'click'), W = C.log.filter((e) => e.word), page = mono - C.now();
      assert.deepEqual(L.map((e) => e.n + 0).filter((n) => n < 20), [...Array(20).keys()], name + 'every click, once');
      assert.equal(W.map((e) => e.word).join(' '), 'READY SET 1 2 3 4', name + 'every word, once');
      if (d <= 0.5) L.concat(W).forEach((e) => assert.ok(Math.abs(sentAt(e) + d * 1000 - page - e.at) < 14, name + (e.word || e.n) + ' heard on its beat'));
      k.stop(); clear(name);
    }
    // Headphones connected mid-song, or dropped.
    for (const bpm of [60, 114, 240]) for (const [d0, d1] of [[0, 0.4], [0.4, 0], [0.1, 0.3], [0, 30]]) {
      const C = fresh(d0), k = C.create({ bpm, meter: C.meter('4/4') }), B = 60000 / bpm, name = bpm + ' BPM, ' + d0 + ' to ' + d1 + ': '; k.start(); const o = k.origin();
      run(3210); lat = d1; const t1 = C.now(); run(o - C.now() + 40 * B - 5);
      const L = C.log.filter((e) => e.type === 'click'), ns = L.map((e) => e.n), page = mono - C.now();
      for (let n = 0; n < 40; n++) assert.ok(ns.includes(n), name + 'click ' + n + ' sounds');
      const twice = ns.filter((n, i) => ns.indexOf(n) !== i);
      assert.ok(twice.every((n) => d1 < d0 && o + n * B > t1 && o + n * B < t1 + 500), name + 'sent again only if the dropped headphones had it: ' + twice);
      L.filter((e) => e.at > t1 + 1200).forEach((e) => assert.ok(Math.abs(sentAt(e) + Math.min(500, d1 * 1000) - page - e.at) < 14, name + 'then back on the beat'));
      L.forEach((e) => assert.ok(sentAt(e) - page - e.at < 20, name + 'never later than the headphones are slow'));
      k.stop(); clear(name);
    }
    // At 400 ms: the count skipped, a new volume, the bar moved, a new volume: no old word, no click lost or doubled.
    const C = fresh(0.4), k = C.create({ bpm: 114, meter: C.meter('4/4') }), B = 60000 / 114; k.start(); const o = k.origin(); k.say(count(o, B)); run(Math.round(o - C.now() + 2 * B - 420));
    k.say([]); const words = C.log.filter((e) => e.word).length; run(100); C.setPrefs({ volume: 0.5 }); run(70); k.align(o + 4 * B); run(3000); C.setPrefs({ volume: 0.9 }); run(2000);
    assert.equal(C.log.filter((e) => e.word).length, words, 'no word after the count is skipped');
    const beats = C.log.filter((e) => e.type === 'click').map((e) => Math.round((e.at - o) / B) + 0); assert.deepEqual(beats, [...Array(beats.length).keys()], 'each beat once, in order');
    k.stop(); clear('');
    // CLICK-AFTER-CUT: the sound stops for a while (a call), whether the phone says so or not, or is locked and stops the page's timers too. What was missed stays silent; what is still to come is there once.
    for (const bpm of [60, 114, 240]) for (const d of [0, 0.2, 0.4]) for (const gap of [900, 1500, 3000, 12000]) for (const how of ['said', 'unsaid', 'locked']) for (const at of [1, 11]) {   // in the count, or mid-song
      const C = fresh(d), k = C.create({ bpm, meter: C.meter('4/4') }), B = 60000 / bpm, name = [bpm, d, gap, how, at].join(' ') + ': '; k.start(); const o = k.origin(); k.say(count(o, B));
      run(Math.round(o - C.now() + at * B + 90)); const c0 = audio.currentTime; cut = how; run(gap); cut = false; const back = C.now(); run(Math.round(2000 + 6 * B));
      const page = mono - C.now(), heard = made.filter((x) => !x.cut && x.w > c0 + 0.012).map((x) => x.w * 1000 + 400 + held + d * 1000 - page), late = [];
      heard.forEach((h) => { const n = Math.round((h - o) / B), off = h - o - n * B; if (Math.abs(off) > 15) late.push([Math.round(h - back), Math.round(off)]); });
      assert.ok(late.every(([x, off]) => x <= 2 * d * 1000 + 80 && Math.abs(off) <= 60 + d * 1000), name + 'off its beat only at first, slow headphones by their own delay [ms after the sound is back, ms off]: ' + JSON.stringify(late));
      const L = C.log.filter((e) => e.type === 'click' && e.at >= back - 1 && e.at < back + 6 * B).map((e) => Math.round((e.at - o) / B)).sort((x, y) => x - y); assert.deepEqual(L, L.map((_, i) => L[0] + i), name + 'each beat to come, once');
      assert.ok(o + L[0] * B - back < B + 100, name + 'from the next beat on (telling a cut takes two looks: a beat in the first 0.1 s can be missed)'); k.stop(); clearAfter(name);
    }
    // A sound clock that moves in 43 ms steps: a second after a cut the click is on its beat again, not a step off for minutes.
    block = 0.043; for (const gap of [1500, 2210, 3330, 4040]) {
      const C = fresh(0), k = C.create({ bpm: 114, meter: C.meter('4/4') }); k.start(); run(3000); const was = C.log.at(-1); cut = 'said'; run(gap); cut = false; run(6000);
      const e = C.log.at(-1), shift = (e.when * 1000 + held - e.at) - (was.when * 1000 - was.at); assert.ok(Math.abs(shift) < 12, gap + ' ms cut: ' + shift + ' ms off'); k.stop();
    }
    // Sound clocks that move in big steps. Each beat sounds once in ordinary play, also after Stop and Start or a new tempo; after a cut it's even within 3 s and stays so.
    const heardBy = (o, B, from, to) => { const by = {}, page = mono - Date.now() + 5e8; made.filter((x) => !x.cut).forEach((x) => { const t = x.w * 1000 + 400 + held - page, n = Math.round((t - o) / B); if (t > from - B / 2 && t < to) (by[n] = by[n] || []).push(t - o - n * B); }); return by; };
    const once = (by, o, B, from, to, name) => { for (let n = Math.ceil((from - o) / B - 1e-6); n < Math.floor((to - o) / B); n++) assert.equal((by[n] || []).length, 1, name + 'beat ' + n + ' sounds once'); };
    for (const step of [0.064, 0.1, 0.128, 0.17, 0.2]) for (const bpm of [60, 114, 240]) for (const phase of [0, 13, 26, 39, 71]) {
      block = step; const C = fresh(0), name = [step, bpm, phase].join(' ') + ': '; run(phase); let k = C.create({ bpm, meter: C.meter('4/4') }); k.start(); let o = k.origin() - 5e8; run(8000); once(heardBy(o, k.beatMs, o, mono - 400), o, k.beatMs, o, mono - 400, name);
      for (const next of [bpm, bpm + 6]) { k.stop(); run(120); made = []; if (next !== bpm) k = C.create({ bpm: next, meter: C.meter('4/4') }); k.start(); o = k.origin() - 5e8; run(5000); once(heardBy(o, k.beatMs, o, mono - 400), o, k.beatMs, o, mono - 400, name + 'started again at ' + next + ', '); }
      k.stop();
    }
    for (const step of [0.043, 0.064]) for (const how of ['said', 'unsaid']) for (const gap of [1500, 2210, 3330]) for (const phase of [0, 17, 34, 51]) {
      block = step; const C = fresh(0), k = C.create({ bpm: 114, meter: C.meter('4/4') }), name = [step, how, gap, phase].join(' ') + ': '; run(phase); k.start(); const o = k.origin() - 5e8; run(4000); cut = how; run(gap); cut = false; const back = mono; run(20000);
      const by = heardBy(o, k.beatMs, back + 3000, mono - 400), off = Object.values(by).flat(); once(by, o, k.beatMs, back + 3000, mono - 400, name);
      assert.ok(Math.max(...off) - Math.min(...off) < 6, name + 'even: ' + off.map(Math.round)); assert.ok(Math.max(...off.map(Math.abs)) <= 40, name + 'on the beat: ' + off.map(Math.round)); k.stop();
    }
    // The next song, started just after a cut: its first click sounds, on its beat.
    for (const next of [25, 40, 90]) { block = 0.0107; const C = fresh(0), a = C.create({ bpm: 114, meter: C.meter('4/4') }); a.start(); run(4321); cut = 'unsaid'; run(1500); a.stop(); cut = false; run(next); made = [];
      const k = C.create({ bpm: 171, meter: C.meter('3/4') }); k.start(); const o = k.origin() - 5e8; run(3000); const by = heardBy(o, k.beatMs, o, mono - 400); once(by, o, k.beatMs, o, mono - 400, next + ' ms after a cut: '); assert.ok(Math.abs(by[0][0]) < 20, next + ' ms after a cut, the first click is ' + by[0][0] + ' ms off'); k.stop(); }
    block = 0.0107;
    // Clocks that never agree (a delay that keeps changing): it can wander, but it never goes silent for good.
    for (const wobble of [[0, 0.3], [0, 0.1, 0.2, 0.3, 0.4], [0.05, 0.35, 0.35, 0]]) {
      const C = fresh(0), k = C.create({ bpm: 114, meter: C.meter('4/4') }); k.start(); for (let i = 0; i < 800; i++) { lat = wobble[i % wobble.length]; run(25); }
      const ns = new Set(C.log.filter((e) => e.type === 'click').map((e) => e.n)); for (let n = 0; n < 36; n++) assert.ok(ns.has(n), wobble + ': click ' + n + ' sounds'); k.stop();
    }
  } finally { Date.now = realNow; global.setInterval = si; global.clearInterval = ci; Object.defineProperty(global, 'performance', perf); for (const g of ['AudioContext', 'OOT_STAGE_CLICK', 'self', 'localStorage']) delete global[g]; delete require.cache[path]; }
});

test('text size: one size for every song; setting it clears sizes an older version kept for a song or a night; never under the floor', () => {
  const store = fakeStore();
  try {
    const S = require('../../js/oot-stage-settings.js');
    store.oot_stage_scale = '1.1'; store.oot_stage_song_sizes = '{"s1":1.7}'; store.oot_stage_tonight_sizes = '{"day":"x","sizes":{"s1":1.7}}';
    assert.equal(S.size.device(), 1.1, 'an older one-song size is not used');
    S.size.set(1.3); assert.equal(S.size.device(), 1.3);
    assert.deepEqual([store.oot_stage_song_sizes, store.oot_stage_tonight_sizes], [undefined, undefined], 'gone at the first change');
    S.size.set(9); assert.equal(S.size.device(), 2);
    assert.deepEqual([S.size.clamp(0.1), S.size.clamp(9)], [0.55, 2], 'limits: the next lines stay at 13 px or more');
    assert.deepEqual(S.prefs(), { songInfo: false, lineButtons: false, full: false, awake: true }, 'song info and line buttons off by default');
  } finally { delete global.localStorage; }
});

// STAGE-FLASH: the flashes are animations set going once from the click's plan. Here each one is read back at any moment.
test('the flashes: left, right, left, right from Start to the end of the song in every meter, wherever the bar starts again; gold on beat 1, green in the last bar; no drift over 6 minutes', () => {
  const store = fakeStore(); global.self = global;
  try {
    delete require.cache[require.resolve('../../js/oot-stage-click.js')]; require('../../js/oot-stage-click.js');
    const C = global.OOT_STAGE_CLICK;
    for (const ts of ['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '12/8']) for (const bpm of [60, 97, 120, 183]) for (const skip of [0, 1, 2, 3]) {
      const k = C.create({ bpm, meter: C.meter(ts) }), per = k.beatsPerBar, B = k.beatMs, t0 = 5000000, cue = t0 + (skip || per) * B, song = cue + 4 * per * B;
      k.start(t0); k.align(cue); k.last(song - per * B, song);
      const runs = C.flashes(k, true), shown = (t) => runs.filter((r) => { const at = (t - r.from) / r.ms; if (at < 0 || at >= r.rounds) return false; let on = 0; for (const f of r.frames) if (f.offset <= at % 1) on = f.opacity; return on; });
      const beats = Math.floor(360000 / B);
      for (const i of [...Array(60).keys(), beats - 2, beats - 1, beats]) {
        const n = i - (skip || per), at = t0 + i * B, tag = ts + ' ' + bpm + ' skip ' + skip + ' beat ' + i, down = (n < 0 ? i : n) % per === 0, green = at > song - per * B - 1 && at < song - 1;
        const a = shown(at + 0.5);
        assert.deepEqual(a.map((r) => [r.side, r.look]), [[i % 2, green ? (down ? 'last1' : 'last') : down ? 'gold' : 'blue']], tag);
        assert.equal(shown(at + B * 0.45 - 0.5).length, 1, tag + ': lit to 45% of the beat'); assert.equal(shown(at + B * 0.45 + 0.5).length, 0, tag + ': then dark'); assert.equal(shown(at - 0.5).length, 0, tag + ': not early');
      }
      k.stop(); assert.deepEqual(C.flashes(k, true), [], 'stopped');
    }
    const k = C.create({ bpm: 120 }); k.start(1000); const plain = C.flashes(k, false); k.stop();
    assert.ok(plain.length === 2 && plain.every((r) => r.look === 'blue'), 'the accent off');
  } finally { delete global.OOT_STAGE_CLICK; delete global.self; delete global.localStorage; delete require.cache[require.resolve('../../js/oot-stage-click.js')]; }
});

test('pedal buttons: the usual keys with no setup; a learned button wins, one job each; other keys do nothing', () => {
  fakeStore();
  try {
    const { pedal: P } = require('../../js/oot-stage-settings.js');
    assert.deepEqual(['ArrowRight', 'PageDown', ' ', 'Enter', 'ArrowLeft', 'PageUp', 'b'].map(P.action), ['go', 'go', 'go', 'go', 'back', 'back', null]);
    P.learn('go', 'b'); P.learn('song', 'n'); P.learn('part', 'PageDown');
    assert.deepEqual(['b', 'n', 'PageDown', 'ArrowRight', 'x'].map(P.action), ['go', 'song', 'part', 'go', null], 'PageDown now means Next part');
    P.learn('back', 'b'); assert.deepEqual([P.action('b'), P.keys().go], ['back', undefined], 'one button, one job');
    P.clear(); assert.equal(P.action('n'), null);
  } finally { delete global.localStorage; }
});

test('STAGE-GIG-FIXES: a song with no timing moves at an even pace from its length, else 2 bars a line at its BPM, else 4 s; a solo counts as 4 lines', () => {
  const ls = L.lines(L.parse('[Verse 1]\na\nb\n\n[Guitar solo]\n\n[Verse 2]\nc\nd'));
  assert.equal(ls.length, 5);
  assert.equal(L.durSec('3:30'), 210); assert.equal(L.durSec('245'), 245); assert.equal(L.durSec(''), 0); assert.equal(L.durSec('about 3 min'), 0);
  const byLen = L.evenTimes(ls, { dur: 160, beatMs: 500, clicks: 4 });
  assert.equal(byLen.from, 'length'); assert.equal(byLen.unit, 20);
  assert.deepEqual(byLen.times, [0, 20, 40, 120, 140], 'the last line ends with the song; the solo takes 4 lines\' time');
  const byBpm = L.evenTimes(ls, { dur: 0, beatMs: 500, clicks: 4 });
  assert.equal(byBpm.from, 'bpm'); assert.deepEqual(byBpm.times, [0, 4, 8, 24, 28], '2 bars of 4/4 at 120 = 4 s a line');
  const none = L.evenTimes(ls, {});
  assert.equal(none.from, 'default'); assert.deepEqual(none.times, [0, 4, 8, 24, 28]);
  // The follower runs it to the end with no input.
  const f = L.follower(byBpm.times); f.start(0);
  assert.equal(f.at(0).i, 0); assert.equal(f.at(25000).i, 3); assert.equal(f.at(60000).i, 4, 'the last line, by itself');
});
