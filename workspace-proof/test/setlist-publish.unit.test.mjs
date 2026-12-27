// Unit tests for js/oot-setlist-publish.js (published vs working setlist; stage exports).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const S = require(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../js/oot-setlist-publish.js'));
const song = (id, t, k) => ({ id, libId: 'L' + id, t, k: k || '' });
const div = (id, t) => ({ id, t, divider: true });

test('SP-U1 musician-language summary: moved to the opener, key change, encore removed, added/removed', () => {
  const v1 = [song(1, 'Valerie', 'G'), song(2, 'Midnight Ferry', 'E'), song(3, 'Harbor Static', 'C'), song(4, 'Last Call', 'D'), div('e', 'Encore'), song(5, 'Goodnight', 'A')];
  const v2 = [song(4, 'Last Call', 'D'), song(1, 'Valerie', 'A'), song(2, 'Midnight Ferry', 'E'), song(3, 'Harbor Static', 'C'), song(5, 'Goodnight', 'A')];
  assert.deepEqual(S.summarize(v1, v2), ['Encore removed', 'Last Call moved to the opener', 'Valerie changed from G to A']);
  assert.deepEqual(S.summarize(v2, [...v2.slice(0, 4), song(6, 'New One', 'F')]), ['Removed Goodnight', 'Added New One (number 5)']);
  assert.deepEqual(S.summarize([], v2), ['First published version: 5 songs']);
  assert.deepEqual(S.summarize(v2, v2), ['No changes to songs, order or keys']);
  assert.equal(S.sameSongs(v2, JSON.parse(JSON.stringify(v2))), true);
});
test('SP-U2 sections: set breaks and the encore', () => {
  const secs = S.sections([song(1, 'A'), song(2, 'B'), div('x', 'Set 2'), song(3, 'C'), div('y', 'Encore'), song(4, 'D')]);
  assert.deepEqual(secs.map((s) => [s.title, s.songs.map((x) => x.t)]), [['Set 1', ['A', 'B']], ['Set 2', ['C']], ['Encore', ['D']]]);
  assert.deepEqual(S.sections([song(1, 'A')]).map((s) => s.title), [''], 'no sections without dividers');
});
test('SP-U3 stage pages: header and revision on every page, page breaks keep a section title with its first song, cues only on my copy', () => {
  const long = [];
  for (let i = 1; i <= 30; i++) long.push(song(i, 'Song ' + i, 'G'));
  long.splice(20, 0, div('s2', 'Set 2'));
  long.push(div('enc', 'Encore'), song(99, 'Goodnight', 'A'));
  const lookup = (s) => ({ bandNote: s.t === 'Song 1' ? 'End after the second chorus' : '', myCue: s.t === 'Song 1' ? 'Watch Avery' : '', bpm: 120, dur: '3:30' });
  const pages = S.stage(long, { band: 'ALPHA Crew', gig: 'Harbor Night', date: 'Fri, Dec 11', revLabel: 'Published rev 2', include: { keys: true, timings: true, bandNotes: true }, lookup });
  assert.ok(pages.length >= 2, 'a long set breaks onto another page');
  pages.forEach((p, i) => { assert.equal(p.header, 'ALPHA Crew · Harbor Night · Fri, Dec 11'); assert.equal(p.revLabel, 'Published rev 2'); assert.equal(p.page, i + 1); assert.equal(p.pages, pages.length); });
  pages.forEach((p) => assert.notEqual(p.rows[p.rows.length - 1].kind, 'section', 'no section title alone at the bottom of a page'));
  const all = pages.flatMap((p) => p.rows);
  assert.equal(all.filter((r) => r.kind === 'song').length, 31);
  assert.deepEqual(all.filter((r) => r.kind === 'section' && !r.continued).map((r) => r.text), ['SET 1', 'SET 2', 'ENCORE']);
  assert.ok(pages.slice(1).every((p) => p.rows[0].kind === 'section'), 'each later page starts with its set name');
  assert.equal(all.find((r) => r.kind === 'song').sub, 'G · 3:30');
  assert.ok(!all.some((r) => r.kind === 'cue'), 'personal cues are out by default');
  const mine = S.stage(long, { include: { myCues: true }, lookup }).flatMap((p) => p.rows);
  assert.equal(mine.filter((r) => r.kind === 'cue').length, 1);
});
test('SP-U3b STAGE-WRAP: a song whose title needs two lines takes two rows, and pages still hold 14 rows (phone)', () => {
  const songs = [];
  for (let i = 1; i <= 14; i++) songs.push(song(i, i === 12 ? "Don't Stop Believin'" : 'Song ' + i, 'E'));
  const span = (r) => (r.text.length > 12 ? 2 : 1);   // the app measures the drawn title; a stand-in here
  const one = S.stage(songs, { format: 'phone', include: { keys: true }, lookup: () => ({}) });
  assert.equal(one.length, 1, 'without a long title, 14 songs fit one phone page');
  const pages = S.stage(songs, { format: 'phone', include: { keys: true }, lookup: () => ({}), span });
  const rows = pages.flatMap((p) => p.rows);
  assert.equal(rows.find((r) => r.num === 12).span, 2, 'the long title spans two rows');
  assert.equal(rows.filter((r) => r.span).length, 1, 'only the long title');
  assert.equal(pages.length, 2, 'the extra row moves the last song to page 2');
  pages.forEach((p) => assert.ok(p.rows.reduce((t, r) => t + (r.span || 1), 0) <= 14, 'no page holds more than 14 rows'));
  assert.equal(rows.filter((r) => r.kind === 'song').length, 14, 'no song lost');
});
test('SP-U4 text and spreadsheet carry band, gig, date and version; formulas are neutralised', () => {
  const songs = [song(1, '=SUM(A1)', 'G'), div('e', 'Encore'), song(2, 'Goodnight', 'A')];
  const o = { band: 'ALPHA Crew', gig: 'Harbor Night', date: 'Fri, Dec 11', revLabel: 'Published rev 2', include: { keys: true }, lookup: () => ({}) };
  const t = S.text(songs, o);
  assert.match(t, /^ALPHA Crew · Harbor Night · Fri, Dec 11\nPublished rev 2\n/);
  assert.match(t, /— ENCORE —\n2\. Goodnight {2}\[A\]/);
  const c = S.csv(songs, o);
  assert.match(c, /^Band,ALPHA Crew\r\nGig,Harbor Night\r\nDate,"Fri, Dec 11"\r\nVersion,Published rev 2/);
  assert.match(c, /1,Set 1,'=SUM\(A1\),G/);
});
