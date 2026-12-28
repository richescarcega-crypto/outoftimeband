// LYR-FOLDER and LYR-PLAYALONG (Rich Dec 25): matching a lyrics file to a song in the band's list, reading the words
// out of plain text, ChordPro, Word, RTF and PDF text, the lyrics rule's limits, and when each line plays along with a
// recording (pure; js/oot-lyrics-files.js, js/oot-lyrics-play.js). Songs and lyrics are invented for this test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../../js/oot-lyrics.js');
const F = require('../../js/oot-lyrics-files.js');
const P = require('../../js/oot-lyrics-play.js');

const LIB = [
  { id: 1, title: 'Harbor Lights', artist: 'Mira Holt' }, { id: 2, title: 'Salt and Rain', artist: 'The Fictionals' },
  { id: 3, title: 'Northbound Train', artist: 'Mira Holt' }, { id: 4, title: 'Rock & Roll Lullaby', artist: 'Dee Vance' },
  { id: 5, title: 'The Lantern Waltz', artist: 'The Fictionals' }, { id: 6, title: 'Lantern Road', artist: 'Dee Vance' },
  { id: 7, title: 'Copper Sky', artist: 'Mira Holt' }, { id: 8, title: 'Copper Sky', artist: 'Dee Vance' }
];
const best = (name, meta) => F.match(F.candidates(name, meta || {}), LIB);

test('file names as titles: extension, track numbers, "lyrics", underscores and brackets go', () => {
  const cases = {
    '03 - Harbor_Lights (Lyrics).txt': 'Harbor Lights', 'Track 4 Salt and Rain.cho': 'Salt and Rain', '12) Northbound Train - lyrics.docx': 'Northbound Train',
    'lyrics - lantern road.TXT': 'lantern road', 'Harbor Lights lyrics.pdf': 'Harbor Lights', '1999.txt': '1999', 'Copper Sky [chords].chopro': 'Copper Sky',
    'folder/sub/07. Salt and Rain.rtf': 'Salt and Rain'
  };
  for (const [n, want] of Object.entries(cases)) assert.equal(F.cleanName(n), want, n);
});

test('the matcher: exact, forgiving (case, punctuation, "the", "&"/"and", small typos), artist - title, the artist breaks ties', () => {
  const sure = (n, id, meta) => { const m = best(n, meta); assert.equal(m.sure, true, n + ' is sure'); assert.equal(m.song.id, id, n); };
  sure('Harbor Lights.txt', 1);
  sure('HARBOR-LIGHTS!.txt', 1);
  sure('harbour lights.txt', 1);                 // one letter off
  sure('Nortbound Train.txt', 3);                // one letter missing
  sure('Salt & Rain.txt', 2);
  sure('Salt Rain.txt', 2);
  sure('Rock and Roll Lullaby.txt', 4);
  sure('rock n roll lullaby.txt', 4);
  sure('Lantern Waltz.txt', 5);                  // "The" left off
  sure('Mira Holt - Northbound Train.txt', 3);   // Artist - Title
  sure('Northbound Train - Mira Holt.txt', 3);   // Title - Artist
  sure('anything.cho', 2, { title: 'Salt and Rain' });   // ChordPro {title:} wins over the file name
  // Two songs called Copper Sky: the artist tells them apart; without one it's a question.
  sure('Copper Sky.cho', 8, { title: 'Copper Sky', artist: 'Dee Vance' });
  assert.equal(best('Copper Sky.txt').sure, false, 'two Copper Skys, no artist: pick by hand');
  // Unsure: a guess only; nothing close: no guess.
  const two = best('Harbour Lites.txt');
  assert.equal(two.sure, false); assert.equal(two.guess.id, 1, 'two typos: Harbor Lights is the guess, not a match');
  assert.equal(best('Lantern.txt').sure, false, 'Lantern: Road or Waltz? asked');
  const none = best('Completely Different Song.txt');
  assert.equal(none.song, null); assert.equal(none.guess, null);
  assert.ok(F.similarity('Harbor Lights', 'harbor lights') === 1 && F.similarity('', 'x') === 0);
});

test('two files for one song: the closer match keeps it, the other is asked', () => {
  const rows = F.assign([{ name: 'Harbor Lights.txt', songId: '1', score: 1 }, { name: 'harbour lights.txt', songId: '1', score: 0.92 }, { name: 'Salt.txt', songId: '2', score: 0.9 }]);
  assert.deepEqual(rows.map((r) => r.songId), ['1', '', '2']);
  assert.equal(rows[1].clash, 'Harbor Lights.txt');
});

test('plain text: the paste-and-split, a lyrics site\'s title line dropped; ChordPro read by the ChordPro reader', () => {
  const [a] = F.fromText('Harbor Lights.txt', 'Harbor Lights Lyrics\n[Verse 1]\nThe harbor hums a quiet tune\n\n[Chorus]\nCopper lights on the water\n');
  assert.equal(a.title, 'Harbor Lights');
  assert.deepEqual(a.parts.map((p) => p.label), ['Verse 1', 'Chorus']);
  assert.equal(a.parts[0].lines[0], 'The harbor hums a quiet tune');
  const [b] = F.fromText('Salt and Rain.txt', 'Salt and Rain - The Fictionals\n\nSalt on the window\n');
  assert.equal(b.parts.length, 1, 'a "Title - Artist" first line matching the file is not a lyric');
  assert.equal(F.fromText('x.txt', 'Rain on the road\nCarry me home')[0].parts[0].lines.length, 2, 'a first line that isn\'t a title stays');
  const cp = F.fromText('lantern.txt', '{title: Lantern Road}\n{artist: Dee Vance}\n{soc}\n[G]Light the [D]lantern\n{eoc}\n{ns}\n{title: Copper Sky}\nCopper sky above');
  assert.deepEqual(cp.map((x) => [x.title, x.chordPro, x.parts[0].lines[0]]), [['Lantern Road', true, 'Light the lantern'], ['Copper Sky', true, 'Copper sky above']]);
});

test('Word (.docx) text: a line per paragraph, blank paragraphs split parts, bold or heading lines are part names, the first is the title', () => {
  const p = (t, o = {}) => `<w:p>${o.style ? `<w:pPr><w:pStyle w:val="${o.style}"/></w:pPr>` : ''}<w:r>${o.bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const xml = '<w:document><w:body>' + p('Harbor Lights', { style: 'Title' }) + p('Verse 1', { bold: true }) + p('The harbor hums &amp; hums') + p('Under a borrowed moon') + '<w:p/>' +
    p('Chorus', { style: 'Heading2' }) + '<w:p><w:r><w:t>Copper lights</w:t><w:br/><w:t>Hold on</w:t></w:r></w:p>' + p('Last verse line') + '</w:body></w:document>';
  const d = F.docxText(xml);
  assert.equal(d.title, 'Harbor Lights');
  assert.equal(d.text, '[Verse 1]\nThe harbor hums & hums\nUnder a borrowed moon\n\n[Chorus]\nCopper lights\nHold on\n\nLast verse line');
  assert.deepEqual(L.parse(d.text).map((x) => x.label), ['Verse 1', 'Chorus', 'Verse 2']);
});

test('RTF: paragraphs and line breaks kept, fonts and colours dropped, escapes decoded', () => {
  const rtf = '{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}{\\colortbl;\\red0\\green0\\blue0;}\\f0\\fs24 Salt on the window\\par Carry me \\b home\\b0\\par\\par Caf\\\'e9 \\u8217?s door\\line next\\par}';
  assert.equal(F.rtfText(rtf), 'Salt on the window\nCarry me home\n\nCafé ’s door\nnext');
});

test('PDF text: lines rebuilt from positions, a big gap is a new part, two columns read in turn, page numbers dropped', () => {
  const line = (s, x, y) => ({ str: s, x, y, w: s.length * 6, h: 12 });
  const one = F.pdfText([{ width: 612, items: [
    line('Copper lights', 72, 700), line('on the water', 72 + 13 * 6 + 3, 700), line('Hold on, hold on', 72, 686),
    line('The gulls go home', 72, 650), line('before the rain', 72, 636), line('1', 300, 40)
  ] }]);
  assert.equal(one.text, 'Copper lights on the water\nHold on, hold on\n\nThe gulls go home\nbefore the rain');
  assert.ok(one.chars > 40);
  const cols = [];
  ['Left one', 'Left two', 'Left three', 'Left four', 'Left five'].forEach((s, i) => cols.push(line(s, 60, 700 - i * 14)));
  ['Right one', 'Right two', 'Right three', 'Right four', 'Right five'].forEach((s, i) => cols.push(line(s, 340, 700 - i * 14)));
  assert.equal(F.pdfText([{ width: 612, items: cols }]).text, 'Left one\nLeft two\nLeft three\nLeft four\nLeft five\n\nRight one\nRight two\nRight three\nRight four\nRight five');
  assert.equal(F.pdfText([{ width: 612, items: [] }]).chars, 0, 'a picture-only page has no text');
});

test('limits: too long, too many parts or a line with no breaks is flagged, never cut', () => {
  assert.equal(F.limits([{ label: 'Verse 1', lines: ['a'] }]), null);
  assert.equal(F.limits(Array.from({ length: 81 }, (x, i) => ({ label: 'V' + i, lines: ['x'] }))).why, 'parts');
  assert.equal(F.limits([{ label: 'Verse', lines: Array.from({ length: 450 }, () => 'A line of words that goes on for a while here') }]).why, 'text');
  assert.equal(F.limits([{ label: 'Verse', lines: ['x'.repeat(301)] }]).why, 'line');
  assert.equal(F.limits([]).why, 'empty');
});

test('kinds and text decoding: UTF-8, Notepad\'s UTF-16 and older Windows text', () => {
  assert.deepEqual(['a.txt', 'a.TEXT', 'a.cho', 'a.crd', 'a.docx', 'a.pdf', 'a.rtf', 'a.doc', 'a.jpg'].map(F.kindOf), ['text', 'text', 'chordpro', 'chordpro', 'docx', 'pdf', 'rtf', 'doc', null]);
  assert.equal(F.decode(new TextEncoder().encode('\uFEFFCafé')), 'Café');
  assert.equal(F.decode(Uint8Array.from([0xFF, 0xFE, 0x43, 0, 0xE9, 0])), 'Cé');
  assert.equal(F.decode(Uint8Array.from([0x43, 0x61, 0x66, 0xE9, 0x92])), 'Café’', 'Windows-1252');
});

test('play along: synced to the recording when the timing was tapped to it; otherwise an even pace, said so', () => {
  const parts = [{ label: 'Verse 1', lines: ['a', 'b'] }, { label: 'Solo', lines: [], inst: true }, { label: 'Chorus', lines: ['c'] }];
  const timed = { parts, timing: { t: [4, 6, 10, 14], n: 4, start: 10, src: 'yt', yt: 'vid1' } };
  const s = P.times(timed, 'vid1', 200);
  assert.deepEqual(s, { t: [14, 16, 20, 24], synced: true });
  assert.deepEqual([0, 13.9, 14, 15, 19.99, 20, 30].map((t) => P.lineAt(s.t, t)), [-1, -1, 0, 0, 1, 2, 3], 'follows the recording\'s time, back and forth');
  const other = P.times(timed, 'vid2', 200);
  assert.equal(other.synced, false); assert.equal(other.why, 'other');
  assert.deepEqual(P.times({ parts, timing: { t: [0, 1, 2, 3], start: 0, src: 'live' } }, 'vid1', 100), { t: [0, 25, 50, 75], synced: false, why: 'live' });
  assert.deepEqual(P.times({ parts }, 'vid1', 80).t, [0, 20, 40, 60]);
  assert.equal(P.times({ parts }, 'vid1', 0), null, 'no length known yet: nothing guessed');
});


// Request 505 (Dec 28): "not everybody is using ChordPro … PDF, CSV, Word etc., and we need to allow all of those".
test('LYR-KINDS spreadsheets: a row per song, one song line by line, Excel; a song list with no lyrics says so; the picker takes every kind', () => {
  const songs = F.fromRows('our songs.csv', F.csvRows('\uFEFFTitle,Artist,Lyrics\nHarbor Lights,Mira Holt,"[Verse 1]\nThe boats come in, the ""late"" ones too\n\n[Chorus]\nHarbor lights, harbor lights"\nNo Words Yet,Dee Vance,\nLantern Road,The Fictionals,"[G]Lantern [D]road, [A]home"\n')).items;
  assert.deepEqual(songs.map((s) => [s.title, s.artist, s.parts.length]), [['Harbor Lights', 'Mira Holt', 2], ['Lantern Road', 'The Fictionals', 1]], 'a song with no words is left out');
  assert.deepEqual(songs[0].parts[0].lines, ['The boats come in, the "late" ones too'], 'commas and quotes inside a cell are kept');
  assert.deepEqual(songs[1].parts[0].lines, ['Lantern road, home'], 'chords in a cell come out of the words');
  const one = F.fromRows('Salt and Rain.csv', F.csvRows('Salt and Rain\n[Verse 1]\nSalt on the window\nRain on the road\n\n[Chorus]\n"Salt, salt and rain"\n')).items;
  assert.equal(one.length, 1); assert.equal(one[0].title, 'Salt and Rain');
  assert.deepEqual(one[0].parts.map((p) => [p.label, p.lines]), [['Verse 1', ['Salt on the window', 'Rain on the road']], ['Chorus', ['Salt, salt and rain']]]);
  assert.match(F.fromRows('list.csv', F.csvRows('Song;Artist;Key\nHarbor Lights;Mira Holt;G\n')).bad, /list of songs with no lyrics/);
  assert.deepEqual(F.fromRows('empty.csv', F.csvRows('')), { items: [] });
  const sheet = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"/><row r="3"><c r="A3" t="inlineStr"><is><t>Copper Sky</t></is></c><c r="C3" t="s"><v>2</v></c></row></sheetData></worksheet>';
  const shared = '<sst><si><t>Title</t></si><si><t>Lyrics</t></si><si><r><t>Copper &amp; gold</t></r><r><t xml:space="preserve">\nSky of mine</t></r></si></sst>';
  assert.deepEqual(F.xlsxRows(sheet, shared), [['Title', '', 'Lyrics'], [], ['Copper Sky', '', 'Copper & gold\nSky of mine']]);
  const x = F.fromRows('book.xlsx', F.xlsxRows(sheet, shared)).items;
  assert.deepEqual([x[0].title, x[0].parts[0].lines], ['Copper Sky', ['Copper & gold', 'Sky of mine']]);
  for (const [n, k] of [['a.csv', 'csv'], ['a.TSV', 'csv'], ['a.xlsx', 'xlsx'], ['a.xls', 'sheet'], ['a.numbers', 'sheet'], ['a.pages', 'word'], ['a.odt', 'word'], ['a.jpg', null]]) assert.equal(F.kindOf(n), k, n);
  for (const e of ['.pdf', '.docx', '.txt', '.rtf', '.csv', '.xlsx', '.cho']) assert.ok(F.ACCEPT.split(',').includes(e), e);
});
