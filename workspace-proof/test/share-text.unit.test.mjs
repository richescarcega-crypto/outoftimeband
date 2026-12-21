// Unit tests: the schedule and song-library text shares (CHECKLIST CHAT-SHARE-OTHER-TEXT, Dec 10) and how band chat
// still recognises shares posted before the change. Nothing here connects to anything.
// Shortcut (named, per CLAUDE.md): the functions are lifted out of index.html and called directly with fictional
// data; the customer path (Songs ⋮ → Share Library → Send to <band> chat) is walked in browser/menuwalk MW1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = fs.readFileSync(path.join(REPO, 'js', 'oot-app.js'), 'utf8');   // the app code (moved out of index.html, ARCH-INDEX-SPLIT)
function fn(name) {
  const start = html.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' is in js/oot-app.js');
  const end = html.indexOf('\n}\n', start);
  return html.slice(start, end + 2);
}
function load(names, globals) {
  const keys = Object.keys(globals);
  const body = names.map(fn).join('\n') + '\nreturn {' + names.join(',') + '};';
  return new Function(...keys, body)(...keys.map((k) => globals[k]));
}

const LIB = [
  { id: 2, title: 'September', artist: 'Earth, Wind & Fire' },
  { id: 1, title: 'Fictional Tune', artist: '' }
];
const DETAILS = { 2: { key: 'E', dur: '3:35', bpm: 126 } };
const EVENTS = [{ id: 9, type: 'gig', title: 'Harbor Night', date: '2027-01-08' }, { id: 8, type: 'rehearsal', title: 'Run-through', date: '2027-01-05' }];
const GLOBALS = {
  library: LIB, songDetails: DETAILS, events: EVENTS, gigDetails: { 9: { venue: 'Fictional Harbor Room' } },
  _ootIsBandMode: () => true, _ootBandName: () => 'Fictional Fridays',
  _combineGigAddress: () => '', _formatOOTDateForExport: (d) => d
};
const F = load(['_ootMsgSongLine', '_ootExportBandLabel', '_buildSongsTextExport', '_buildEventsTextExport', '_inferExportShareTypeFromText'], GLOBALS);

test('song library: the file opens "<Band> — song library"; chat has no title, no ━, no capitals', () => {
  const file = F._buildSongsTextExport();
  assert.match(file, /^Fictional Fridays — song library\n\n1\. Fictional Tune\n2\. September — Earth, Wind & Fire\n   Key E · 126 BPM · 3:35\n$/);
  const chat = F._buildSongsTextExport({ chat: true });
  assert.equal(chat, 'Song library · 2 songs\n\n1. Fictional Tune\n2. September — Earth, Wind & Fire (Key E · 3:35)');
  for (const t of [file, chat]) assert.ok(!/━|SONG LIBRARY|FICTIONAL FRIDAYS/.test(t), t);
});

test('schedule: the file opens "<Band> — schedule"; chat has no title, no ━, no capitals', () => {
  const file = F._buildEventsTextExport();
  assert.match(file, /^Fictional Fridays — schedule\n\nRehearsal: Run-through\n  Date: 2027-01-05\n\nGig: Harbor Night\n  Date: 2027-01-08\n  Venue: Fictional Harbor Room\n\n$/);
  const chat = F._buildEventsTextExport({ chat: true });
  assert.match(chat, /^Schedule · 2 events\n\nRehearsal: Run-through\n/);
  assert.ok(!chat.endsWith('\n'));
  for (const t of [file, chat]) assert.ok(!/━|ALL EVENTS|GIG:|REHEARSAL:|FICTIONAL FRIDAYS/.test(t), t);
});

test('band chat still recognises shares posted before Dec 10, and the new files', () => {
  const infer = F._inferExportShareTypeFromText;
  // Old messages in chat history.
  assert.equal(infer('OUT OF TIME - ALL EVENTS\n━━━━━━━━━━━━━━━━━━━━━━\n\nGIG: x'), 'events');
  assert.equal(infer('OUT OF TIME - SONG LIBRARY\n━━━━━━━━━━━━━━━━━━━━━━\n\n1. x'), 'songs');
  assert.equal(infer('FICTIONAL FRIDAYS - SONG LIBRARY\n━━━━━━━━━━━━━━━━━━━━━━\n\n1. x'), 'songs');
  assert.equal(infer('ALPHA CREW - PAY LOG\n━━━━━━━━━━━━━━━━━━━━━━\n\n'), 'pay');
  assert.equal(infer('OUT OF TIME - PAY LOG\n━━━━━━━━━━━━━━━━━━━━━━\n\n'), 'pay');
  assert.equal(infer('OUT OF TIME — ALL SETLISTS\n'), 'setlists');
  // Files and texts since Dec 10.
  assert.equal(infer('Fictional Fridays — schedule\n\n'), 'events');
  assert.equal(infer('Fictional Fridays — song library\n\n'), 'songs');
  assert.equal(infer('Fictional Fridays — song library (12 songs)\n\n'), 'songs');
  assert.equal(infer('Out of Time — pay log\n\n'), 'pay');
  assert.equal(infer('Fictional Fridays — setlist\n\n'), 'setlist');
  // An ordinary message isn't a share.
  assert.equal(infer('see you at the schedule meeting'), '');
});
