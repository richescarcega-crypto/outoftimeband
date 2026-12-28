// Unit tests LF (request 480, the coordinator's shared-facts gate, Dec 27): the lessons share one fictional world, and
// lesson-band.mjs is its single source. A lesson's script (what is said and captioned) or its recorder (what it types,
// seeds or asserts) that states a different value for one of these facts fails here, before anything is filmed:
//   LF1 names: a cast first name followed by a surname is a cast member's full name; the kit's CAST agrees with
//       lesson-band's for every shared person (name, email).
//   LF2 emails: every email address is a cast or contact email from lesson-band, all on example.com.
//   LF3 song lengths: the stand-in lookup (tutorial-songfakes.mjs) gives each song lesson-band's length; a script line
//       naming one song and a length says that song's length (or its YouTube video's, for the added song).
//   LF4 song counts: "N songs" in a script is a count the world has (a library size, a setlist's size, a batch's size).
//   LF5 gig times: a script line naming a fixture gig and a clock time says one of that gig's times.
//   LF6 setlist revision times: a script line about a revision says a time the Pier Street Set was published at, and
//       PUBS (the film clocks) is a minute before each.
//   LF7 roles and instruments: "Name, on bass" / "Name (bass)" match the band's instrument for that person, and
//       "X is the Owner" names a band's owner.
// What this can't see (so the independent truth review, rule 12, still covers it): facts only on screen; paraphrases
// ("a dozen songs", "about 45 minutes"); dates and weekdays; pay amounts; addresses; facts built in a recorder's code
// rather than written as literals; the invented-titles mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as LB from '../browser/lesson-band.mjs';
import { CAST as KIT_CAST } from '../browser/tutorial-kit.mjs';
import { SONGS as FAKE_SONGS } from '../browser/tutorial-songfakes.mjs';
const require = createRequire(import.meta.url);
const H = require('../../js/oot-help.js');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SAMPLES = path.join(ROOT, 'docs/audit/2026-11-29-app-audit/samples/tutorials');
const BROWSER = path.join(ROOT, 'workspace-proof/browser');

// Every lesson in Help, the Assistant's too (it is offered only where the Assistant is on).
const HELP = H.order(H.TUTORIALS, {}).concat([H.byId(H.TUTORIALS, 'assistant')]).filter((l, i, a) => l && a.findIndex((x) => x && x.id === l.id) === i);
const scripts = HELP.map((l) => {
  const f = path.join(SAMPLES, l.file.replace(/^tutorials\//, ''), 'script.json');
  return fs.existsSync(f) ? { id: l.id, lines: JSON.parse(fs.readFileSync(f, 'utf8')).lines } : null;
}).filter(Boolean);
// The recorders built on the shared lesson band.
const recorders = fs.readdirSync(BROWSER).filter((f) => /^tutorial-.*\.browser\.test\.mjs$/.test(f))
  .map((f) => ({ f, src: fs.readFileSync(path.join(BROWSER, f), 'utf8') }))
  .filter((r) => /from '\.\/lesson-band\.mjs'/.test(r.src));
const said = () => scripts.flatMap((s) => s.lines.map((l) => ({ where: `${s.id}:${l.id}`, text: l.text })));
const code = () => recorders.flatMap((r) => r.src.split('\n').map((t, i) => ({ where: `${r.f}:${i + 1}`, text: t })));

const NAMES = Object.values(LB.CAST).map((c) => c.name).concat(Object.values(LB.OUTSIDERS).map((c) => c.name));
const NOT_SURNAME = new Set(['Is', 'Taps', 'Types', 'Sees', 'Has', 'Can', 'And', 'Or', 'Now', 'Then', 'The', 'On', 'In', 'Yes', 'Maybe', 'No', 'Out', 'Owner', 'Admin', 'Musician', 'Guest']);
const FIRST = [...new Set(NAMES.map((n) => n.split(' ')[0]))];
const CAT = LB.catalogue('real');
const SONG = Object.values(CAT).concat(Object.values(LB.ADDED));
const mmss = (ms) => `${Math.floor(Math.round(ms / 1000) / 60)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')}`;

test('LF1 a cast first name with a surname is a cast member\'s full name; the kit agrees with lesson-band', () => {
  const re = new RegExp(`\\b(${FIRST.join('|')}) ([A-Z][a-z]+)\\b`, 'g');
  const bad = [];
  for (const { where, text } of [...said(), ...code()]) for (const m of text.matchAll(re)) {
    const full = m[1] + ' ' + m[2];
    // A first name before a capitalised ordinary word ("Jo Maybe" in a vote list, "Sam Taps") is not a surname.
    if (!NAMES.includes(full) && !NOT_SURNAME.has(m[2])) bad.push(`${where}: "${full}"`);
  }
  assert.deepEqual(bad, [], 'names not in lesson-band CAST');
  for (const [k, c] of Object.entries(LB.CAST)) assert.deepEqual([KIT_CAST[k] && KIT_CAST[k].name, KIT_CAST[k] && KIT_CAST[k].email], [c.name, c.email], `kit CAST.${k} matches lesson-band`);
});

test('LF2 every email is a lesson-band cast or contact email, on example.com', () => {
  const known = new Set(Object.values(LB.CAST).concat(Object.values(LB.OUTSIDERS)).map((c) => c.email).concat(LB.CONTACTS.map((c) => c.em)));
  for (const e of known) assert.match(e, /^[a-z]+@example\.com$/, e + ' is on example.com');
  const bad = [];
  for (const { where, text } of [...said(), ...code()]) for (const m of text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) if (!known.has(m[0])) bad.push(`${where}: ${m[0]}`);
  assert.deepEqual(bad, []);
});

test('LF3 song lengths: the lookup stand-ins and the scripts give lesson-band\'s length', () => {
  for (const s of FAKE_SONGS) {
    const c = SONG.find((x) => x.title === s.title);
    assert.ok(c, s.title + ' is a lesson-band song');
    assert.equal(mmss(s.ms), c.dur, s.title + ' lookup length');
  }
  const bad = [];
  for (const { where, text } of said()) {
    const songs = SONG.filter((c) => text.includes(c.title));
    const lens = [...text.matchAll(/\b(\d{1,2}:\d\d)\b(?!\s?[AP]M)/g)].map((m) => m[1]);
    if (songs.length === 1 && lens.length) for (const l of lens) if (l !== songs[0].dur && l !== songs[0].ytLen) bad.push(`${where}: ${songs[0].title} ${l} (lesson-band: ${songs[0].dur})`);
  }
  assert.deepEqual(bad, []);
});

test('LF4 "N songs" in a script is a count the lesson band has', () => {
  const sets = LB.SETLISTS.flatMap((s) => [s.songs, s.rev1].filter(Boolean).map((x) => x.filter((t) => t !== '|').length));
  const lib = LB.HARBOR_SONGS.length, nb = LB.NEW_BATCH.length, added = Object.keys(LB.ADDED).length;
  // Also: "one song" (a single song, as in "one song per line"), and the batch with one song unticked on camera
  // (import-songs: "Add 3 songs" before Harbor Lights is ticked back).
  const ok = new Set([1, lib, lib + added, lib - nb, LB.TRIO_SONGS.length, nb, nb - 1, ...sets]);
  const words = { one: 1, two: 2, three: 3, four: 4, five: 5 };
  const bad = [];
  for (const { where, text } of said()) for (const m of text.matchAll(/\b(\d+|one|two|three|four|five) songs?\b/gi)) {
    const n = words[m[1].toLowerCase()] || Number(m[1]);
    if (!ok.has(n)) bad.push(`${where}: "${m[0]}" (counts in lesson-band: ${[...ok].sort((a, b) => a - b).join(', ')})`);
  }
  assert.deepEqual(bad, []);
});

test('LF5 a script line naming a fixture gig and a time says one of that gig\'s times', () => {
  const bad = [];
  const norm = (t) => t.replace(/^0/, '').replace(/\s+/, ' ').toUpperCase();
  for (const { where, text } of said()) {
    const g = LB.GIGS.filter((x) => x.band === 'harbor' || x.name !== 'Sunday Brunch').filter((x) => text.includes(x.name));
    if (g.length !== 1) continue;
    const times = new Set([g[0].loadin, g[0].sc, g[0].settime].concat(g[0].rid === 'pier' ? [LB.PIER.bookedLoadin] : []).map(norm));
    for (const m of text.matchAll(/\b(\d{1,2}(?::\d\d)?)\s?([AP]M)\b/g)) {
      const t = norm(m[1].includes(':') ? `${m[1]} ${m[2]}` : `${m[1]}:00 ${m[2]}`);
      if (!times.has(t)) bad.push(`${where}: ${g[0].name} at ${t} (lesson-band: ${[...times].join(', ')})`);
    }
  }
  assert.deepEqual(bad, []);
});

test('LF6 setlist revision times: scripts say the published times; PUBS is a minute before each', () => {
  const pier = LB.SETLISTS.find((s) => s.rid === 'set-pier');
  const pubTimes = pier.pubs.map(([, t]) => t);
  const bad = [];
  for (const { where, text } of said()) if (/revision/i.test(text)) for (const m of text.matchAll(/\b(\d{1,2}:\d\d)\s?([AP]M)\b/g)) if (!pubTimes.includes(`${m[1]} ${m[2]}`)) bad.push(`${where}: ${m[0]}`);
  assert.deepEqual(bad, []);
  for (const [k, i] of [['rev1', 0], ['rev2', 1]]) assert.equal(Date.parse(LB.PUBS[k]) + 60000, LB.at(pier.pubs[i][0], pier.pubs[i][1]), `PUBS.${k} is a minute before revision ${i + 1}`);
});

test('LF7 instruments and owners named in scripts match lesson-band', () => {
  const inst = {};
  for (const b of Object.values(LB.BANDS)) for (const [k, v] of Object.entries(b.inst)) (inst[LB.CAST[k].name] = inst[LB.CAST[k].name] || []).push(v.toLowerCase());
  const owners = Object.values(LB.BANDS).map((b) => LB.CAST[b.owner].name.split(' ')[0]);
  const bad = [];
  for (const { where, text } of said()) {
    for (const m of text.matchAll(new RegExp(`(${NAMES.join('|')})(?:, on | \\()([a-z][a-z &]+)`, 'g'))) if (!(inst[m[1]] || []).some((v) => v.includes(m[2].trim()))) bad.push(`${where}: ${m[1]} ${m[2]} (lesson-band: ${(inst[m[1]] || []).join(' / ')})`);
    for (const m of text.matchAll(/\b([A-Z][a-z]+) is the Owner\b/g)) if (!owners.includes(m[1])) bad.push(`${where}: ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});

// LF8 (request 480, Dec 27: the Assistant lesson and the gig-offer lesson both booked Sat Dec 26): each day a lesson
// books on camera is its own Saturday, clear of every Harbor Street gig and rehearsal, and the lesson's words name it.
test('LF8 days booked on camera are free, distinct Saturdays, named as such in their scripts', () => {
  const taken = new Map();
  for (const e of LB.GIGS.concat(LB.REHEARSALS)) if (e.band === 'harbor') taken.set(e.n, e.rid);
  const bad = [];
  for (const [id, n] of Object.entries(LB.BOOKED_IN_LESSONS)) {
    const d = LB.D(n);
    if (d.weekday !== 'Saturday') bad.push(`${id}: ${d.pretty} is not a Saturday`);
    if (taken.has(n)) bad.push(`${id}: ${d.pretty} is already ${taken.get(n)}`);
    taken.set(n, id);
    const sc = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/audit/2026-11-29-app-audit/samples/tutorials', id, 'script.json'), 'utf8'));
    const said = sc.lines.map((l) => l.text).join(' ');
    for (const m of said.matchAll(/December (\d+)/g)) if (Number(m[1]) !== d.day) bad.push(`${id}: says December ${m[1]}, books ${d.pretty}`);
  }
  assert.deepEqual(bad, []);
});
