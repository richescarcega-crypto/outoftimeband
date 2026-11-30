// Unit tests for js/oot-ics.js: the calendar file a phone receives keeps the bandleader's date and times.
// Each case runs in child processes with TZ set (Los Angeles, New York, UTC, Auckland), the way a
// phone in that zone would build the file: the bytes must not depend on the phone's time zone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const MOD = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../js/oot-ics.js');
const I = require(MOD);
const NOW = Date.UTC(2026, 10, 30, 21, 0, 0);
const items = [
  { ev: { id: 'g1', date: '2026-12-05', type: 'gig', title: 'Harbor Night' }, extra: { venue: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30 PM', sc: '6:45 PM', settime: '7:30 PM' } },
  { ev: { id: 'g2', date: '2026-12-05', type: 'gig', title: 'Late Show, LA' }, extra: { venue: 'Fictional Lounge', loadin: '10:00 PM', settime: '11:30 PM' } },
  { ev: { id: 'g3', date: '2026-12-12', type: 'gig', title: 'No time yet' }, extra: { venue: 'Somewhere' } },
  { ev: { id: 'r1', date: '2026-12-08', type: 'rehearsal', title: 'Run-through' }, extra: { startTime: '7:00 PM', endTime: '9:00 PM', location: 'Garage' } },
  { ev: { id: 'r2', date: '2026-12-09', type: 'rehearsal', title: 'Canceled one', canceled: true }, extra: { startTime: '7:00 PM' } },
  { ev: { id: 'c1', date: '2026-12-31', type: 'custom', title: 'Band dinner, all day' }, extra: {} },
  { ev: { id: 'd1', date: '2027-03-14', type: 'gig', title: 'DST night (spring forward)' }, extra: { loadin: '12:30 AM', settime: '1:30 AM' } },
  { ev: { id: 'd2', date: '2026-11-01', type: 'gig', title: 'DST night (fall back)' }, extra: { settime: '1:00 AM' } }
];
const buildIn = (tz) => execFileSync(process.execPath, ['-e', `const I=require(${JSON.stringify(MOD)});process.stdout.write(I.build(${JSON.stringify({ bandId: 'band-x', bandName: 'Fictional Fridays', items, now: NOW })}))`], { env: { ...process.env, TZ: tz }, encoding: 'utf8' });

test('ICS1 the same bytes in Los Angeles, New York, UTC and Auckland: dates and times are the leader’s, never shifted', () => {
  const files = ['America/Los_Angeles', 'America/New_York', 'UTC', 'Pacific/Auckland'].map(buildIn);
  for (const f of files.slice(1)) assert.equal(f, files[0]);
  const ev = Object.fromEntries(I.parse(files[0]).map((e) => [e.SUMMARY, e]));
  // Saturday evening gig: arrive at load-in; the end is an estimate (said so in the notes).
  assert.equal(ev['Harbor Night'].DTSTART, '20261205T173000');
  assert.equal(ev['Harbor Night'].DTEND, '20261205T213000');
  assert.equal(ev['Harbor Night'].LOCATION, 'Harbor Lights Supper Club, 200 Pier Road, Port Fiction');
  assert.equal(ev['Harbor Night'].DESCRIPTION, 'Fictional Fridays · Gig\nLoad-in 5:30 PM\nSound check 6:45 PM\nShow 7:30 PM\nCalendar end time is an estimate');
  // 11:30 PM in Los Angeles is already Sunday in UTC: still Saturday night here, ending after midnight.
  assert.equal(ev['Late Show, LA'].DTSTART, '20261205T220000');
  assert.equal(ev['Late Show, LA'].DTEND, '20261206T013000');
  // No show time: an all-day entry on that date, ending the next day (exclusive), not the same day.
  assert.equal(ev['No time yet']['DTSTART;VALUE=DATE'], '20261212');
  assert.equal(ev['No time yet']['DTEND;VALUE=DATE'], '20261213');
  assert.match(ev['No time yet'].DESCRIPTION, /Show time TBD/);
  assert.equal(ev['Run-through'].DTSTART, '20261208T190000');
  assert.equal(ev['Run-through'].DTEND, '20261208T210000');
  assert.equal(ev['Run-through'].LOCATION, 'Garage');
  assert.equal(ev['CANCELED: Canceled one'].STATUS, 'CANCELLED');
  assert.equal(ev['Band dinner, all day']['DTSTART;VALUE=DATE'], '20261231');
  assert.equal(ev['Band dinner, all day']['DTEND;VALUE=DATE'], '20270101', 'across the year end');
  // Daylight-saving nights keep the wall clock: 12:30 AM and 1:30 AM on the spring-forward date.
  assert.equal(ev['DST night (spring forward)'].DTSTART, '20270314T003000');
  assert.equal(ev['DST night (spring forward)'].DTEND, '20270314T033000');
  assert.equal(ev['DST night (fall back)'].DTSTART, '20261101T010000');
});

test('ICS2 the file is well formed: CRLF, folded at 75 octets, escaped once (no literal \\n), one stable UID per band and event, floating times', () => {
  const f = I.build({ bandId: 'band-x', bandName: 'Fictional Fridays', items, now: NOW, copyNote: 'One-time copy from Out of Time, Nov 30. It won’t change if the gig changes — add it again after a change.' });
  assert.ok(f.endsWith('\r\n') && !/[^\r]\n/.test(f), 'CRLF line endings only');
  for (const line of f.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, 'folded: ' + line);
  assert.ok(!/\\\\n/.test(f), 'no double-escaped newlines');
  const evs = I.parse(f);
  assert.equal(new Set(evs.map((e) => e.UID)).size, evs.length);
  assert.equal(evs.find((e) => e.SUMMARY === 'Harbor Night').UID, 'oot-band-x-g1@outoftime.app');
  assert.ok(!/DTSTART:\d{8}T\d{6}Z/.test(f), 'no UTC (Z) times');
  assert.match(evs[0].DESCRIPTION, /One-time copy from Out of Time/);
});

test('ICS3 a change raises SEQUENCE and keeps the UID, so a calendar that honours updates replaces the copy; a fingerprint says whether a copy is current', () => {
  const before = { ev: { id: 'g1', date: '2026-12-05', type: 'gig', title: 'Harbor Night' }, extra: { loadin: '5:30 PM', settime: '7:30 PM', lastChange: { at: Date.UTC(2026, 10, 30, 10) } } };
  const after = { ev: { id: 'g1', date: '2026-12-06', type: 'gig', title: 'Harbor Night' }, extra: { loadin: '5:00 PM', settime: '7:30 PM', lastChange: { at: Date.UTC(2026, 10, 30, 12) } } };
  const [a] = I.parse(I.build({ bandId: 'b', items: [before], now: NOW }));
  const [b] = I.parse(I.build({ bandId: 'b', items: [after], now: NOW }));
  assert.equal(a.UID, b.UID);
  assert.ok(Number(b.SEQUENCE) > Number(a.SEQUENCE));
  assert.equal(b.DTSTART, '20261206T170000');
  assert.notEqual(I.fingerprint(before.ev, before.extra), I.fingerprint(after.ev, after.extra));
  assert.equal(I.fingerprint(after.ev, after.extra), I.fingerprint({ ...after.ev }, { ...after.extra, lastChange: { at: 1 } }), 'only what the calendar shows counts');
});

test('ICS4 times as the app stores them', () => {
  assert.deepEqual(['7:30 PM', '7:30pm', '19:30', '7:30', '12:00 PM', '12:15 AM', '07:30', '7 PM', 'soon', ''].map(I.parseTime), [1170, 1170, 1170, 1170, 720, 15, 450, 1140, null, null]);
  assert.equal(I.parseDate('2026-02-30'), null);
});
