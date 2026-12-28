// LV1: what the app says happens to a leaver's votes matches what the cards do. A member who leaves or is removed no
// longer counts on rehearsal and gig dates, so the Remove and Leave boxes must say so and never say the votes stay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../../js/oot-rehearsal.js');
const src = (f) => fs.readFileSync(new URL(`../../js/${f}`, import.meta.url), 'utf8');

test('LV1 a removed member\'s rehearsal vote stops counting, and the Remove and Leave boxes say so', () => {
  const p = { options: [{ id: 'a', date: '2026-12-15', startTime: '19:00' }], answers: { pat: { a: 'yes' }, jo: { a: 'yes' } }, responses: { pat: 'answered', jo: 'answered' } };
  const pat = { id: 'pat', role: 'owner', status: 'active' }, jo = { id: 'jo', role: 'member', status: 'active' };
  assert.equal(R.summarize(p, [pat, jo]).responded.length, 2);
  assert.deepEqual(R.summarize(p, [pat, { ...jo, status: 'removed' }]).responded, ['pat']);
  for (const f of ['oot-app.js', 'oot-leave-band.js']) {
    const s = src(f);
    assert.match(s, /votes on rehearsal and gig dates no longer count/, f);
    assert.doesNotMatch(s, /(Past|Your) messages, votes and setlists stay/, f);
  }
});
