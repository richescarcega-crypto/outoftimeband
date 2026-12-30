// Nothing reads worse than the app people have today, without anyone noticing. fixtures/assist-live-readings.json holds
// what the live app (release 1030) reads from about a thousand ordinary sentences, for every form it has, with the twists
// people put on a time ("stays the same", "no", "cancelled", "only", "free after", "back at", "but"). This app must read each
// one the same, or as its row's `now` says, with `why` (a row is added or changed by hand, after reading it: better, or it asks).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const P = createRequire(import.meta.url)('../../js/oot-assist-parse.js');
const { rows } = JSON.parse(fs.readFileSync(new URL('./fixtures/assist-live-readings.json', import.meta.url), 'utf8'));
const venues = ['Elks Lodge', 'Blue Moon Saloon', 'Maple Hall Social Club', 'The Canyon Club', 'Copper Pot'], members = ['Sam Lee', 'Dana Cruz', 'Mo Marigold', 'Rich Vale'];
const read = (said, action) => { const r = P.combine(P.redact(said).text, { today: '2026-12-30', venues, members, action }, null); return { fields: JSON.parse(JSON.stringify(r.fields)), ask: (r.unsure || []).map((u) => u.key + ': ' + u.question) }; };

test('every form live has: each sentence reads as live does, or differently on purpose', () => {
  const forms = new Set(rows.map((r) => r.form)); assert.ok(rows.length > 900 && forms.size >= 13, rows.length + ' ' + [...forms]);
  const off = [];
  for (const r of rows) { const got = read(r.said, r.form); try { assert.deepEqual(got, r.now || r.live); } catch (e) { off.push(`${r.form}: ${r.said}\n   reads ${JSON.stringify(got)}\n   ${r.now ? 'agreed' : 'live '} ${JSON.stringify(r.now || r.live)}`); } if (r.now) assert.ok(r.why && r.why !== '?', r.said); }
  assert.equal(off.length, 0, off.length + ' read differently:\n' + off.slice(0, 20).join('\n'));
});

test('a different reading never drops a day, a time or an amount live had, unless the words say it isn’t one', () => {
  for (const r of rows.filter((x) => x.now)) {
    const lost = ['date', 'gigDate', 'until', 'loadin', 'sc', 'settime', 'endtime', 'from', 'to', 'cents', 'totalCents', 'venue', 'title'].filter((k) => r.live.fields[k] != null && r.now.fields[k] == null);
    if (r.why === 'the slot the words change') assert.deepEqual(lost, ['settime'], r.said);
    else if (/^those hours are the free ones/.test(r.why)) assert.deepEqual(lost, ['from', 'to'], r.said);
    else if (r.why === 'when it ends isn’t when it starts') assert.equal(lost.length, 1, r.said);
    else if (r.why === 'a cancelled sound check isn’t moved') assert.deepEqual(lost, ['sc'], r.said);
    else if (r.why === 'the gig’s place isn’t the rehearsal’s') assert.ok(!lost.length, r.said);
    else assert.deepEqual(lost, [], r.said);
  }
});
