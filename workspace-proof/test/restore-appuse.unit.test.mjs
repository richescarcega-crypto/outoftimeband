// RESTORE-SEEN-MARK: a restore while a bandmate has Pay open still matches the baseline; any other difference still fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffTreesIgnoringAppUse } from '../migration/store.mjs';

test('RS1 only the Pay "seen" marker is set aside', () => {
  const base = { 'bands/b': { name: 'X' }, 'bands/b/library/1': { title: 'Song' } };
  const withSeen = { ...base, 'bands/b/members/u1/settings/seen': { pay: 5 } };
  const r = diffTreesIgnoringAppUse(withSeen, base);
  assert.equal(r.same, true); assert.deepEqual(r.appUse, ['bands/b/members/u1/settings/seen']);
  const extraSong = { ...withSeen, 'bands/b/library/2': { title: 'Other' } };
  assert.equal(diffTreesIgnoringAppUse(extraSong, base).same, false);
  const otherSettings = { ...base, 'bands/b/members/u1/settings/prefs': { a: 1 } };
  assert.equal(diffTreesIgnoringAppUse(otherSettings, base).same, false);
});
