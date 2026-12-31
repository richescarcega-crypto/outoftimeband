// IMPORT-WORDS: importing lyrics never loses a sung word, whatever { }, [ ] or # stands around it; [RD] alone on a line
// is a note and not a part; {key change} is not the song's key; and what isn't brought in is quoted on the import page.
// Invented words only. The songs below are generated, the same ones each run (a fixed seed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
    () => '{c: HH} ' + words() + ' {STOP}', () => '{key: G} ' + words() + ' {x}', () => '{STOP now} ' + words() + ' {CR}', () => '{' + words() + '}',
    () => '{key ' + words() + '}', () => '{time to ' + words() + '}', () => '{tempo ' + words() + '}', () => '{album ' + words() + '}', () => '{chorus ' + words() + '}', () => '{eoc ' + words() + '}',
    () => '{c: ' + words() + '}', () => '{cb: ' + words(40) + '}', () => '{c: ' + words() + ' {' + words(1) + '} ' + words(1) + '}', () => '{' + words(), () => words() + '}', () => '{} ' + words(),
    () => '[' + words() + ']', () => '[' + words() + '] ' + words(), () => words(2) + ' [' + words() + '] ' + words(1), () => '[' + words(1) + '] [' + words() + ']', () => '[' + words(14) + ']', () => '[' + words(1) + ': ' + words() + ']',
    () => '[RD]', () => '[HH] ', () => '[RD] [HH]', () => '[RD]' + words() + ' {pause: 10}', () => '[G] [D]', () => '',  () => '',
    () => '#' + (1 + Math.floor(r() * 9)) + ' in my ' + words(), () => words(1) + ' #' + words(), () => '(' + words() + ')', () => '<' + words() + '> ' + words(1), () => '<b>' + words() + '</b>', () => words(1) + ' {soh}' + words() + '{eoh}',
    () => '{soc}', () => '{eoc}', () => '{sov: ' + words(12) + '}', () => '{soc}{c: ' + words() + '}', () => 'Verse 2: ' + words(), () => '{sot}\ne|--3--|--\n' + words(4), () => '{c: Chorus}', () => '[Chorus]', () => '{chorus}'
  ];
  const lost = [() => '# ' + words(), () => '#[G]' + words(), () => '# [G]' + words() + ' [D]' + words(1), () => '{' + words(1) + ': ' + words() + '}', () => '[G]' + words(1) + ' [D ' + words(1) + ']', () => '#' + words(), () => '{tempo: ' + words() + '}', () => words(1) + ' [*' + words() + '] on', () => '{key: ' + words() + '}', () => '[Verse 1: ' + words() + ']', () => '{sot}\n' + words(3) + '\n{eot}'];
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
  for (const [k, v] of [['Am', 'Am'], ['Bb major', 'Bb'], ['F#m', 'F#m'], ['H', 'H'], ['G (capo 2)', 'G'], ['Do', 'Do'], ['C to D', 'C'], ['D Dorian', 'D Dorian'], ['E flat', 'Eb'], ['B flat minor', 'Bbm'], ['Es', 'Eb'], ['Fis', 'F#'],
    ['As', 'Ab'], ['F♯m', 'F#m'], ['A min', 'Am'], ['A-', 'Am'], ['Key of G', 'G'], ['G/Em', 'G/Em'], ['G or A', undefined], ['G,A', undefined], ['a mess', undefined], ['Original: G', undefined]]) assert.equal(C.parse('{key: ' + k + '}\nOne').meta.key, v);
  assert.equal(C.parse('{key: change}\nOne').meta.key, undefined);
  assert.match(said(C.parse('{key: G or A}\nOne')), /\{key: G or A\}/); assert.match(said(C.parse('{key: C to D}\nOne')), /\{key: C to D\}/); assert.equal(said(C.parse('{key: D Dorian}\nOne')), '');
});

test('IW6 what isn\'t brought in is said in plain words, quoted; an ordinary song says nothing', () => {
  const r = C.parse('{t: X}\n# take it slow\n{key: D}\nOne\n{key: E}\n{columns: 2}\n{sot}\ne|--3--|\nlet it ring\n{eot}\n[Verse 1: Mira Holt]\nTwo');
  assert.deepEqual(F.leftText(r.left, r.stats.skipped), ['Lines starting with #: “# take it slow”. If one of them is sung, take off its # and import again.',
    'Words inside a tab or grid section: “let it ring”. If they are sung, move them out of the tab and import again.', 'Text in { } that isn\'t lyrics: {key: E}.', 'Extra words in a part name: “Mira Holt”.', '1 tab or grid section.', '1 page setting.']);
  assert.equal(said(C.parse('{t: X}\n{artist: Mira Holt}\n{key: D}\n{soc}\n[D]One [G]two\n{eoc}\n{c: Softly}\n{c: Guitar solo}')), '');
  const big = C.parse(Array.from({ length: 90 }, (_, i) => 'Line ' + i + '\n').join('\n')); assert.equal(F.limits(big.parts).why, 'parts', 'too many parts are named, not cut');
});

// ── The second look (Dec 31): a chord is never sung, however it is spelled ───────────────────────────────────────────
const CHORDS = ('am em dm7 g D/F♯ F♯ B♭ B♭/D F/A♭ A♭/C Dma7 Gmi7 Cma7 CMA7 C△7 CΔ7 CMaj7 Gmi Gmaj Gm(maj7) CM7 FM7 GM7 BM7 DM9 NC N.C N.C. n.c. Tacet 6m 2m7 b7 5sus4 1 4/5 1/3 #4 Gis Fis Cis Hm H7 H Fism Esm Asus2/4 A7alt Cdom7 ' +
  '(G) (Am) G! G? G~ G, G. G... G↓ G/ /G G/B/D G-D G->D G>D G|D G_D Dm7(b5) C(add9) C(b5,#9) Em7b5 C5 G13sus4 F#m7-5 F#o F#ø7 Bb+ D2 D4/F# A/c# Am(x2) Am* G** ^G C:maj7 C6add9 Dbmaj9#11 Eadd4 E7+9 C7/9 Bbm6/Db Fdim7 Faug G° G7M B& IV vi VII x2 % -').split(' ');
const UNSURE = 'As Es Des Dis Do La Sol Rem I a as Gaj GII Add Dim [Chorus] [Solo] 8|bars D|hold'.split(' ').map((x) => x.replace('|', ' ').replace(/^\[|\]$/g, ''));
const WORDS = ['softly', 'yeah', 'oh yeah', 'Hey', 'shh', 'mmm', 'la la la', 'to', 'les', 'Go', 'A baby', 'припев тут', '港の光', 'hold on now', 'ooh-ooh', 'don\'t'];
const inSong = (c, o = {}) => C.parse('{t: X}\n' + (o.alone ? '' : '[G]Copper [D]turns\n') + '[' + c + ']Harbor lights\nBurning [' + c + ']low');

test('IW7 no chord spelling is ever sung, with other chords around it or alone in the song; what could be a chord or a word is not sung and is quoted; plain words stay', () => {
  for (const alone of [false, true]) {
    for (const c of CHORDS) assert.deepEqual(inSong(c, { alone }).parts.flatMap((p) => p.lines).slice(-2), ['Harbor lights', 'Burning low'], '[' + c + ']');
    for (const c of UNSURE) { const r = inSong(c, { alone }); assert.deepEqual(r.parts.flatMap((p) => p.lines).slice(-2), ['Harbor lights', 'Burning low'], '[' + c + ']'); assert.ok(said(r).includes('[' + c + ']'), c + ' isn\'t quoted: ' + said(r)); }
    for (const c of WORDS) { const r = inSong(c, { alone }); assert.deepEqual(r.parts.flatMap((p) => p.lines).slice(-2), ['[' + c + ']Harbor lights', 'Burning [' + c + ']low']); assert.equal(said(r), ''); }
  }
  // Sure chords say nothing on the page; the song's own brackets settle the rest.
  for (const c of CHORDS) if (c !== 'am') assert.equal(said(inSong(c)), '', c);   // [am] beside capital chords could be the word: quoted (IW15)
  for (const t of ['[Do]Luce del [Sol]porto\n[Do]Brilla', '[Lam]Uno [Fa]dos [Do7]tres [Sol/Si]va [Reb]a [lam]b [LAm]c [DO]d', '[am]One [em]two [a]three [as]four', '[Fis]One [Es]two [As]three', '[IV]One [V]two [I]three']) {
    const r = C.parse('{t: X}\n' + t); assert.equal(said(r), '', t); assert.doesNotMatch(r.parts.flatMap((p) => p.lines).join(' '), /\[/);
  }
});

test('IW7b in a Do Re Mi song [Solo] is still the solo', () => {
  assert.deepEqual(C.parse('{t: X}\n[Do]Luce del [Sol]porto\n[Solo]\n\n[Chorus]\n[Rem]Brilla').parts.map((p) => p.label), ['Verse 1', 'Solo', 'Chorus']);
});

test('IW8 a large set of songs with every chord spelling, sure and unsure words between them: the only [ ] that reach the stage are plain words', () => {
  const all = CHORDS.concat(UNSURE), ok = new Set(WORDS.map((w) => '[' + w + ']')); let n = 0;
  for (let s = 1; s <= 6000; s++) {
    const r = rng(s * 7), pick = (a) => a[Math.floor(r() * a.length)], few = [pick(all), pick(all), pick(CHORDS), pick(WORDS)], rows = ['{t: X}'], sung = [];
    for (let i = 0; i < 12; i++) {
      const w = ['harbor', 'burning', 'over', 'copper'].map((x) => { const b = r() < 0.5 ? '[' + pick(few) + ']' : ''; return [b, x]; });
      rows.push(r() < 0.1 ? '' : w.map((x) => x.join('')).join(' ')); if (rows[rows.length - 1]) sung.push(w.map((x) => (ok.has(x[0]) ? x[0] : '') + x[1]).join(' '));
    }
    const got = C.parse(rows.join('\n')).parts.flatMap((p) => p.lines); n += sung.length;
    assert.deepEqual(got, sung, 'song ' + s + '\n' + rows.join('\n'));
  }
  assert.ok(n > 50000);
});

test('IW9 a line commented out with # is quoted and not sung, chords or not; "#1 verse" is a heading; "#1 in my heart" is sung', () => {
  const r = C.parse('{t: X}\n[G]One\n# [G]Old wording [D]here\n#[G]And this\n#1 verse\n#1 in my heart\nTwo');
  assert.deepEqual(r.parts[0].lines, ['One', '#1 in my heart', 'Two']);
  assert.match(said(r), /“# \[G\]Old wording \[D\]here”, “#\[G\]And this”, “#1 verse”/);
});

test('IW10 FM7 or NC alone keeps its instrumental step; the file\'s bookkeeping is never on stage; {Pre-Chorus} and {Tag} name parts; a bare {words} is a note', () => {
  for (const c of ['FM7', 'CM7', 'GM7', 'BM7', 'NC', 'Dma7']) { assert.equal(L.isMark(c), false); const p = C.parse('{t: X}\n[Verse 1]\nOne\n\n[' + c + ']\n\n[Chorus]\nTwo').parts; assert.deepEqual([p.length, p[1].inst, p[1].chords], [3, true, ['[' + c + ']']]); }
  for (const k of 'keywords url book genre rating midi pitch publisher original_key footer number id topic flow restrictions musicpath lang source columns define copyright'.split(' ')) {
    const r = C.parse('{t: X}\n{' + k + ': lights 3}\nOne'); assert.deepEqual(r.parts, [{ label: 'Verse 1', lines: ['One'] }], k); assert.equal(said(r), '', k + ': no box of its own');
  }
  const r = C.parse('{t: X}\n{shoesize: big ones}\n{keywords: a}\n{clap here}\nOne\n{Pre-Chorus}\nTwo\n{Tag}\nThree');
  assert.deepEqual(r.parts.map((p) => [p.label, p.lines, (p.notes || []).map((n) => n.text)]), [['Verse 1', ['One'], ['clap here']], ['Pre-Chorus', ['Two'], []], ['Tag', ['Three'], []]]);
  assert.equal(said(r), 'Text in { } that isn\'t lyrics: {shoesize: big ones}. 1 page setting.');
});

test('IW11 tabs: strings after an unclosed one are not sung, words are; words in a closed one, a repeat\'s extra words, a subtitle beside an artist and a wrong tempo or time are quoted', () => {
  let r = C.parse('{t: X}\n{sot}\nIntro riff\ne|--3--|\nB|--1--|\n\nHarbor lights | low\nBurning -- slow\n\ne|--3--|\nE -3-5-7-\nSing on');
  assert.deepEqual(r.parts.map((p) => p.lines), [['Harbor lights | low', 'Burning -- slow'], ['Sing on']]); assert.match(said(r), /“Intro riff”/);
  r = C.parse('{t: X}\n{artist: Mira}\n{subtitle: Sing low}\n{tempo: 500}\n{time: 5/3}\n{sot}\nOh baby -- come home\nHarbor lights | burning\n{eot}\n[Chorus]\nOne\n[Repeat chorus: all sing]');
  for (const t of ['“Oh baby -- come home”', '“Harbor lights | burning”', '“all sing”', '{subtitle: Sing low}', '{tempo: 500}', '{time: 5/3}']) assert.ok(said(r).includes(t), t);
  assert.deepEqual(r.meta, { title: 'X', artist: 'Mira' });
});

test('IW12 no 200 KB file takes a second, hostile ones included', () => {
  const N = 200000, rep = (s) => s.repeat(Math.ceil(N / s.length)).slice(0, N), code = `
    const F = require('../js/oot-lyrics-files.js'), L = require('../js/oot-lyrics.js'), t = require('fs').readFileSync(0, 'utf8'), a = Date.now();
    ['x.cho', 'x.txt'].forEach((n) => F.fromText(n, t).forEach((i) => F.leftText(i.left, i.tabs))); console.log((Date.now() - a) / 2);`;
  const X = { tag: rep('<b a='), open: rep('<b '), lt: rep('<'), brace: rep('{'), pair: rep('{}'), dirs: rep('{c: a}'), dirSpace: '{c ' + rep(' }') + '}', space2: '{c:' + rep(' ') + 'x}', br: rep('['), star: rep('[*'), chords: rep('[G]'), sharp: '[' + rep('C#') + ']',
    plus: rep('[G+5+5+5+5+5+5+5+5x]'), alt: rep('[' + 'G5'.repeat(1) + '5'.repeat(20) + '!]'), sot: rep('{sot}\n'), sotw: rep('{sot}\nhey you\n'), soc: rep('{soc}\nhi\n{eoc}\n{chorus}\n'), lines: rep('[G]One two\n'), blocks: rep('One\n\n'), many: Array.from({ length: 22000 }, (_, i) => i + ' a\n\n').join('').slice(0, N),
    spaces: rep(' ') + 'x', verse: 'Verse' + rep(' ') + 'x', paren: '(' + rep(' ') + 'chorus', half: rep('Verse' + ' '.repeat(1900) + 'x\n'), hash: rep('# a\n'), marks: rep('[RD]\n'), labels: rep('[Verse 1: ab]\n'), mix: rep('[Verse 1]\na\n\n[Solo b]\n\n'), key: '{key: G' + rep(' m') + '}', dots: '{sot}\n' + rep('.') + 'a.\n{eot}', deep: '{'.repeat(N / 2) + '}'.repeat(N / 2), real: rep('[G]Harbor lights are [Dma7]burning low [softly]\n') };
  for (const k of Object.keys(X)) {
    // The best of three: the machine may be busy with something else.
    let best = Infinity; for (let i = 0; i < 3 && best >= 1000; i++) { const p = spawnSync('node', ['-e', code], { input: X[k], encoding: 'utf8', timeout: 20000, cwd: new URL('..', import.meta.url).pathname }); best = Math.min(best, p.status === 0 ? Number(p.stdout) : Infinity); }
    assert.ok(best < 1000, k + ' took ' + best + ' ms');
  }
});

test('IW13 the finish page stays one short sentence however many songs', () => {
  assert.equal(F.leftSongs(['Harbor Lights']), 'Some text in Harbor Lights wasn\'t brought in. Open Edit lyrics to check the words.');
  assert.equal(F.leftSongs(['A', 'B', 'C', 'D', 'E']), 'Some text in 5 songs wasn\'t brought in: A, B, C and 2 more. Open Edit lyrics to check the words.');
  assert.ok(F.leftText([{ why: 'comment', text: '# ' + 'long '.repeat(500) }])[0].length < 300);
});

test('IW14 a line of only [ ] with a chord in it is never sung and never a step: its words are a performer note; a part name in it is quoted as one', () => {
  const at = (t) => { const r = C.parse('{t: X}\n' + t); return { r, parts: r.parts.map((p) => [p.label, !!p.inst, p.lines.join('/'), (p.notes || []).map((n) => n.at + ':' + n.text).join(',')]), steps: L.lines(r.parts).length }; };
  assert.deepEqual(at('[Intro riff] [G] [D] [Em]\n\n[G]Harbor').parts.map((p) => p.slice(0, 3)), [['Intro', true, ''], ['Verse 1', false, 'Harbor']]);
  for (const [t, note] of [['[riff] [G] [D]', 'riff'], ['[G] [hold]', 'hold'], ['[drums] [G] [D]', 'drums'], ['[G] [D] [Hey]', 'Hey'], ['[let ring] [am]', 'let ring']]) {
    const x = at('[G]One\n' + t + '\n[C]Two'); assert.deepEqual([x.parts, x.steps], [[['Verse 1', false, 'One/Two', '1:' + note]], 2], t);
  }
  assert.deepEqual(at('[Hey] [hey] [G]three').parts[0][2], '[Hey] [hey] three');
  const q = at('[Verse 1] Harbor [G]lights\n[Intro] [G] [D]').r;
  assert.equal(said(q), 'Part names inside a line: [Verse 1], [Intro]. Put each on its own line to name the part.');
});

test('IW15 spelled-out chords are not sung; a real word that could be a chord is kept or quoted, never dropped unsaid', () => {
  const one = (w) => { const r = C.parse('{t: X}\n[G]Let it [' + w + '] now [D]and [C]run'); return r.parts[0].lines[0].includes('[' + w + ']') ? 'sung' : r.left.length ? 'quoted' : 'silent'; };
  for (const w of ['Bflat', 'Fsharp', 'Csharp', 'Eflatm7', 'B-flat', 'A.m.', 'A.m', 'Dos', 'Bflat7/D']) assert.notEqual(one(w), 'sung', w);
  for (const w of ['go', 'ho', 'halt', 'Halt', 'ebb', 'Go']) assert.equal(one(w), 'sung', w);
  for (const w of ['am', 'as', 'hm', 'bis', 'Ebb', 'ab']) assert.equal(one(w), 'quoted', w);
  assert.deepEqual([one('Am'), one('G/B'), one('em')], ['silent', 'silent', 'silent']);
  assert.equal(said(C.parse('{t: X}\n[am]Carry [dm]me [g]over')), '', 'a song in small letters is chords, with nothing to say');
});
