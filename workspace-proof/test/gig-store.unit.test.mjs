// Unit tests for js/oot-gig-store.js (no emulator).
// G1 runs r968's original gig functions (from commit 41a64c9) side by side with
// the module on the same data and requires identical labels, lookups and order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const require = createRequire(import.meta.url);
const GIGS = require(path.join(ROOT, 'js/oot-gig-store.js'));

const R968_COMMIT = '41a64c9';
const R968_FUNCTIONS = ['_r633GigById', '_r633GigDateSortValue', '_r633GigList', '_r633SetlistForGig',
  '_r633SetlistGigLine', '_r636TodayKey', '_r636GigLabel', '_r636UpcomingUnlinkedGigs'];

function loadR968GigFunctions() {
  const html = execFileSync('git', ['show', `${R968_COMMIT}:index.html`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const src = R968_FUNCTIONS.map((name) => {
    const start = html.indexOf(`function ${name}(`);
    assert.ok(start >= 0, `r968 ${name} found`);
    const end = html.indexOf('\n}\n', start);
    return html.slice(start, end + 2);
  }).join('\n');
  return src;
}

const fmt = (d) => 'FMT(' + d + ')';

// Varied r968-shaped data: numeric and string ids, missing titles, venue via note,
// missing details, undated, past, rehearsals mixed in, equal dates sorted by title.
const events = [
  { id: 1700000000500, type: 'gig', date: '2026-12-12', title: 'Lakehouse Gig', note: 'Cedar Lake Pavilion' },
  { id: 'gig-100', type: 'gig', date: '2026-12-31', title: 'Zebra Night' },
  { id: 'gig-101', type: 'gig', date: '2026-12-31', title: 'Alpha Night', note: 'Ignored Note' },
  { id: 'gig-102', type: 'gig', date: '2026-12-31', title: '' },
  { id: 'gig-past', type: 'gig', date: '2020-01-01', title: 'Old Show' },
  { id: 'gig-undated', type: 'gig', title: 'TBD Show' },
  { id: 'reh-1', type: 'rehearsal', date: '2026-12-20', title: 'Practice' },
  { id: 'gig-100', type: 'gig', date: '2027-05-05', title: 'Duplicate id later' }
];
const gigDetails = {
  'gig-100': { venue: 'Harbor Room', city: 'Port Ellis' },
  'gig-101': { venue: 'Foundry Loft' },
  'gig-102': { city: 'Mill Valley' }
};
const sets = [
  { id: 's1', name: 'Linked', linkedGigId: 'gig-101' },
  { id: 's2', name: 'Linked numeric', linkedGigId: '1700000000500' },
  { id: 's3', name: 'Missing', linkedGigId: 'nope' },
  { id: 's4', name: 'Unlinked' }
];

test('G1 legacy mode matches r968 exactly (labels, lookup, picker order, banner)', () => {
  const sandbox = { events, gigDetails, sets, fmtGigDateForNotif: fmt, Date, String, isNaN };
  vm.runInNewContext(loadR968GigFunctions(), sandbox);
  const store = GIGS.create({ config: null, legacy: { getEvents: () => events, getGigDetails: () => gigDetails } });
  assert.equal(store.mode, 'legacy');

  // Linked label for every setlist.
  for (const sl of sets) {
    const g = sl.linkedGigId ? store.get(sl.linkedGigId) : null;
    const mine = !sl.linkedGigId ? '' : (g ? GIGS.linkedLabel(g, fmt) : 'Linked gig not found');
    assert.equal(mine, sandbox._r633SetlistGigLine(sl), 'linked label for ' + sl.name);
  }
  // Picker: same order, same labels, same values.
  const r968Picker = sandbox._r633GigList().map((g) => {
    const det = gigDetails[String(g.id)] || {};
    return [String(g.id), [g.date || '', g.title || 'Gig', det.venue || g.note || ''].filter(Boolean).join(' · ')];
  });
  const modPicker = GIGS.sortForPicker(store.list()).map((g) => [g.id, GIGS.pickerLabel(g)]);
  assert.deepEqual(modPicker, r968Picker);
  // Banner: same gigs, order and labels.
  const r968Banner = sandbox._r636UpcomingUnlinkedGigs().map((ev) => [String(ev.id), sandbox._r636GigLabel(ev)]);
  const modBanner = GIGS.upcomingUnlinked(store.list(), sets, sandbox._r636TodayKey()).map((g) => [g.id, GIGS.bannerLabel(g)]);
  assert.deepEqual(modBanner, r968Banner);
  // Lookup by id returns the same (first) gig, including numeric ids given as strings.
  for (const id of ['gig-100', '1700000000500', 1700000000500, 'reh-1', 'nope', '']) {
    const r = sandbox._r633GigById(id);
    const m = store.get(id);
    assert.equal(m ? m.event : null, r, 'lookup ' + id);
  }
});

test('G2 band mode never receives or uses the legacy getters', async () => {
  const boom = () => { throw new Error('legacy getter used in band mode'); };
  let listener = null;
  const session = {
    bandId: 'neon-lanterns',
    calendar: { listen: (onChange) => { listener = onChange; return () => {}; } }
  };
  const store = GIGS.create({
    config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } },
    getSession: () => Promise.resolve(session),
    legacy: { getEvents: boom, getGigDetails: boom }
  });
  assert.equal(store.mode, 'band');
  assert.equal(store.status(), 'loading');
  assert.deepEqual(store.list(), []);
  await new Promise((r) => setTimeout(r, 0));
  let changes = 0;
  store.listen(() => { changes++; });
  listener({ rows: [
    { docId: 'gig-100', event: { id: 'gig-100', type: 'gig', date: '2026-12-31', title: 'Band Show' } },
    { docId: 'reh-1', event: { id: 'reh-1', type: 'rehearsal', date: '2026-12-20', title: 'Practice' } }
  ], details: { 'gig-100': { venue: 'Harbor Room' } } });
  assert.equal(store.status(), 'ready');
  assert.equal(changes, 1);
  assert.deepEqual(store.allEvents().map((e) => e.id), ['gig-100', 'reh-1'], 'Home/Calendar get every band event');
  assert.deepEqual(store.list().map((g) => g.id), ['gig-100'], 'gig views are gigs only');
  assert.equal(store.detailsMap()['gig-100'].venue, 'Harbor Room');
  assert.equal(GIGS.linkedLabel(store.get('gig-100'), fmt), 'Band Show · Harbor Room · FMT(2026-12-31)');
});

test('G3 band mode fails closed: no session, wrong band session, or read error', async () => {
  const noSession = GIGS.create({ config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, getSession: () => Promise.reject(Object.assign(new Error('x'), { code: 'not-a-member' })) });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(noSession.status(), 'error');
  assert.deepEqual(noSession.list(), []);

  const wrongBand = GIGS.create({ config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, getSession: () => Promise.resolve({ bandId: 'velvet-static', calendar: { listen: () => () => {} } }) });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(wrongBand.status(), 'error');

  let onErr = null;
  const readFail = GIGS.create({ config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } }, getSession: () => Promise.resolve({ bandId: 'neon-lanterns', calendar: { listen: (_ok, err) => { onErr = err; return () => {}; } } }) });
  await new Promise((r) => setTimeout(r, 0));
  onErr(Object.assign(new Error('denied'), { code: 'permission-denied' }));
  assert.equal(readFail.status(), 'error');
  assert.equal(readFail.get('gig-100'), null);

  const bad = GIGS.create({ config: { setlists: { mode: 'shared' } } });
  assert.equal(bad.status(), 'error');
});

test('G4 dispose stops updates so a previous band cannot repaint the screen', async () => {
  let listener = null;
  let unsubscribed = false;
  const store = GIGS.create({
    config: { setlists: { mode: 'band', bandId: 'neon-lanterns' } },
    getSession: () => Promise.resolve({ bandId: 'neon-lanterns', calendar: { listen: (fn) => { listener = fn; return () => { unsubscribed = true; }; } } })
  });
  await new Promise((r) => setTimeout(r, 0));
  let changes = 0;
  store.listen(() => { changes++; });
  store.dispose();
  assert.equal(unsubscribed, true);
  listener({ rows: [{ docId: 'gig-100', event: { id: 'gig-100', type: 'gig', date: '2026-12-31', title: 'Late show' } }], details: {} });
  assert.equal(changes, 0);
  assert.deepEqual(store.list(), []);
  assert.deepEqual(store.allEvents(), []);
});

test('G5 the setlist header does not say the gig title twice (SETLIST-PILL-NAME)', () => {
  const g = { id: 'g1', title: 'Harbor Night', venue: 'Pier Room', city: 'Bayview', date: '2026-12-31' };
  const f = () => 'Thu, Dec 31';
  assert.equal(GIGS.linkedLabel(g, f, 'Harbor Night'), 'Gig · Pier Room · Bayview · Thu, Dec 31', 'named after the gig');
  assert.equal(GIGS.linkedLabel(g, f, '  harbor NIGHT '), 'Gig · Pier Room · Bayview · Thu, Dec 31', 'trimmed, any case');
  assert.equal(GIGS.linkedLabel(g, f, 'Harbor Night · Thu, Dec 31'), 'Gig · Pier Room · Bayview · Thu, Dec 31', 'an older "<title> · <date>" name');
  assert.equal(GIGS.linkedLabel(g, f, 'Harbor Night set'), 'Harbor Night · Pier Room · Bayview · Thu, Dec 31', 'a different name keeps the title');
  assert.equal(GIGS.linkedLabel(g, f, 'Harbor Night · Fri, Jan 1'), 'Harbor Night · Pier Room · Bayview · Thu, Dec 31', 'another date is another name');
  // SETLIST-SUB-CUT: a gig named after its venue says the venue once.
  const v = { id: 'g2', title: 'Friday at the Pier Room', venue: 'Pier Room', city: 'Bayview', date: '2026-12-31' };
  assert.equal(GIGS.linkedLabel(v, f, 'Pier Set'), 'Friday at the Pier Room · Bayview · Thu, Dec 31', 'the venue in the gig name is not repeated');
  assert.equal(GIGS.linkedLabel(v, f, 'Friday at the Pier Room'), 'Gig · Pier Room · Bayview · Thu, Dec 31', 'named after the gig: the venue stays');
  assert.equal(GIGS.linkedLabel(g, f), 'Harbor Night · Pier Room · Bayview · Thu, Dec 31', 'no name given: unchanged');
  assert.equal(GIGS.linkedLabel({ ...g, title: 'Harbor Night (late)' }, f, 'Harbor Night'), 'Harbor Night (late) · Pier Room · Bayview · Thu, Dec 31', 'the gig renamed: its live title shows again');
  assert.equal(GIGS.linkedLabel({ id: 'g2', title: '', venue: 'Pier Room' }, f, ''), 'Gig · Pier Room', 'untitled gig, unnamed setlist');
});
