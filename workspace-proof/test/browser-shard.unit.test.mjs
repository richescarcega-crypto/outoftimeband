// SHARD-U1: the browser suite split into groups for GitHub (scripts/browser-shard.mjs). No file is left out or run twice.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { suiteFiles, shards } from '../scripts/browser-shard.mjs';

test('SHARD-U1 every browser file runs in exactly one of four groups of about equal time, in the suite\'s order', () => {
  const files = suiteFiles(), seconds = JSON.parse(fs.readFileSync(new URL('../browser/durations.json', import.meta.url), 'utf8'));
  assert.ok(files.length > 50);
  for (const f of files) assert.ok(fs.existsSync(new URL('../' + f, import.meta.url)), f);
  const g = shards(files, seconds, 4);
  assert.deepEqual(g.flat().sort(), [...files].sort(), 'each file exactly once');
  for (const part of g) assert.deepEqual(part, files.filter((f) => part.includes(f)), 'the suite\'s order kept');
  const t = g.map((p) => p.reduce((s, f) => s + (seconds[f] ?? 30), 0));
  assert.ok(Math.max(...t) - Math.min(...t) < 240, 'groups within 4 minutes of each other: ' + t.join(', '));
  assert.deepEqual(shards(['a', 'b', 'c'], { a: 60 }, 2), [['a'], ['b', 'c']], 'a new file counts 30 s');
});

// SHARD-TIME (Jan 2): an 11-minute file with no time of its own counted as 30 s, so its group met GitHub's 60-minute stop
// with every test passing. A file in the suite needs its measured seconds in browser/durations.json.
test('SHARD-TIME every file in the suite has a measured time', () => {
  const seconds = JSON.parse(fs.readFileSync(new URL('../browser/durations.json', import.meta.url), 'utf8'));
  assert.deepEqual(suiteFiles().filter((f) => !(seconds[f] > 0)), [], 'time these and add them');
});

// SUITE-GAP (found Dec 22): fourteen product tests (alerts, email confirm, file import, Home vote...) had been written
// but never added to test:browser, so CI never ran them. Every browser test file is now either in the suite or named
// here with why it stays out. A new file fails this until it's placed.
// LESSON-GAP (Dec 28): the lesson stories (tutorial-*) were let through here, and 22 of them had never been in the suite,
// so a lesson could name a button the app no longer has and nothing failed. They belong in the suite like any other.
const NOT_IN_SUITE = {
  'overview-tour.browser.test.mjs': 'picture tool: captures the seven tabs',
  'review-tour.browser.test.mjs': 'picture tool for phone reviews',
  'tonight-repro.browser.test.mjs': 'picture tool: Home on a gig day, run by hand',
  'tutorial-roles.browser.test.mjs': 'retired Dec 13: split into change-role, remove-member and cancel-invite, which are in the suite',
};
test('SUITE-GAP every browser test runs in CI, lessons included, except the picture tools named here', () => {
  const inSuite = new Set(suiteFiles());
  const all = fs.readdirSync(new URL('../browser/', import.meta.url)).filter((f) => f.endsWith('.browser.test.mjs'));
  const missing = all.filter((f) => !inSuite.has('browser/' + f) && !NOT_IN_SUITE[f]);
  assert.deepEqual(missing, [], 'add these to test:browser in package.json (or to NOT_IN_SUITE with a reason)');
  for (const f of Object.keys(NOT_IN_SUITE)) assert.ok(all.includes(f), 'still exists: ' + f);
});

// UNIT-GAP (Dec 29): left-votes.unit.test.mjs was written but never added to test:unit, so CI never ran it.
test('UNIT-GAP every unit test runs in CI', () => {
  const run = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts['test:unit'].split(/\s+/);
  const missing = fs.readdirSync(new URL('./', import.meta.url)).filter((f) => f.endsWith('.unit.test.mjs') && !run.includes('test/' + f));
  assert.deepEqual(missing, [], 'add these to test:unit in package.json');
});
