// Browser tests: setlist-to-gig workflow on the real Setlists screen.
// Two made-up bands have different shows on the same date with the SAME record id
// (gig-100) inside each band. The shared r968 collections also hold a gig-100 decoy
// so any fallback to the shared list would show up on screen.
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, createUser,
  seed, readDoc, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, newMusicianPage, openSetlists, cardTexts, bannerText, openLinkGig,
  pickerOptions, closeEditor, waitForToast, isSuccess, shot, blockedHosts, assertCleanRun
} from './app-page.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let testEnv, server, r968Server, browser;

// ── Made-up data ──────────────────────────────────────────────────────────
function localDate(daysFromNow) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const SHOW_DATE = localDate(30);      // both bands' gig-100 are on this date
// GIG-DATE-WORDS (content audit, Dec 24): gig pickers and the Needs-a-setlist banner say "Sat, Dec 19", not 2026-12-19.
const words = (iso) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const isoToWords = (t) => String(t).replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (m) => words(m));
const A_SECOND = localDate(45);
const A_THIRD = localDate(60);
const B_SECOND = localDate(50);
const GIG = 'gig-100';
const BAND_A = 'neon-lanterns';
const BAND_B = 'velvet-static';

const shared = {
  events: {
    [GIG]: { id: GIG, type: 'gig', date: SHOW_DATE, title: 'Shared List Show', note: 'Shared Note Venue' },
    'gig-200': { id: 'gig-200', type: 'gig', date: A_SECOND, title: 'Shared Second Show' },
    'gig-past': { id: 'gig-past', type: 'gig', date: localDate(-10), title: 'Shared Past Show' }
  },
  gigdetails: { [GIG]: { venue: 'Shared Hall', city: 'Sharedville' } },
  setlists: {
    'legacy-1': { id: 'legacy-1', name: 'Shared Linked Set', gd: '', songs: [], created: 1, linkedGigId: GIG },
    'legacy-2': { id: 'legacy-2', name: 'Shared Missing Gig Set', gd: '', songs: [], created: 2, linkedGigId: 'nope' },
    'legacy-3': { id: 'legacy-3', name: 'Shared Unlinked Set', gd: '', songs: [], created: 3 }
  }
};
const bandA = {
  events: {
    [GIG]: { id: GIG, type: 'gig', date: SHOW_DATE, title: 'New Year Harbor Bash' },
    'gig-200': { id: 'gig-200', type: 'gig', date: A_SECOND, title: 'Lantern Winter Social' },
    'gig-only-in-a': { id: 'gig-only-in-a', type: 'gig', date: A_THIRD, title: 'Pier Sessions', note: 'Dockside Stage' },
    'reh-1': { id: 'reh-1', type: 'rehearsal', date: SHOW_DATE, title: 'Band A Rehearsal' }
  },
  gigdetails: {
    [GIG]: { venue: 'Harbor Room', city: 'Port Ellis' },
    'gig-200': { venue: 'Foundry Loft', city: 'Port Ellis' }
  },
  setlists: {
    'nl-set-1': { id: 'nl-set-1', name: 'Friday at the Pier', gd: '', songs: [], created: 1700000000000, createdBy: 'nl1' }
  }
};
const bandB = {
  events: {
    [GIG]: { id: GIG, type: 'gig', date: SHOW_DATE, title: 'Copper Hall Countdown' },
    'gig-200': { id: 'gig-200', type: 'gig', date: B_SECOND, title: 'Static Spring Preview' }
  },
  gigdetails: {
    [GIG]: { venue: 'Copper Hall', city: 'Mill Valley' },
    'gig-200': { venue: 'Velvet Room', city: 'Mill Valley' }
  },
  setlists: {
    'vs-set-1': { id: 'vs-set-1', name: 'Spring Showcase', gd: '', songs: [], created: 1700000000000, createdBy: 'vs1' },
    'vs-set-2': { id: 'vs-set-2', name: 'Encore Night', gd: '', songs: [], created: 1700000000001, createdBy: 'vs1', linkedGigId: 'gig-only-in-a' }
  }
};

const A_MARKERS = ['New Year Harbor Bash', 'Harbor Room', 'Port Ellis', 'Lantern Winter Social', 'Pier Sessions', 'Friday at the Pier'];
const B_MARKERS = ['Copper Hall', 'Mill Valley', 'Static Spring Preview', 'Velvet Room', 'Spring Showcase', 'Encore Night'];
const SHARED_MARKERS = ['Shared List Show', 'Shared Hall', 'Sharedville', 'Shared Second Show', 'Shared Linked Set'];

const USERS = {
  a1: { email: 'a1@neon.example.test', memberships: [[BAND_A, 'nl3']] },
  b1: { email: 'b1@velvet.example.test', memberships: [[BAND_B, 'vs2']] },
  both: { email: 'both@example.test', memberships: [[BAND_A, 'nl7'], [BAND_B, 'vs7']] }
};

/** Reset emulators. `links` pre-links band setlists: { 'bands/<id>/setlists/<setId>': gigId }. */
async function resetData(links = {}) {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
  const writes = [];
  const put = (prefix, data) => {
    for (const [col, docs] of Object.entries(data)) {
      for (const [id, doc] of Object.entries(docs)) writes.push([`${prefix}${col}/${id}`, doc]);
    }
  };
  put('', shared);
  put(`bands/${BAND_A}/`, bandA);
  put(`bands/${BAND_B}/`, bandB);
  writes.push([`bands/${BAND_A}`, { bandId: BAND_A, name: 'The Neon Lanterns', ownerUid: 'uid-nl-owner', setlistEdit: 'everyone' }]);
  writes.push([`bands/${BAND_B}`, { bandId: BAND_B, name: 'Velvet Static', ownerUid: 'uid-vs-owner', setlistEdit: 'everyone' }]);
  for (const [docPath, gigId] of Object.entries(links)) {
    const w = writes.find((x) => x[0] === docPath);
    w[1] = { ...w[1], linkedGigId: gigId };
  }
  for (const u of Object.values(USERS)) {
    u.uid = await createUser(u.email);
    for (const [bandId, memberId] of u.memberships) {
      writes.push([`bands/${bandId}/memberships/${u.uid}`, { uid: u.uid, memberId, role: 'member', status: 'active', displayName: 'Test ' + memberId }]);
    }
  }
  await seed(testEnv, writes);
}

const bandQuery = (bandId, user) => `setlists=band&band=${bandId}` + (user ? `&as=${user.email}` : '');
const sharedSnapshot = async () => ({
  events: await listDocs(testEnv, 'events'),
  gigdetails: await listDocs(testEnv, 'gigdetails'),
  setlists: await listDocs(testEnv, 'setlists')
});

async function fmtDate(page, iso) {
  return page.evaluate((d) => fmtGigDateForNotif(d), iso);
}
async function screenText(page) {
  return page.evaluate(() => document.getElementById('sc-sets').innerText);
}
async function waitForBanner(page, text) {
  await page.waitForFunction((t) => {
    const b = document.querySelector('#sll .r636-setlist-gig-prompt');
    return !!b && b.innerText.includes(t);
  }, text, { timeout: 15000 });
}
async function waitForCardLabel(page, setlistName, text) {
  await page.waitForFunction(({ n, t }) => Array.from(document.querySelectorAll('#sll .slc'))
    .some((c) => c.innerText.includes(n) && c.innerText.includes(t)), { n: setlistName, t: text }, { timeout: 15000 });
}
function assertNone(text, markers, label) {
  const hits = markers.filter((m) => text.includes(m));
  assert.deepEqual(hits, [], label + ': ' + JSON.stringify(hits));
}
async function cardFor(page, name) {
  const cards = await cardTexts(page);
  const hit = cards.find((c) => c.startsWith(name));
  assert.ok(hit, `card ${name} in ${JSON.stringify(cards)}`);
  return hit;
}

/**
 * Link `setName` to gig-100 through Setlist actions → Link to Gig, check the three places,
 * then reopen in a new session. Returns the expected linked label.
 */
async function linkAndVerify({ user, bandId, setName, show, ownMarkers, otherMarkers, shotPrefix }) {
  const s = await newMusicianPage(shotPrefix);
  await openSetlists(s.page, bandQuery(bandId, user));
  // 1) Banner: this band's upcoming show with venue and date.
  await waitForBanner(s.page, show.title);
  const banner = await bannerText(s.page);
  // One compact row: "Dec 7 · <show> · Needs setlist · Add setlist" (venue and city in its long label).
  const shortDate = await s.page.evaluate((d) => _ootShortDate(d), SHOW_DATE);
  assert.ok(banner.startsWith(`${shortDate} · ${show.title} · Needs setlist Add setlist`), 'banner: ' + banner);
  assert.equal(await s.page.getAttribute('#sll .oot-needsl .nsl-row .nsl-txt', 'title'), `${words(SHOW_DATE)} · ${show.title} · ${show.venue} · ${show.city}`);
  assertNone(banner + (await screenText(s.page)), [...otherMarkers, ...SHARED_MARKERS, 'Rehearsal'], 'banner/screen before linking');

  // 2) Picker (Link to Gig): only this band's gigs; same id as the other band.
  await openLinkGig(s.page, setName);
  const opts = await pickerOptions(s.page);
  const gigOpt = opts.find((o) => o.value === GIG);
  assert.equal(gigOpt.text, `${show.title} · ${shortDate}`);   // LINKED-GIG-FIT (Dec 27): the name, then the short date
  assertNone(opts.map((o) => o.text).join('|'), [...otherMarkers, ...SHARED_MARKERS, 'Rehearsal'], 'picker');
  await s.page.selectOption('#sl-linked-gig', GIG);
  await waitForToast(s.page, (t) => isSuccess(t) && t.text === 'Setlist linked to gig');
  await shot(s.page, shotPrefix + '-picker-linked');
  await closeEditor(s.page);

  // 3) Linked-gig label on the setlist card; banner no longer lists the linked show.
  const fmt = await fmtDate(s.page, SHOW_DATE);
  // SETLIST-SUB-CUT (Dec 24): a gig named after its venue ("Copper Hall Countdown" at Copper Hall) doesn't say the venue twice.
  const named = show.title.toLowerCase().includes(show.venue.toLowerCase());
  const expectedLabel = [show.title, named ? '' : show.venue, show.city, fmt].filter(Boolean).join(' · ');
  await waitForCardLabel(s.page, setName, expectedLabel);
  assert.ok(!(await bannerText(s.page)).includes(show.title), 'linked show leaves the banner');
  assertNone(await screenText(s.page), [...otherMarkers, ...SHARED_MARKERS], 'screen after linking');
  await shot(s.page, shotPrefix + '-label');
  await s.ctx.close();

  // Reopen in a fresh session: label and picker still show this band's show.
  const r = await newMusicianPage(shotPrefix + '-reopen');
  await openSetlists(r.page, bandQuery(bandId, user));
  await waitForCardLabel(r.page, setName, expectedLabel);
  await openLinkGig(r.page, setName);
  const sel = (await pickerOptions(r.page)).find((o) => o.selected);
  assert.equal(sel.value, GIG);
  assert.equal(sel.text, `${show.title} · ${shortDate}`);
  assertNone(await screenText(r.page), [...otherMarkers, ...SHARED_MARKERS], 'reopened screen');
  await r.ctx.close();
  return expectedLabel;
}

// ── Setup ─────────────────────────────────────────────────────────────────
before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Run via `npm run test:browser` so only local emulators are used.');
  }
  testEnv = await initTestEnv();
  const ports = { projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port };
  server = await startTestAppServer(ports);
  const r968Html = execFileSync('git', ['show', '41a64c9:index.html'], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  r968Server = await startTestAppServer({ ...ports, sourceHtml: r968Html });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});

after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (r968Server) await r968Server.close();
  if (testEnv) await testEnv.cleanup();
  if (blockedHosts.size) console.log('# blocked non-local hosts:', [...blockedHosts].sort().join(', '));
});

// ── Legacy (r968) mode ─────────────────────────────────────────────────────
test('GL1 legacy mode: label, picker, banner and create dialog match the original r968 screen', async () => {
  await resetData();
  const read = async (origin, label, openEditorFn) => {
    const s = await newMusicianPage(label, origin);
    await openSetlists(s.page, '', origin);
    await waitForBanner(s.page, 'Shared Second Show');
    const out = { cards: await cardTexts(s.page), banner: await bannerText(s.page) };
    // Create dialog from the banner's first CREATE button.
    await s.page.locator('#sll .r636-setlist-gig-prompt button', { hasText: 'CREATE' }).first().click();
    out.createOptions = await pickerOptions(s.page, '#r636-setlist-gig');
    out.createName = await s.page.inputValue('#r636-setlist-name');
    await s.page.click('#r636-create-x');
    await openEditorFn(s.page);
    out.picker = await pickerOptions(s.page);
    await s.ctx.close();
    return out;
  };
  const original = await read(r968Server.origin, 'GL1-r968', (p) => p.evaluate(() => opSL('legacy-1')));
  const current = await read(server.origin, 'GL1-now', (p) => openLinkGig(p, 'Shared Linked Set'));
  // Changed on purpose since r968 (SETLIST-PILL-NAME, SETLIST-ONE-PER-GIG): the name offered for a gig's setlist is the
  // gig's title alone (r968 added " · date"), and gig pickers mark a gig another setlist already has.
  const gigShow = current.createOptions.find((o) => o.selected);
  assert.equal(current.createName, original.createName.replace(/ · [^·]+$/, ''), 'the gig title alone: ' + current.createName);
  assert.ok(gigShow && current.createName === gigShow.text.split(' · ')[1], 'named after the chosen gig');
  const unmark = (opts) => opts.map((o) => ({ ...o, text: o.text.replace(/ · has a setlist$/, '') }));
  // CAPS-LEFT (Dec 10): button and caption copy is sentence case ("No gig linked · open to link", the banner's Create).
  // GIG-DATE-WORDS (Dec 24): the gig pickers and the banner name the date in words (r968 showed 2026-12-19).
  const sentence = { cards: original.cards.map((c) => c.replace('NO GIG LINKED · OPEN TO LINK', 'No gig linked · open to link')), banner: isoToWords(original.banner.replace(/ CREATE$/, ' Create')),
    createOptions: original.createOptions.map((o) => ({ ...o, text: isoToWords(o.text) })), picker: original.picker.map((o) => ({ ...o, text: isoToWords(o.text) })) };
  assert.deepEqual({ ...current, createName: undefined, createOptions: unmark(current.createOptions), picker: unmark(current.picker) }, { ...original, ...sentence, createName: undefined });
  assert.ok(original.cards.some((c) => c.includes('Shared List Show · Shared Hall · Sharedville')), JSON.stringify(original.cards));
  assert.ok(original.cards.some((c) => c.startsWith('Shared Missing Gig Set') && c.includes('Linked gig not found')));
});

test('GL2 legacy mode: linking through Link to Gig writes the r968 shape to the shared setlist', async () => {
  await resetData();
  const s = await newMusicianPage('GL2');
  await openSetlists(s.page);
  await openLinkGig(s.page, 'Shared Unlinked Set');
  await s.page.selectOption('#sl-linked-gig', 'gig-200');
  await waitForToast(s.page, (t) => isSuccess(t) && t.text === 'Setlist linked to gig');
  await closeEditor(s.page);
  await waitForCardLabel(s.page, 'Shared Unlinked Set', 'Shared Second Show');
  assert.deepEqual(await readDoc(testEnv, 'setlists/legacy-3'), { ...shared.setlists['legacy-3'], linkedGigId: 'gig-200' });
  await s.ctx.close();
});

// ── Private bands, same gig id, same date ─────────────────────────────────
test('GB1 Band A links a setlist to its gig-100 and sees its own show, venue and date in all three places', async () => {
  await resetData();
  const before = await sharedSnapshot();
  await linkAndVerify({
    user: USERS.a1, bandId: BAND_A, setName: 'Friday at the Pier', shotPrefix: 'gb1-a',
    show: { title: 'New Year Harbor Bash', venue: 'Harbor Room', city: 'Port Ellis' },
    ownMarkers: A_MARKERS, otherMarkers: B_MARKERS
  });
  assert.equal((await readDoc(testEnv, `bands/${BAND_A}/setlists/nl-set-1`)).linkedGigId, GIG);
  assert.deepEqual(await readDoc(testEnv, `bands/${BAND_B}/setlists/vs-set-1`), bandB.setlists['vs-set-1'], 'Band B untouched');
  assert.deepEqual(await sharedSnapshot(), before, 'shared collections untouched');
});

test('GB2 Band B links to its own gig-100 while Band A is linked to gig-100; each band sees only its own show', async () => {
  await resetData({ [`bands/${BAND_A}/setlists/nl-set-1`]: GIG });
  await linkAndVerify({
    user: USERS.b1, bandId: BAND_B, setName: 'Spring Showcase', shotPrefix: 'gb2-b',
    show: { title: 'Copper Hall Countdown', venue: 'Copper Hall', city: 'Mill Valley' },
    ownMarkers: B_MARKERS, otherMarkers: A_MARKERS
  });
  assert.equal((await readDoc(testEnv, `bands/${BAND_B}/setlists/vs-set-1`)).linkedGigId, GIG);
  // Band A, linked to the same record id, still sees its own show.
  const a = await newMusicianPage('GB2-a');
  await openSetlists(a.page, bandQuery(BAND_A, USERS.a1));
  const fmt = await fmtDate(a.page, SHOW_DATE);
  await waitForCardLabel(a.page, 'Friday at the Pier', `New Year Harbor Bash · Harbor Room · Port Ellis · ${fmt}`);
  assertNone(await screenText(a.page), [...B_MARKERS, ...SHARED_MARKERS], 'Band A screen');
  await a.ctx.close();
});

test('GB3 missing gig: a setlist linked to a gig id this band does not have shows "Linked gig not found"', async () => {
  await resetData();
  const s = await newMusicianPage('GB3');
  await openSetlists(s.page, bandQuery(BAND_B, USERS.b1));
  await waitForBanner(s.page, 'Copper Hall Countdown'); // band gigs loaded
  const card = await cardFor(s.page, 'Encore Night');
  assert.ok(card.includes('Linked gig not found'), card);
  assertNone(card, ['Pier Sessions', 'Dockside Stage', ...SHARED_MARKERS], 'missing-gig card');
  await openLinkGig(s.page, 'Encore Night');
  const opts = await pickerOptions(s.page);
  assert.ok(!opts.some((o) => o.value === 'gig-only-in-a'), 'other band\'s gig id not offered');
  assert.deepEqual(opts.map((o) => o.value), ['', 'gig-200', GIG]);
  assertNone(opts.map((o) => o.text).join('|'), [...A_MARKERS, ...SHARED_MARKERS], 'picker');
  await shot(s.page, 'gb3-missing');
  await s.ctx.close();
});

test('GB4 switching bands in the same page never leaves the previous band\'s show on screen', async () => {
  await resetData({ [`bands/${BAND_A}/setlists/nl-set-1`]: GIG, [`bands/${BAND_B}/setlists/vs-set-1`]: GIG });
  const s = await newMusicianPage('GB4');
  await openSetlists(s.page, bandQuery(BAND_A, USERS.both));
  const fmt = await fmtDate(s.page, SHOW_DATE);
  await waitForCardLabel(s.page, 'Friday at the Pier', `New Year Harbor Bash · Harbor Room · Port Ellis · ${fmt}`);
  await openLinkGig(s.page, 'Friday at the Pier'); // editor open with Band A's picker showing

  // Watch the screen every animation frame from the moment of the switch.
  const switchTo = async (bandId, previousMarkers) => s.page.evaluate(({ bandId, markers }) => {
    window.__seen = [];
    const token = (window.__watchToken = (window.__watchToken || 0) + 1);
    const sc = document.getElementById('sc-sets');
    let frames = 0;
    const watch = () => {
      if (window.__watchToken !== token) return; // an earlier watcher stops when a new switch starts
      const text = sc.innerText;
      markers.forEach((m) => { if (text.includes(m) && !window.__seen.includes(m)) window.__seen.push(m); });
      if (++frames < 240) requestAnimationFrame(watch);
    };
    ootSwitchBand(bandId);
    const immediately = sc.innerText;
    requestAnimationFrame(watch);
    return { immediately, pickerGone: !document.querySelector('#se') || getComputedStyle(document.getElementById('se')).display === 'none' };
  }, { bandId, markers: previousMarkers });

  const toB = await switchTo(BAND_B, A_MARKERS);
  assertNone(toB.immediately, A_MARKERS, 'right after switching to Band B');
  assert.ok(toB.pickerGone, 'Band A editor closed on switch');
  await waitForCardLabel(s.page, 'Spring Showcase', `Copper Hall Countdown · Mill Valley · ${fmt}`);
  await waitForBanner(s.page, 'Static Spring Preview');
  await s.page.waitForTimeout(1500);
  assert.deepEqual(await s.page.evaluate(() => window.__seen), [], 'Band A text never appeared after the switch');
  assertNone(await screenText(s.page), [...A_MARKERS, ...SHARED_MARKERS], 'Band B screen');
  await openLinkGig(s.page, 'Spring Showcase');
  assertNone((await pickerOptions(s.page)).map((o) => o.text).join('|'), [...A_MARKERS, ...SHARED_MARKERS], 'Band B picker');
  await shot(s.page, 'gb4-switched-to-b');

  const toA = await switchTo(BAND_A, B_MARKERS);
  assertNone(toA.immediately, B_MARKERS, 'right after switching back to Band A');
  await waitForCardLabel(s.page, 'Friday at the Pier', `New Year Harbor Bash · Harbor Room · Port Ellis · ${fmt}`);
  await s.page.waitForTimeout(1500);
  assert.deepEqual(await s.page.evaluate(() => window.__seen), [], 'Band B text never appeared after switching back');

  // Calendar now reads the same band data: its gig-100 is Band A's show and maps to Band A's setlist.
  const cal = await s.page.evaluate((id) => ({
    gigs: events.filter((e) => e.type === 'gig' && String(e.id) === id).map((e) => e.title),
    setlist: (_r633SetlistForGig(id) || {}).name
  }), GIG);
  assert.deepEqual(cal, { gigs: ['New Year Harbor Bash'], setlist: 'Friday at the Pier' });
  await s.ctx.close();
});

test('GB5 switching accounts in the same browser profile does not carry the previous band\'s show', async () => {
  await resetData({ [`bands/${BAND_A}/setlists/nl-set-1`]: GIG, [`bands/${BAND_B}/setlists/vs-set-1`]: GIG });
  const s = await newMusicianPage('GB5');
  await openSetlists(s.page, bandQuery(BAND_A, USERS.a1));
  const fmt = await fmtDate(s.page, SHOW_DATE);
  await waitForCardLabel(s.page, 'Friday at the Pier', 'New Year Harbor Bash · Harbor Room');
  await s.page.evaluate(() => firebase.auth().signOut());
  await openSetlists(s.page, bandQuery(BAND_B, USERS.b1));
  await waitForCardLabel(s.page, 'Spring Showcase', `Copper Hall Countdown · Mill Valley · ${fmt}`);
  assertNone(await screenText(s.page), [...A_MARKERS, ...SHARED_MARKERS], 'Band B after account switch');
  // Still signed in as the Band B musician, Band A's workspace is refused with no gigs shown.
  await openSetlists(s.page, bandQuery(BAND_A));
  const state = s.page.locator('#sll [data-setlists-state="error"]');
  await state.waitFor({ timeout: 15000 });
  assert.match(await state.innerText(), /not a member/i);
  assertNone(await screenText(s.page), [...A_MARKERS, ...B_MARKERS, ...SHARED_MARKERS], 'refused screen');
  await shot(s.page, 'gb5-refused');
  await s.ctx.close();
});

test('GB6 no production or push-worker traffic, and no page errors', () => {
  assertCleanRun();
});
