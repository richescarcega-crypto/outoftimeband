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
  assert.deepEqual(L.countIn({}, 500, 4), { bars: 1, clicks: 4, beatMs: 500, cueMs: 2000, ms: 2000 }, 'a cue bar and 1 bar of count-in at 120 BPM: 2 s each');
  assert.deepEqual(L.countIn({ countBars: 2 }, 625, 3), { bars: 2, clicks: 3, beatMs: 625, cueMs: 1875, ms: 3750 }, '2 bars of 3/4 at 96');
  assert.deepEqual(L.countIn({ countSec: 5 }, 0, 0), { bars: 0, clicks: 0, beatMs: 1000, cueMs: 0, ms: 5000, secs: 5 }, 'no BPM: a countdown in seconds');
});

test('Stage mode cards carry a song\'s lyrics only when there are parts', () => {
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
  assert.deepEqual(c.beatAt(1000), { n: 0, inBar: 0, phase: 0 });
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
  assert.deepEqual(w('4/4', null, 2).count, ['1', '2', '3', '4', '1', '2', '3', '4'], 'two bars');
  assert.equal(C.meter('6/8').note, '♩.', 'BPM is the dotted quarter in 6/8');
  assert.equal(C.create({ bpm: 120, meter: C.meter('6/8', 'each') }).beatMs, 500 / 3, 'every eighth: three clicks to the pulse');
  assert.equal(C.create({ bpm: 120, meter: C.meter('3/4') }).beatsPerBar, 3, 'beat 1 of each 3/4 bar is the accent');
});

test('get ready is whole bars at the song\'s tempo: automatic is the fewest bars of at least 2 s (1 bar at 60 BPM, 2 at 180); a device or song setting of 0-4 bars; seconds with no BPM', () => {
  const store = {};
  global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  try {
    const { OOT_STAGE_CLICK: C } = require('../../js/oot-stage-click.js');
    assert.equal(C.prefs().settleBars, null, 'automatic by default');
    assert.deepEqual(C.settleFor(1000, 4), { bars: 1, ms: 4000, auto: true }, '60 BPM 4/4: 1 bar, 4 s');
    const fast = C.settleFor(60000 / 180, 4);
    assert.equal(fast.bars, 2); assert.ok(Math.abs(fast.ms - 2666.67) < 0.01, '180 BPM: 2 bars, 2.67 s');
    assert.equal(C.settleFor(500, 3).bars, 2, '3/4 at 120: a bar is 1.5 s, so 2 bars');
    assert.deepEqual(C.settleFor(500, 4, 0), { bars: 0, ms: 0, auto: false }, 'a song can have none');
    assert.deepEqual(C.settleFor(0, 0), { bars: 0, ms: 2000, secs: 2 }, 'no BPM: 2 seconds');
    C.savePrefs(Object.assign(C.prefs(), { settleBars: 3 }));
    assert.equal(C.settleFor(1000, 4).bars, 3, 'this device: 3 bars');
    assert.equal(C.settleFor(1000, 4, 1).bars, 1, 'the song\'s own setting wins');
    C.savePrefs(Object.assign(C.prefs(), { settleBars: 9 }));
    assert.equal(C.prefs().settleBars, 4, 'at most 4 bars');
    // Every word lands on a click at both tempos: settle, the cue bar and the count-in are whole clicks from Start.
    for (const bpm of [60, 180]) {
      const beat = 60000 / bpm, st = C.settleFor(beat, 4, null).ms, cnt = L.countIn({}, beat, 4);
      assert.ok(Math.abs((st / beat) - Math.round(st / beat)) < 1e-9 && Math.abs(cnt.cueMs / beat - 4) < 1e-9 && Math.abs(cnt.ms / beat - 4) < 1e-9, bpm + ' BPM');
    }
  } finally { delete global.localStorage; }
});

test('a saved song keeps its count-in bars, how a compound meter counts, and its own get-ready bars', () => {
  const r = L.record('1', L.parse('a'), 'm', null, { countBars: 2, countBy: 'each', countSec: 4, settleBars: 6 });
  assert.equal(r.countBars, 2); assert.equal(r.countBy, 'each'); assert.equal(r.countSec, 4); assert.equal(r.settleBars, 4);
  const d = L.record('1', L.parse('a'), 'm', null, { countBars: 5, countBy: 'odd', settleBars: null });
  assert.equal(d.countBars, 1); assert.equal('countBy' in d, false); assert.equal('settleBars' in d, false, 'each device\'s own setting');
});
