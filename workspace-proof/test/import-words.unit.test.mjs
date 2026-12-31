// IMPORT-WORDS: importing lyrics never loses a sung word, whatever { }, [ ] or # stands around it; [RD] alone on a line
// is a note and not a part; {key change} is not the song's key; and what isn't brought in is quoted on the import page.
// Invented words only. The songs below are generated, the same ones each run (a fixed seed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../../js/oot-lyrics.js');
const C = require('../../js/oot-chordpro.js');
const F = require('../../js/oot-lyrics-files.js');

const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const kept = (r) => { const d = F.limits(r.parts) ? r : L.record('s', r.parts, 'kit'); return d.parts   // over a limit nothing is saved: the page says so
    .map((p) => [p.label].concat(p.lines, (p.notes || []).map((n) => n.text)).join(' ')).join(' ').toLowerCase(); };
const said = (r) => F.leftText(r.left).join(' ');

/** Songs whose every sung word is its own word (word1, word2 …), with marks and directives put anywhere around them. */
function song(seed) {
  const r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)]; let n = 0;
  const w = () => pick(['harbor', 'Lights', 'moon', 'Baby', 'Add', 'Dim', 'key', 'time', 'chorus', 'ferry', 'Gone', 'la']) + 'q' + 'abcdefghij'[Math.floor(n / 100)] + 'abcdefghij'[Math.floor(n / 10) % 10] + 'abcdefghij'[n++ % 10];
  const ws = (k) => Array.from({ length: k || 1 + Math.floor(r() * 5) }, w), words = (k) => ws(k).join(' ');
  const strict = [], quoted = [], out = [];
  const use = (t, list) => { (t.match(/\w*q[a-j]{3}/g) || []).forEach((x) => list.push(x.toLowerCase())); return t; };
  const kinds = [
    () => words(), () => words(), () => ws().map((x) => (r() < 0.4 ? '[' + pick(['G', 'Am7', 'D/F#', 'N.C.', 'Bb']) + ']' : '') + x).join(' '),
    () => '{c: HH} ' + words() + ' {STOP}', () => '{key: G} ' + words() + ' {x}', () => '{STOP now} ' + words() + ' {CR}', () => '{' + words() + '}', () => '{' + words(1) + ': ' + words() + '}',
    () => '{key ' + words() + '}', () => '{time to ' + words() + '}', () => '{tempo ' + words() + '}', () => '{album ' + words() + '}', () => '{chorus ' + words() + '}', () => '{eoc ' + words() + '}',
    () => '{c: ' + words() + '}', () => '{cb: ' + words(40) + '}', () => '{c: ' + words() + ' {' + words(1) + '} ' + words(1) + '}', () => '{' + words(), () => words() + '}', () => '{} ' + words(),
    () => '[' + words() + ']', () => '[' + words() + '] ' + words(), () => words(2) + ' [' + words() + '] ' + words(1), () => '[' + words(1) + '] [' + words() + ']', () => '[' + words(14) + ']', () => '[' + words(1) + ': ' + words() + ']',
    () => '[RD]', () => '[HH] ', () => '[RD] [HH]', () => '[RD]' + words() + ' {pause: 10}', () => '[G] [D]', () => '',  () => '',
    () => '#' + (1 + Math.floor(r() * 9)) + ' in my ' + words(), () => '#[G]' + words(), () => words(1) + ' #' + words(), () => '(' + words() + ')', () => '<' + words() + '> ' + words(1), () => '<b>' + words() + '</b>', () => words(1) + ' {soh}' + words() + '{eoh}',
    () => '{soc}', () => '{eoc}', () => '{sov: ' + words(12) + '}', () => '{soc}{c: ' + words() + '}', () => 'Verse 2: ' + words(), () => '{sot}\ne|--3--|--\n' + words(4), () => '{c: Chorus}', () => '[Chorus]', () => '{chorus}'
  ];
  const lost = [() => '# ' + words(), () => '#' + words(), () => '{tempo: ' + words() + '}', () => words(1) + ' [*' + words() + '] on', () => '{key: ' + words() + '}', () => '[Verse 1: ' + words() + ']', () => '{sot}\n' + words(3) + '\n{eot}'];
  if (r() < 0.8) out.push('{title: T}');
  let tab = false;   // inside an open tab nothing is asked of other lines than the reader promises
  for (let i = 0, k = 4 + Math.floor(r() * 30); i < k; i++) {
    const q = r() < 0.12, t = pick(q ? lost : kinds)();
    use(t, q || tab ? quoted : strict); out.push(t);
  }
  return { text: out.join('\n'), strict, quoted };
}

test('IW1 over 5,000 generated songs, every sung word in the file is in the saved lyrics; a comment, a closed tab, a setting or a credit is quoted on the import page', () => {
  let n = 0;
  for (let s = 1; s <= 5000; s++) {
    const x = song(s), r = C.parse(x.text), have = kept(r), all = have + ' ' + r.left.map((l) => l.text).join(' ').toLowerCase();
    if (!r.parts.length) { [...x.strict, ...x.quoted].forEach((w) => assert.ok(all.includes(w), 'seed ' + s + ': ' + w + '\n' + x.text)); continue; }
    for (const w of x.strict) { n++; if (!have.includes(w)) assert.ok(r.left.some((l) => (l.why === 'note' || l.why === 'tab') && l.text.toLowerCase().includes(w)), 'seed ' + s + ': ' + w + ' is gone\n' + x.text); }
    for (const w of x.quoted) assert.ok(all.includes(w), 'seed ' + s + ': ' + w + ' is gone, unsaid\n' + x.text);
  }
  assert.ok(n > 100000, String(n));
});

test('IW2 the same for a plain text file: [ ], { } and # keep their words', () => {
  for (let s = 1; s <= 2000; s++) {
    const r = rng(s), rows = song(s).text.split('\n').filter((l) => !/^\{title/.test(l)), imp = { left: [] }, parts = L.parse(rows.join('\n'), imp);
    const all = kept({ parts }) + ' ' + imp.left.map((l) => l.text).join(' ').toLowerCase();
    (rows.join('\n').toLowerCase().match(/\w*q[a-j]{3}/g) || []).forEach((w) => assert.ok(all.includes(w), 'seed ' + s + ': ' + w + '\n' + rows.join('\n')));
  }
});

test('IW3 a line with a note at each end stays a sung line, with today\'s look for a { } in a line', () => {
  const p = C.parse('{t: X}\nOne\n{c: HH} Harbor lights {STOP}\nTwo').parts;
  assert.deepEqual(p, [{ label: 'Verse 1', lines: ['One', '{c: HH} Harbor lights {STOP}', 'Two'] }]);
});

test('IW4 [RD] or [HH] alone on a line is a note there: no part, no scroll step; the parts\' own short names and chords are as before', () => {
  const src = '[Verse 1]\nOne\n[RD]\nTwo\n\n[HH]\n\n[Chorus]\nThree';
  for (const p of [C.parse('{t: X}\n' + src).parts, F.fromText('x.txt', src)[0].parts]) {
    assert.deepEqual(p.map((x) => [x.label, x.lines, x.notes]), [['Verse 1', ['One', 'Two'], [{ at: 1, text: 'RD' }]], ['Chorus', ['Three'], [{ at: 0, text: 'HH' }]]]);
    assert.equal(L.lines(p).length, 3);
  }
  assert.deepEqual(C.parse('{t: X}\n[INTRO]\n\n[CH]\nOne').parts.map((x) => x.label), ['INTRO', 'CH']);
  assert.deepEqual(L.parse('[RD]\nOne').map((x) => x.label), ['RD'], 'typed in the editor: as before');
});

test('IW5 {key change} and {time to breathe} are notes, not the key or the time; real ones are read as before', () => {
  const r = C.parse('{key change}\nOne\n{time to breathe}\nTwo');
  assert.deepEqual([r.meta, r.parts[0].notes.map((n) => n.text)], [{}, ['key change', 'time to breathe']]);
  assert.deepEqual(C.parse('{key G}\n{time 3/4}\n{tempo 96}\nOne').meta, { key: 'G', tempo: 96, time: '3/4' });
  for (const [k, v] of [['Am', 'Am'], ['Bb major', 'Bbmajor'], ['F#m', 'F#m'], ['H', 'H'], ['G (capo 2)', 'G(capo2)'], ['Do', 'Do'], ['C to D', 'CtoD']]) assert.equal(C.parse('{key: ' + k + '}\nOne').meta.key, v);
  assert.equal(C.parse('{key: change}\nOne').meta.key, undefined);
});

test('IW6 what isn\'t brought in is said in plain words, quoted; an ordinary song says nothing', () => {
  const r = C.parse('{t: X}\n# take it slow\n{key: D}\nOne\n{key: E}\n{columns: 2}\n{sot}\ne|--3--|\nlet it ring\n{eot}\n[Verse 1: Mira Holt]\nTwo');
  assert.deepEqual(F.leftText(r.left, r.stats.skipped), ['Lines starting with #: “# take it slow”. If one of them is sung, take off its # and import again.',
    'Words inside a tab or grid section: “let it ring”. If they are sung, move them out of the tab and import again.', 'After a part\'s name: “Mira Holt”.', 'Settings the app doesn\'t use: {key: E}, {columns: 2}.', '1 tab or grid section.']);
  assert.equal(said(C.parse('{t: X}\n{artist: Mira Holt}\n{key: D}\n{soc}\n[D]One [G]two\n{eoc}\n{c: Softly}\n{c: Guitar solo}')), '');
  const big = C.parse(Array.from({ length: 90 }, (_, i) => 'Line ' + i + '\n').join('\n')); assert.equal(F.limits(big.parts).why, 'parts', 'too many parts are named, not cut');
});
