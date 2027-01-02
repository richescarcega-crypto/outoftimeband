// DB-CRASH: the count of database library crashes at the end of a browser run (scripts/db-crash-count.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crashSummary, MOST } from '../scripts/db-crash-count.mjs';

const one = (ok) => JSON.stringify({ test: 'GD-UNAV', page: 'pat', ok, ms: 3400, why: ok ? '' : 'it did not load again by itself' });
test('CRASH-COUNT every crash is listed, none too, and one not proven fails the run, and so does more than a chance number even when the app came back each time', () => {
  assert.match(crashSummary(['']).text, /stopped 0 time/); assert.equal(crashSummary([]).bad, false);
  const few = crashSummary([one(true), one(false), '']); assert.match(few.text, /stopped 2 time.*by itself 1 time[^]*came back in 3\.4 s: \[pat\] in "GD-UNAV"[^]*NOT PROVEN \(it did not load/); assert.equal(few.bad, true);
  assert.equal(crashSummary(Array(MOST).fill(one(true))).bad, false); const many = crashSummary(Array(MOST + 1).fill(one(true))); assert.equal(many.bad, true); assert.match(many.text, /this run fails/);
});
