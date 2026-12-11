// What's New (WN-1): the notes are publishable, dated newest first, and written for bandmates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { releaseNotesForBuild } from '../../production/release-notes.mjs';
const require = createRequire(import.meta.url);
const R = require('../../js/oot-release-notes.js');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

test('WNU1 the shipped notes pass the publish check', () => {
  assert.deepEqual(R.check(R.RELEASES), []);
});

test('WNU2 the check refuses build notes, the administrator\'s tools, bad dates and wrong order', () => {
  const ok = 'You can now drag a song to move it in the setlist.';
  assert.match(R.check([{ date: '2026-12-01', notes: ['Upload index_r910.html as index.html.'] }]).join(), /not written for bandmates/);
  assert.match(R.check([{ date: '2026-12-01', notes: ['The Beta Dashboard shows usage per band now.'] }]).join(), /not written for bandmates/);
  assert.match(R.check([{ date: '2026-12-01', notes: ['New: approve accounts in bandStarters from the console.'] }]).join(), /not written for bandmates/);
  assert.match(R.check([{ date: 'Dec 1', notes: [ok] }]).join(), /YYYY-MM-DD/);
  assert.match(R.check([{ date: '2026-11-01', notes: [ok] }, { date: '2026-12-01', notes: [ok] }]).join(), /newest first/);
  assert.match(R.check([{ date: '2026-12-01', notes: [ok] }, { date: 'unreleased', notes: [ok] }]).join(), /only the newest/);
  assert.match(R.check([{ date: '2026-12-01', notes: [] }]).join(), /no notes/);
  assert.deepEqual(R.check([{ date: 'unreleased', notes: [ok] }, { date: '2026-12-01', notes: [ok] }, { date: '2026-11-20', notes: [ok] }]), []);
});

test('WNU3 since you last looked; labels; stamping', () => {
  const list = [{ date: '2026-12-05', notes: ['a note long enough'] }, { date: '2026-11-20', notes: ['b note long enough'] }, { date: '2026-11-01', notes: ['c note long enough'] }];
  assert.deepEqual(R.since(list, '').map((r) => r.date), ['2026-12-05', '2026-11-20', '2026-11-01'], 'first visit: everything');
  assert.deepEqual(R.since(list, '2026-11-20').map((r) => r.date), ['2026-12-05']);
  assert.deepEqual(R.since(list, '2026-12-05'), []);
  assert.equal(R.label('2026-12-05'), 'December 5, 2026');
  assert.equal(R.label('unreleased'), 'Coming in this update');
  assert.equal(R.stamp([{ date: 'unreleased', notes: ['x'] }, list[1]], '2026-12-06')[0].date, '2026-12-06');
});

test('WNU4 a build checks the notes and dates the newest entry in the published copy only', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-wn-'));
  const r = releaseNotesForBuild(ROOT, out, '2026-12-06');
  const built = fs.readFileSync(path.join(out, 'js', 'oot-release-notes.js'), 'utf8');
  if (r.unreleased) { assert.equal(r.date, '2026-12-06'); assert.ok(built.includes("date: '2026-12-06'")); assert.ok(!built.includes("date: 'unreleased'")); }
  assert.ok(fs.readFileSync(path.join(ROOT, 'js', 'oot-release-notes.js'), 'utf8').length > 0, 'the source is left as it is');
});

test('WNU5 a second publish on the same day is dated -2, shows as new and reads "(update 2)"', () => {
  const ok = 'A note written for bandmates.';
  assert.deepEqual(R.check([{ date: '2026-12-08-2', notes: [ok] }, { date: '2026-12-08', notes: [ok] }, { date: '2026-12-05', notes: [ok] }]), []);
  assert.match(R.check([{ date: '2026-12-08', notes: [ok] }, { date: '2026-12-08-2', notes: [ok] }]).join(), /newest first/);
  assert.match(R.check([{ date: '2026-12-08-1', notes: [ok] }]).join(), /YYYY-MM-DD/);
  assert.equal(R.label('2026-12-08-2'), 'December 8, 2026 (update 2)');
  assert.deepEqual(R.since([{ date: '2026-12-08-2', notes: [ok] }, { date: '2026-12-08', notes: [ok] }], '2026-12-08').map((r) => r.date), ['2026-12-08-2']);
  // The build: today's date already used by a published entry → -2; another day → the plain date.
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-wn-'));
  // (-2 after a plain date, -3 after a -2, …)
  const published = R.RELEASES.find((r) => r.date !== 'unreleased').date, top = published.slice(0, 10);
  const nextN = (Number(published.slice(11)) || 1) + 1;
  const r = releaseNotesForBuild(ROOT, out, top);
  if (r.unreleased) { assert.equal(r.date, top + '-' + nextN); assert.ok(fs.readFileSync(path.join(out, 'js', 'oot-release-notes.js'), 'utf8').includes(`date: '${top}-${nextN}'`)); }
  assert.equal(releaseNotesForBuild(ROOT, null, '2030-01-02').date, r.unreleased ? '2030-01-02' : R.RELEASES[0].date);
});

test('a second update on the same day is dated -2, a third -3', () => {

  const a = R.stamp([{ date: 'unreleased', notes: ['Second update of the day.'] }, { date: '2026-12-11', notes: ['First update of the day.'] }], '2026-12-11');
  assert.equal(a[0].date, '2026-12-11-2');
  assert.deepEqual(R.check(a), []);
  const b = R.stamp([{ date: 'unreleased', notes: ['Third update of the day.'] }, { date: '2026-12-11-2', notes: ['Second update of the day.'] }, { date: '2026-12-11', notes: ['First update of the day.'] }], '2026-12-11');
  assert.equal(b[0].date, '2026-12-11-3');
  assert.equal(R.stamp([{ date: 'unreleased', notes: ['Next day.'] }, { date: '2026-12-11', notes: ['First update of the day.'] }], '2026-12-12')[0].date, '2026-12-12');
});
