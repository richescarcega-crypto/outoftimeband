// Setlists option 3 (Rich, Dec 8): the order of a private band's setlists and each card's strip. Fictional band data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('../../js/oot-setlist-plan.js');

const gigs = { g1: { date: '2026-12-15', venue: 'Marigold Hall' }, g2: { date: '2026-12-31', venue: 'Harbor Pier' }, g0: { date: '2026-11-20', venue: 'Old Mill' }, gOld: { date: '2025-06-01', title: 'Summer Fair' } };
const sets = [
  { id: 'past-a', name: 'Old Mill set', linkedGigId: 'g0' },
  { id: 'draft-1', name: 'Spring ideas' },
  { id: 'nye', name: 'New Year set', linkedGigId: 'g2' },
  { id: 'gone', name: 'Gig deleted', linkedGigId: 'missing' },
  { id: 'next', name: 'Marigold set', linkedGigId: 'g1' },
  { id: 'past-b', name: 'Summer set', linkedGigId: 'gOld' }
];
const opts = (o = {}) => Object.assign({ gig: (id) => gigs[id] || null, today: '2026-12-08', rel: (iso) => (iso === '2026-12-31' ? '3 weeks' : '') }, o);

test('SP1 next gig first, later gigs soonest first, then drafts (a deleted gig counts as no gig); past hidden and counted', () => {
  const p = P.plan(sets, opts());
  assert.deepEqual(p.order.map((s) => s.id), ['next', 'nye', 'draft-1', 'gone']);
  assert.equal(p.pastCount, 2);
  assert.deepEqual(p.strip.next, { kind: 'next', left: '🎟️ Tue, Dec 15 · Marigold Hall', right: 'Next gig' });
  assert.deepEqual(p.strip.nye, { kind: 'later', left: '🎟️ Thu, Dec 31 · Harbor Pier', right: '3 weeks' });
  assert.equal(p.strip['draft-1'].kind, 'draft');
  assert.equal(p.strip.gone.kind, 'draft');
});

test('SP2 Show past setlists: past ones last, newest first; an open past setlist stays visible while past is hidden', () => {
  assert.deepEqual(P.plan(sets, opts({ showPast: true })).order.map((s) => s.id), ['next', 'nye', 'draft-1', 'gone', 'past-a', 'past-b']);
  assert.deepEqual(P.plan(sets, opts({ openId: 'past-b' })).order.map((s) => s.id), ['next', 'nye', 'draft-1', 'gone', 'past-b']);
  assert.deepEqual(P.plan(sets, opts({ showPast: true })).strip['past-b'], { kind: 'past', left: 'Sun, Jun 1 · Summer Fair', right: 'Past' });
});

test('SP3 a gig today is still upcoming; an empty list is fine', () => {
  assert.equal(P.plan([{ id: 't', linkedGigId: 'g' }], opts({ gig: () => ({ date: '2026-12-08' }) })).strip.t.kind, 'next');
  assert.deepEqual(P.plan([], opts()), { order: [], strip: {}, pastCount: 0 });
});
