// BUSY-U: js/oot-busy-mark.js, what bandmates see of a shared busy interval: who, their part and when; never what.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const B = require('../../js/oot-busy-mark.js');
const sam = { id: 'u-sam', name: 'Sam Okafor', inst: 'Bass' };

test('BUSY-U1 on for everyone: no preview switch; sharing starts on; the heading and the plain line', () => {
  assert.equal(B.variant, undefined, 'no preview switch (BUSY-MARK-1: marker A chosen, Dec 24)');
  assert.equal(B.on, undefined);
  assert.equal(B.SHARE_BY_DEFAULT, true, 'sharing busy time is on by default for new entries (the bandleader, Dec 24)');
  assert.equal(B.SHARE_HEADING, 'Let bandmates see you’re busy');
  assert.equal(B.SHARE_LINE, 'Bandmates see only that you’re busy and when, never what it is.');
});

test('BUSY-U2 the lines: name and part, the time when given, “busy all day” when not', () => {
  assert.equal(B.rowText(sam, { start: '2:00 PM', end: '5:00 PM' }), 'Sam Okafor (bass) · busy 2:00–5:00 PM');
  assert.equal(B.rowText(sam, { start: '', end: '' }), 'Sam Okafor (bass) · busy all day');
  assert.equal(B.rowText({ name: 'Dana' }, { start: '11:30 AM', end: '1:00 PM' }), 'Dana · busy 11:30 AM–1:00 PM');
  assert.equal(B.rowText(sam, { start: '7:00 PM' }), 'Sam Okafor (bass) · busy from 7:00 PM');
  assert.equal(B.conflictLine(sam, { start: '2:00 PM', end: '5:00 PM' }), 'Sam (bass) is busy 2–5 PM that day.');
  assert.equal(B.conflictLine(sam, {}), 'Sam (bass) is busy all day.');
  assert.equal(B.conflictLine(sam, { start: '6:00 PM' }), 'Sam (bass) is busy from 6 PM.');
  assert.equal(B.conflictLine(sam, { start: 'TBD' }), 'Sam (bass) is busy that day, time TBD.');
  assert.equal(B.part('Lead Guitar'), 'lead guitar');
  assert.equal(B.part('B3 Organ'), 'B3 organ');
  assert.equal(B.who(null), 'A bandmate');
});

test('BUSY-U3 the conflict: names and parts, what to do by what is being booked, and nothing private', () => {
  const c = B.conflictOf([sam], { memberId: 'u-sam', date: '2027-01-07', start: '2:00 PM', end: '5:00 PM', title: 'Dentist', note: 'Suite 4' });
  assert.deepEqual(Object.keys(c).sort(), ['busy', 'first', 'line', 'memberId', 'note', 'person', 'title']);
  assert.doesNotMatch(JSON.stringify(c), /Dentist|Suite 4/);
  assert.equal(B.conflictText('gig', [c]), 'Sam (bass) is busy 2–5 PM that day.\n\nBook anyway, or line up a sub.');
  assert.match(B.conflictText('propose', [c]), /Propose anyway, or choose another day\.$/);
  assert.deepEqual(B.confirmText('gig', 'open', [c]), { title: 'Sam is busy that day', ok: 'Book anyway', cancel: 'Choose different date' });
  assert.equal(B.confirmText('gig', 'open', [c, { person: 'Dana', title: 'Dana unavailable' }]), null, 'a blackout keeps the blackout wording');
});

test('BUSY-U4 the Month marker: one silver badge per day, labelled with who, a count for 2+; silver, never a type colour', () => {
  const one = B.cell(1, ['Sam (bass)']);
  assert.equal(one.cls, ' has-busy');
  assert.match(one.pip, /^<div class="cal-pip-busy" role="img" title="Sam \(bass\) busy" aria-label="Sam \(bass\) busy"><svg class="oot-busy-badge" width="17" height="17"/);
  assert.doesNotMatch(one.pip, /busy-pip-count/, 'no count for one bandmate');
  const two = B.cell(2, ['Sam (bass)', 'Dana'], true);
  assert.match(two.pip, /aria-label="Sam \(bass\), Dana busy"/);
  assert.match(two.pip, /width="14" height="14"/, 'compact beside other markers');
  assert.match(two.pip, /<span class="busy-pip-count">2<\/span>/);
  assert.deepEqual(B.cell(0, []), { pip: '', cls: '', label: '' });
  assert.match(B.glyph(14), /currentColor/);
  assert.equal(B.COLOR, '#cfd6e0');
  for (const c of ['#f5c518', '#4a9eff', '#ff4757', '#06d6a0', '#b9a3ff']) assert.ok(!B.CSS.toLowerCase().includes(c), 'no type colour ' + c);
});
