// Send feedback (js/oot-beta-feedback.js): what a report holds, the outbox, and the inbox maths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const FB = require('../../js/oot-beta-feedback.js');

const ctx = { uid: 'u1', name: 'Pat Lane', band: 'harbor-street', bandName: 'Harbor Street Band', build: 'r1001', sc: 'song_add', nowMs: Date.UTC(2026, 11, 4, 20, 12) };
function memStore() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }; }

test('FB-U1 three plain choices; the bug prompt; the comment is the only thing required', () => {
  assert.deepEqual(FB.CATEGORIES.map((c) => c.label), ['Something broke', 'I have an idea', 'Other feedback']);
  assert.equal(FB.cat('bug').prompt, 'What did you try, and what happened?');
  assert.equal(FB.report({ cat: 'bug', text: '   ' }, ctx).error, 'Write a few words first.');
  const r = FB.report({ text: 'Save did nothing' }, ctx).doc;
  assert.equal(r.cat, 'other', 'no choice made: Other feedback');
  assert.equal(r.where, 'Songs → Add Song');
  assert.equal(r.build, 'r1001');
  assert.equal(r.status, 'new');
  assert.ok(FB.report({ text: 'x'.repeat(2001) }, ctx).error);
});

test('FB-U2 only names and the comment: the doc has exactly the fields the rules allow', () => {
  const r = FB.report({ cat: 'bug', text: 'Save did nothing', shot: true }, Object.assign({}, ctx, { draft: 'secret song lyrics', chat: 'hey' })).doc;
  assert.deepEqual(Object.keys(r).sort(), ['b', 'bn', 'build', 'cat', 'ct', 'name', 'sc', 'shot', 'status', 'text', 'uid', 'where']);
  assert.ok(!JSON.stringify(r).includes('secret'));
  assert.equal(FB.where('not_a_screen').label, 'The app');
  const lines = FB.contextLines(ctx, false);
  assert.deepEqual(lines.map((l) => l[0]), ['Where', 'Build', 'Time', 'From', 'Screenshot']);
  assert.equal(lines[4][1], 'None');
});

test('FB-U3 ids are made on the phone and match the rules pattern; the outbox keeps one copy per id', () => {
  const id = FB.newId(Date.now());
  assert.match(id, FB.ID_RE);
  assert.match(FB.newId(0), FB.ID_RE, 'even a phone clock at zero');
  assert.match(id, /^fb[a-z0-9]{10,30}$/);
  const s = memStore();
  FB.queue(s, 'u1', { id, doc: { text: 'a' } });
  FB.queue(s, 'u1', { id, doc: { text: 'a' } });
  assert.equal(FB.outbox(s, 'u1').length, 1, 'a second Send of the same report is still one');
  FB.unqueue(s, 'u1', id);
  assert.equal(FB.outbox(s, 'u1').length, 0);
});

test('FB-U4 a screenshot too big for the phone\'s storage: the words are still kept', () => {
  const m = new Map();
  const s = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (String(v).length > 5000) throw new Error('QuotaExceeded'); m.set(k, String(v)); } };
  const id = FB.newId(1);
  assert.ok(FB.queue(s, 'u1', { id, doc: { text: 'Save did nothing' }, shotData: 'data:image/jpeg;base64,' + 'A'.repeat(9000) }));
  const o = FB.outbox(s, 'u1');
  assert.equal(o[0].doc.text, 'Save did nothing');
  assert.equal(o[0].shotData, '');
  assert.equal(o[0].shotDropped, true);
});

test('FB-U5 inbox: filters by kind, feature, band and status; groups keep every tester\'s words', () => {
  const R = [
    { id: 'fb1', uid: 'u1', b: 'harbor', bn: 'Harbor Street Band', cat: 'bug', sc: 'song_add', text: 'Save did nothing', at: 100, status: 'new' },
    { id: 'fb2', uid: 'u2', b: 'velvet', bn: 'Velvet Static Trio', cat: 'bug', sc: 'song_add', text: 'Add Song froze', at: 200, status: 'new', group: 'fb1' },
    { id: 'fb3', uid: 'u3', b: 'harbor', bn: 'Harbor Street Band', cat: 'idea', sc: 'flyer_editor', text: 'More fonts please', at: 300, status: 'planned' },
    { id: 'fb4', uid: 'u1', b: 'harbor', bn: 'Harbor Street Band', cat: 'other', sc: 'pay', text: 'Love it', at: 50, status: 'closed' }
  ];
  assert.deepEqual(FB.filter(R, { cat: 'bug' }).map((r) => r.id), ['fb1', 'fb2']);
  assert.deepEqual(FB.filter(R, { area: 'Flyers' }).map((r) => r.id), ['fb3']);
  assert.deepEqual(FB.filter(R, { band: 'velvet' }).map((r) => r.id), ['fb2']);
  assert.deepEqual(FB.filter(R, { status: 'open' }).map((r) => r.id), ['fb1', 'fb2', 'fb3']);
  const g = FB.groups(R);
  assert.equal(g.length, 3);
  const issue = g.find((x) => x.key === 'fb1');
  assert.deepEqual(issue.reports.map((r) => r.text), ['Save did nothing', 'Add Song froze'], 'each tester\'s own wording, oldest first');
  assert.equal(issue.people, 2);
  assert.deepEqual(issue.bands.sort(), ['Harbor Street Band', 'Velvet Static Trio']);
  assert.deepEqual(FB.counts(R), { all: 4, bug: 2, idea: 1, other: 1, open: 3 });
});

test('FB-U6 Fixed needs the build to retest on; the tester reads the note; updates since they last looked', () => {
  assert.ok(FB.statusChange('fixed', '', 'x').error);
  const ok = FB.statusChange('fixed', 'r1002', 'Save works now — add the song again.').change;
  assert.deepEqual(ok, { status: 'fixed', fixBuild: 'r1002', fixNote: 'Save works now — add the song again.' });
  assert.equal(FB.testerLine(ok), 'Fixed in build r1002 — Save works now — add the song again. Please try it again.');
  assert.equal(FB.testerLine({ status: 'fixed', fixBuild: 'r1002' }), 'Fixed in build r1002. Please try it again.');
  assert.equal(FB.testerLine({ status: 'new' }), 'Received. The GigLine team will look at it.');
  const mine = [{ id: 'a', status: 'fixed', statusAt: 500 }, { id: 'b', status: 'new', statusAt: 600 }, { id: 'c', status: 'review', statusAt: 100 }];
  assert.deepEqual(FB.updates(mine, 200).map((r) => r.id), ['a']);
  assert.deepEqual(FB.updates(mine, 0).map((r) => r.id), ['a', 'c']);
});
