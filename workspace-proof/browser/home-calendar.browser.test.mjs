// Browser tests: Home → gig → Calendar → setlist on the real app, against the local
// Firestore + Auth emulators with made-up data.
//
// Two made-up bands have different shows on the same date with the SAME record id
// (gig-100), plus an unlinked gig-200. The shared r968 collections hold decoys with
// the same ids and dates (events, gigdetails, agendas, gigdebriefs, setlists), so any
// shared data reaching a private band — at startup, while loading, after a band
// switch, or through an edit/delete — is caught. A watcher samples the whole page's
// visible text every animation frame from first paint.
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { editFromCard } from './journeys.mjs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, createUser,
  seed, readDoc, waitForDoc, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, newMusicianPage, openLinkGig, pickerOptions, waitForToast, isSuccess,
  shot, blockedHosts, assertCleanRun
} from './app-page.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let testEnv, server, r968Server, browser;

// ── Made-up data ──────────────────────────────────────────────────────────
// Shows on the 10th and 20th of the month after next (always in the future, same month).
const base = new Date();
const showMonth = new Date(base.getFullYear(), base.getMonth() + 2, 1);
const iso = (day) => showMonth.getFullYear() + '-' + String(showMonth.getMonth() + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
const SHOW_DAY = 10;
const SECOND_DAY = 20;
const SHOW_DATE = iso(SHOW_DAY);
const SECOND_DATE = iso(SECOND_DAY);
const homeDate = (d) => { const p = d.split('-'); return parseInt(p[1], 10) + '/' + parseInt(p[2], 10) + '/' + p[0]; };


// Private bands show the next gig on Home's gold pill (twin pills); legacy (r968) mode keeps the Next gig card.
// The Calendar's next-gig pill opens the same gig's day, so the drawer journey starts there in private bands.
const NEXT_GIG_SHOWN = () => { const p = document.querySelector('#oot-twin .oot-pill-gig'); if (p) return p.getAttribute('data-state') !== 'none' && p.innerText.trim().length > 0; const t = document.getElementById('ngc-title'); return !!t && t.innerText.trim().length > 0; };
async function openNextGigDrawer(page) {
  if (await page.locator('#oot-twin .oot-pill-gig').count()) { await page.click('#tb-cal'); await page.click('#cal-next-gig-widget'); }
  else await page.click('#next-gig-countdown');
}
const pillDate = (d) => { const p = d.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
const BAND_A = 'neon-lanterns';
const BAND_B = 'velvet-static';
const GIG = 'gig-100';
const GIG2 = 'gig-200';
const SONG_TITLES = { a: ['Lantern Light', 'Harbor Static'], b: ['Copper Skyline', 'Velvet Hours'], s: ['Paper Comets', 'Slow Tide'] };
const songs = (prefix) => SONG_TITLES[prefix].map((t, i) => ({ id: prefix + (i + 1), t, d: '3:40', k: 'E', n: '', libId: null }));

// r968 shapes: events {id, date, type, title, note: venue}; gigdetails {venue, city, ...}.
const SHOWS = {
  shared: { title: 'Shared List Show', venue: 'Shared Hall', city: 'Sharedville', settime: '7:00 PM', setlist: 'Shared Linked Set' },
  a: { title: 'Neon Harbor Bash', venue: 'Harbor Room', city: 'Port Ellis', settime: '8:00 PM', setlist: 'Pier Set' },
  b: { title: 'Copper Countdown', venue: 'Copper Hall', city: 'Mill Valley', settime: '9:30 PM', setlist: 'Copper Set' }
};
const SECOND = {
  shared: { title: 'Shared Second Show', venue: 'Shared Annex' },
  a: { title: 'Lantern Winter Social', venue: 'Foundry Loft' },
  b: { title: 'Static Spring Preview', venue: 'Velvet Room' }
};
const gigEvent = (id, date, s) => ({ id, date, type: 'gig', title: s.title, note: s.venue });
const gigDet = (s) => ({ venue: s.venue, city: s.city || '', street: '1 Test St', settime: s.settime || '', loadin: '', sc: '', contact: '', notes: '' });

const MARKERS = {
  shared: ['Shared List Show', 'Shared Hall', 'Sharedville', 'Shared Second Show', 'Shared Annex', 'Shared Linked Set', 'Shared agenda', 'Shared Unlinked Set'],
  a: ['Neon Harbor Bash', 'Harbor Room', 'Port Ellis', 'Lantern Winter Social', 'Foundry Loft', 'Pier Set', 'Lantern Light'],
  b: ['Copper Countdown', 'Copper Hall', 'Mill Valley', 'Static Spring Preview', 'Velvet Room', 'Copper Set', 'Copper Skyline']
};

const USERS = {
  a1: { email: 'a1@neon.example.test', memberships: [[BAND_A, 'nl3']] },
  b1: { email: 'b1@velvet.example.test', memberships: [[BAND_B, 'vs2']] },
  both: { email: 'both@example.test', memberships: [[BAND_A, 'nl7'], [BAND_B, 'vs7']] }
};

function seedWrites() {
  const w = [];
  // Shared r968 decoys with the same ids and dates.
  w.push([`events/${GIG}`, gigEvent(GIG, SHOW_DATE, SHOWS.shared)]);
  w.push([`gigdetails/${GIG}`, gigDet(SHOWS.shared)]);
  w.push([`events/${GIG2}`, gigEvent(GIG2, SECOND_DATE, SECOND.shared)]);
  w.push([`gigdetails/${GIG2}`, gigDet(SECOND.shared)]);
  w.push([`agendas/${GIG2}`, { notes: 'Shared agenda', songs: [] }]);
  w.push([`gigdebriefs/${GIG2}`, { vibe: 'shared' }]);
  w.push(['setlists/shared-1', { id: 'shared-1', name: SHOWS.shared.setlist, gd: '', songs: songs('s'), created: 1, linkedGigId: GIG }]);
  w.push(['setlists/shared-2', { id: 'shared-2', name: 'Shared Unlinked Set', gd: '', songs: [], created: 2 }]);
  for (const [bandId, key, name, owner] of [[BAND_A, 'a', 'The Neon Lanterns', 'uid-nl-owner'], [BAND_B, 'b', 'Velvet Static', 'uid-vs-owner']]) {
    const p = `bands/${bandId}`;
    w.push([p, { bandId, name, ownerUid: owner, setlistEdit: 'everyone' }]);
    w.push([`${p}/events/${GIG}`, gigEvent(GIG, SHOW_DATE, SHOWS[key])]);
    w.push([`${p}/gigdetails/${GIG}`, gigDet(SHOWS[key])]);
    w.push([`${p}/events/${GIG2}`, gigEvent(GIG2, SECOND_DATE, SECOND[key])]);
    w.push([`${p}/gigdetails/${GIG2}`, gigDet(SECOND[key])]);
    w.push([`${p}/setlists/${key}-set`, { id: `${key}-set`, name: SHOWS[key].setlist, gd: '', songs: songs(key), created: 10, createdBy: key + '0', linkedGigId: GIG }]);
  }
  // Empty setlists for the message checks.
  w.push([`bands/${BAND_A}/setlists/a-empty`, { id: 'a-empty', name: 'Empty Unlinked', gd: '', songs: [], created: 20, createdBy: 'a0' }]);
  w.push([`bands/${BAND_A}/setlists/a-missing`, { id: 'a-missing', name: 'Lost Link Set', gd: '', songs: [], created: 21, createdBy: 'a0', linkedGigId: 'gig-gone' }]);
  return w;
}

async function resetData() {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
  const w = seedWrites();
  for (const u of Object.values(USERS)) {
    u.uid = await createUser(u.email);
    for (const [bandId, memberId] of u.memberships) {
      w.push([`bands/${bandId}/memberships/${u.uid}`, { uid: u.uid, memberId, role: 'member', status: 'active', displayName: 'Test ' + memberId }]);
    }
  }
  await seed(testEnv, w);
}

const SHARED_PATHS = ['events', 'gigdetails', 'agendas', 'gigdebriefs', 'setlists'];
async function sharedSnapshot() {
  const out = {};
  for (const c of SHARED_PATHS) out[c] = await listDocs(testEnv, c);
  return out;
}
async function bandSnapshot(bandId) {
  const out = {};
  for (const c of ['events', 'gigdetails', 'setlists']) out[c] = await listDocs(testEnv, `bands/${bandId}/${c}`);
  return out;
}

// ── Page helpers ──────────────────────────────────────────────────────────
const bandQuery = (bandId, user) => `setlists=band&band=${bandId}` + (user ? `&as=${user.email}` : '');

/** Starts a page that records any forbidden text from first paint, every frame. */
async function startPage(label, forbidden, origin) {
  const s = await newMusicianPage(label, origin);
  await s.page.addInitScript((markers) => {
    window.__forbiddenSeen = [];
    window.__forbiddenMarkers = markers;
    const tick = () => {
      try {
        const text = document.body ? document.body.innerText : '';
        (window.__forbiddenMarkers || []).forEach((m) => {
          if (text.includes(m) && !window.__forbiddenSeen.includes(m)) window.__forbiddenSeen.push(m);
        });
      } catch (e) {}
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, forbidden);
  return s;
}
async function setForbidden(page, markers) {
  await page.evaluate((m) => { window.__forbiddenSeen = []; window.__forbiddenMarkers = m; }, markers);
}
async function forbiddenSeen(page) {
  return page.evaluate(() => window.__forbiddenSeen.slice());
}

async function openApp(page, query, origin) {
  await page.goto(origin + '/' + (query ? '?' + query : ''));
  await page.waitForSelector('#tb-home', { state: 'visible' });
  await page.waitForTimeout(2500); // initApp settles on Home
}

async function visibleText(page, selector) {
  return page.evaluate((sel) => { const el = document.querySelector(sel); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; }, selector);
}

async function clickDay(page, day) {
  const cell = page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first();
  await cell.click();
  await page.waitForTimeout(250);
  if (!(await page.locator('#cal-drawer .cal-event-detail-card').count())) { await cell.click(); }
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
}

/**
 * The musician journey on the real screens. Returns the texts seen at each step.
 *   Home next-gig card → tap → Calendar Event Details drawer → gig detail view →
 *   month grid day → drawer → Setlist button → Setlists card.
 */
async function journey(page, show) {
  const out = {};
  // Home
  await page.click('#tb-home');
  await page.waitForFunction(NEXT_GIG_SHOWN, null, { timeout: 15000 });
  out.home = (await page.locator('#oot-twin .oot-pill-gig').count()) ? await visibleText(page, '#oot-twin .oot-pill-gig') : await visibleText(page, '#ngc-title');
  // Open the gig's day (private bands: from the Calendar's next-gig pill; legacy: Home's card)
  await openNextGigDrawer(page);
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  out.drawerFromHome = await visibleText(page, '#cal-drawer');
  out.band = await page.evaluate(() => typeof _ootIsBandMode === 'function' && _ootIsBandMode());
  out.headerWidget = await visibleText(page, '#cal-next-gig-widget');
  // Gig detail view
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title', { state: 'visible' });
  out.detail = await visibleText(page, '#gig-detail-modal #gd-body');
  await page.click('#gig-detail-modal .moh button[onclick*="gig-detail-modal"]');
  await page.waitForSelector('#gig-detail-modal.on', { state: 'detached' }).catch(() => {});
  // Find it on the Calendar month grid
  out.cellHasMarker = await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + SHOW_DAY + '$') }) }).first().locator('.cal-marker').count() > 0;
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await clickDay(page, SHOW_DAY);
  out.drawerFromGrid = await visibleText(page, '#cal-drawer');
  // Open its setlist from the gig card
  const pill = page.locator('#cal-drawer .r633-setlist-pill').first();
  out.pill = (await pill.innerText()).replace(/\s+/g, ' ').trim();
  out.pillName = await pill.getAttribute('aria-label');
  await pill.click();
  await page.waitForFunction((name) => {
    const sc = document.getElementById('sc-sets');
    return sc && sc.classList.contains('on') && Array.from(document.querySelectorAll('#sll .slc')).some((c) => c.innerText.includes(name));
  }, show.setlist, { timeout: 15000 });
  await page.waitForTimeout(300);
  out.setlistCard = (await page.locator('#sll .slc', { hasText: show.setlist }).first().innerText()).replace(/\s+/g, ' ').trim();
  out.setlistsScreen = await visibleText(page, '#sc-sets');
  return out;
}

function assertJourney(out, show, setSongs, fmt, otherMarkers, { r968 = false } = {}) {
  assert.ok(out.home.includes(show.title.split(' ').slice(0, 4).join(' ')) && out.home.includes(out.band ? pillDate(SHOW_DATE) : homeDate(SHOW_DATE)), 'Home card: ' + out.home);
  assert.ok(out.drawerFromHome.includes(show.title) && out.drawerFromHome.includes(show.venue) && out.drawerFromHome.includes((out.band ? 'Show ' : 'Set ') + show.settime), 'drawer from Home: ' + out.drawerFromHome);
  // Private bands: the show's name and "Next gig" (a shortcut to it); legacy r968 keeps its venue and time.
  assert.ok(out.band ? /^Next gig\s+[A-Z][a-z]{2} \d{1,2}$/.test(String(out.headerWidget).trim()) : (out.headerWidget.includes(show.venue) && out.headerWidget.includes(show.settime)), 'Calendar next-gig widget: ' + out.headerWidget);
  assert.ok(out.detail.includes(show.title) && out.detail.includes(show.venue) && out.detail.includes(show.city) && out.detail.includes(fmt), 'detail view: ' + out.detail);
  assert.ok(out.cellHasMarker, 'month grid shows a gig marker on the show date');
  assert.ok(out.drawerFromGrid.includes(show.title) && out.drawerFromGrid.includes(show.venue), 'drawer from grid: ' + out.drawerFromGrid);
  if (r968) assert.ok(out.pill.includes(show.setlist), 'r968 setlist button: ' + out.pill);
  else {
    // SETLIST-PILL-NAME: the button says what it does; the setlist's name is its accessible name and tooltip.
    assert.match(out.pill, /View setlist$/, 'setlist button: ' + out.pill);
    assert.equal(out.pillName, 'View setlist: ' + show.setlist, 'its name is the button\'s accessible name');
  }
  assert.ok(out.setlistCard.includes(`${show.title} · ${show.venue} · ${show.city} · ${fmt}`), 'setlist card: ' + out.setlistCard);
  assert.ok(setSongs.every((t) => out.setlistsScreen.includes(t)), 'expanded setlist songs: ' + out.setlistsScreen);
  const all = Object.values(out).filter((v) => typeof v === 'string').join(' | ');
  const hits = otherMarkers.filter((m) => all.includes(m));
  assert.deepEqual(hits, [], 'other band / shared text in journey');
}

async function fmtDate(page, d) { return page.evaluate((x) => fmtGigDateForNotif(x), d); }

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

// ── Private bands ─────────────────────────────────────────────────────────
for (const [key, user, bandId, otherKey] of [['a', 'a1', BAND_A, 'b'], ['b', 'b1', BAND_B, 'a']]) {
  test(`HC${key === 'a' ? 1 : 2} Band ${key.toUpperCase()}: Home → gig → Calendar → setlist shows only this band's show, venue and setlist`, async () => {
    await resetData();
    const before = await sharedSnapshot();
    const forbidden = [...MARKERS.shared, ...MARKERS[otherKey]];
    const s = await startPage('HC-' + key, forbidden, server.origin);
    await openApp(s.page, bandQuery(bandId, USERS[user]), server.origin);
    const fmt = await fmtDate(s.page, SHOW_DATE);
    const out = await journey(s.page, SHOWS[key]);
    assertJourney(out, SHOWS[key], songs(key).map((x) => x.t), fmt, forbidden);
    await shot(s.page, `hc-${key}-setlist`);
    assert.deepEqual(await forbiddenSeen(s.page), [], 'shared/other-band text never appeared from startup to the end');
    assert.deepEqual(await sharedSnapshot(), before, 'shared data unchanged');
    await s.ctx.close();
  });
}

test('HC3 switching bands in the same page: both journeys show the right band, nothing lingers', async () => {
  await resetData();
  const s = await startPage('HC3', [...MARKERS.shared, ...MARKERS.b], server.origin);
  await openApp(s.page, bandQuery(BAND_A, USERS.both), server.origin);
  const fmt = await fmtDate(s.page, SHOW_DATE);
  assertJourney(await journey(s.page, SHOWS.a), SHOWS.a, songs('a').map((x) => x.t), fmt, [...MARKERS.shared, ...MARKERS.b]);
  assert.deepEqual(await forbiddenSeen(s.page), [], 'Band A phase');

  // Switch from the Setlists screen (Band A content on screen) to Band B.
  await s.page.click('#tb-home'); await s.page.waitForSelector('#sc-home.on');
  // Switch and re-arm the watcher in one step (no frame can render in between).
  const immediately = await s.page.evaluate((m) => { ootSwitchBand('velvet-static'); window.__forbiddenSeen = []; window.__forbiddenMarkers = m; return document.body.innerText; }, [...MARKERS.shared, ...MARKERS.a]);
  assert.deepEqual(MARKERS.a.filter((m) => immediately.includes(m)), [], 'right after the switch');
  assertJourney(await journey(s.page, SHOWS.b), SHOWS.b, songs('b').map((x) => x.t), fmt, [...MARKERS.shared, ...MARKERS.a]);
  assert.deepEqual(await forbiddenSeen(s.page), [], 'Band A text never appeared after switching to B');
  await shot(s.page, 'hc3-after-switch-b');

  // And back to Band A, switching while the Calendar drawer for Band B is open.
  await s.page.click('#tb-home'); await s.page.waitForSelector('#sc-home.on');
  await openNextGigDrawer(s.page);
  await s.page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  const back = await s.page.evaluate((m) => { ootSwitchBand('neon-lanterns'); window.__forbiddenSeen = []; window.__forbiddenMarkers = m; return document.body.innerText; }, [...MARKERS.shared, ...MARKERS.b]);
  assert.deepEqual(MARKERS.b.filter((m) => back.includes(m)), [], 'right after switching back');
  assertJourney(await journey(s.page, SHOWS.a), SHOWS.a, songs('a').map((x) => x.t), fmt, [...MARKERS.shared, ...MARKERS.b]);
  assert.deepEqual(await forbiddenSeen(s.page), [], 'Band B text never appeared after switching back');
  await s.ctx.close();
});

test('HC4 unlinked gig: Calendar offers Add setlist and creates a band setlist linked to this band\'s gig', async () => {
  await resetData();
  const before = await sharedSnapshot();
  // Add setlist on a gig is the bandleader's (Calendar Option A): b1 is an admin here.
  await seed(testEnv, [[`bands/${BAND_B}/memberships/${USERS.b1.uid}`, { uid: USERS.b1.uid, memberId: 'vs2', role: 'admin', status: 'active', displayName: 'Test vs2' }]]);
  const s = await startPage('HC4', [...MARKERS.shared, ...MARKERS.a], server.origin);
  await openApp(s.page, bandQuery(BAND_B, USERS.b1), server.origin);
  await s.page.click('#tb-home');
  await s.page.waitForFunction(NEXT_GIG_SHOWN, null, { timeout: 15000 });
  await openNextGigDrawer(s.page); // opens Calendar on the show month
  await s.page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await s.page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await clickDay(s.page, SECOND_DAY);
  const drawer = await visibleText(s.page, '#cal-drawer');
  assert.ok(drawer.includes(SECOND.b.title) && drawer.includes(SECOND.b.venue), drawer);
  const pill = s.page.locator('#cal-drawer .r633-setlist-pill').first();
  assert.match(await pill.innerText(), /Add setlist/);
  await pill.click();
  await s.page.waitForSelector('#app-prompt.on, #app-prompt[style*="flex"]', { timeout: 5000 }).catch(() => {});
  const defaultName = await s.page.inputValue('#app-prompt-input');
  assert.equal(defaultName, SECOND.b.title, 'prompt default name is this band\'s gig title alone (no date): ' + defaultName);
  await s.page.click('#app-prompt-ok');
  await waitForToast(s.page, (t) => isSuccess(t) && t.text === 'Linked setlist created');
  const fmt = await fmtDate(s.page, SECOND_DATE);
  const label = `Gig · ${SECOND.b.venue} · ${fmt}`; // named after the gig, so the title is not said twice; second shows have no city
  await s.page.waitForFunction((l) => Array.from(document.querySelectorAll('#sll .slc')).some((c) => c.innerText.includes(l)), label, { timeout: 15000 });
  const cards = await s.page.$$eval('#sll .slc', (cs) => cs.map((c) => c.innerText.replace(/\s+/g, ' ')));
  assert.ok(cards.some((c) => c.includes(defaultName) && c.includes(label)), JSON.stringify(cards));
  const created = Object.values(await listDocs(testEnv, `bands/${BAND_B}/setlists`)).find((x) => x.name === defaultName);
  assert.equal(created.linkedGigId, GIG2);
  // Empty linked setlist: the message names the link; picker help says what Calendar opens.
  await openLinkGig(s.page, defaultName);
  const emptyPanel = await visibleText(s.page, '.r639-empty-setlist-actions');
  assert.match(emptyPanel, /This setlist is linked to the gig\./);
  assert.match(await visibleText(s.page, '.r633-linked-gig-wrap'), /On Calendar, this gig’s card shows a Setlist button that opens this setlist here in Setlists\./);
  await shot(s.page, 'hc4-linked-empty');
  assert.deepEqual(await forbiddenSeen(s.page), []);
  assert.deepEqual(await sharedSnapshot(), before, 'shared data unchanged');
  await s.ctx.close();
});

test('HC5 empty setlist messages: unlinked says nothing about a gig; a missing gig says so', async () => {
  await resetData();
  const s = await startPage('HC5', [...MARKERS.shared, ...MARKERS.b], server.origin);
  await openApp(s.page, bandQuery(BAND_A, USERS.a1), server.origin);
  await s.page.click('#tb-sets');
  await s.page.waitForSelector('#sll .slc');
  await openLinkGig(s.page, 'Empty Unlinked');
  const unlinked = await visibleText(s.page, '.r639-empty-setlist-actions');
  assert.ok(!/linked/i.test(unlinked), unlinked);
  assert.match(unlinked, /^Ready to build this setlist Add songs now/);
  await s.page.click('.setlist-edit-x-r886');
  await s.page.click('.setlist-back-pill-r888'); // collapse the expanded card back to the list
  await openLinkGig(s.page, 'Lost Link Set');
  assert.match(await visibleText(s.page, '.r639-empty-setlist-actions'), /This setlist’s linked gig could not be found\./);
  await s.ctx.close();
});

test('HC6 edit and delete from the gig views write only to the band, never to the shared gig with the same id', async () => {
  await resetData();
  // Owners and admins edit and delete gigs (Calendar Option A; the rules agree).
  await seed(testEnv, [[`bands/${BAND_A}/memberships/${USERS.a1.uid}`, { uid: USERS.a1.uid, memberId: 'nl3', role: 'admin', status: 'active', displayName: 'Test nl3' }]]);
  const sharedBefore = await sharedSnapshot();
  const bBefore = await bandSnapshot(BAND_B);
  const s = await startPage('HC6', [...MARKERS.shared, ...MARKERS.b], server.origin);
  await openApp(s.page, bandQuery(BAND_A, USERS.a1), server.origin);
  await s.page.click('#tb-home');
  await s.page.waitForFunction(NEXT_GIG_SHOWN, null, { timeout: 15000 });
  // Edit gig-100: Home → its details → ✎ Edit gig → Save.
  await openNextGigDrawer(s.page);
  await s.page.waitForSelector('#cal-drawer .cal-ev-kebab');
  await editFromCard(s.page);
  await s.page.waitForSelector('#gig-detail-modal.on #gd-name');
  await s.page.fill('#gd-name', 'Neon Harbor Encore');
  await s.page.click('#r366-gig-save');
  await s.page.waitForFunction(() => /Neon Harbor Encore/.test(((document.querySelector('#oot-twin .oot-pill-gig') || document.getElementById('ngc-title')) || {}).textContent || ''), null, { timeout: 15000 });
  assert.equal((await waitForDoc(testEnv, `bands/${BAND_A}/events/${GIG}`, (d) => d && d.title === 'Neon Harbor Encore')).title, 'Neon Harbor Encore');
  assert.equal((await readDoc(testEnv, `bands/${BAND_A}/gigdetails/${GIG}`)).venue, SHOWS.a.venue);
  // Delete gig-200: its ⋮ → Delete gig… → named confirmation.
  await s.page.click('#tb-cal'); await s.page.waitForSelector('#sc-cal.on');
  await s.page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await clickDay(s.page, SECOND_DAY);
  assert.ok((await visibleText(s.page, '#cal-drawer')).includes(SECOND.a.title));
  await s.page.locator('#cal-drawer .cal-event-detail-card', { hasText: SECOND.a.title }).locator('.cal-ev-kebab').click();
  await s.page.click('.cal-ev-menu .cal-ev-delete');
  await s.page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await s.page.innerText('#app-confirm-card'), new RegExp('Delete ' + SECOND.a.title + '\\?'));
  await s.page.click('#app-confirm-ok');
  await waitForToast(s.page, (t) => isSuccess(t) && t.text === SECOND.a.title + ' deleted');
  await s.page.waitForTimeout(800);
  assert.equal(await readDoc(testEnv, `bands/${BAND_A}/events/${GIG2}`), null, 'band gig deleted');
  assert.equal(await readDoc(testEnv, `bands/${BAND_A}/gigdetails/${GIG2}`), null, 'band gig details deleted');
  assert.deepEqual(await sharedSnapshot(), sharedBefore, 'shared events/gigdetails/agendas/gigdebriefs/setlists with the same ids untouched');
  assert.deepEqual(await bandSnapshot(BAND_B), bBefore, 'Band B untouched');
  assert.deepEqual(await forbiddenSeen(s.page), []);
  await shot(s.page, 'hc6-after-delete');
  await s.ctx.close();
});

// ── Legacy (r968) mode ─────────────────────────────────────────────────────
test('HL1 legacy mode: the same journey shows the shared show and matches the original r968 screens', async () => {
  await resetData();
  const run = async (origin, label) => {
    const s = await startPage(label, [...MARKERS.a, ...MARKERS.b], origin);
    await openApp(s.page, '', origin);
    const fmt = await fmtDate(s.page, SHOW_DATE);
    const out = await journey(s.page, SHOWS.shared);
    assertJourney(out, SHOWS.shared, songs('s').map((x) => x.t), fmt, [...MARKERS.a, ...MARKERS.b], { r968: origin === r968Server.origin });
    assert.deepEqual(await forbiddenSeen(s.page), [], 'no band data in legacy mode');
    await s.ctx.close();
    return out;
  };
  const original = await run(r968Server.origin, 'HL1-r968');
  const current = await run(server.origin, 'HL1-now');
  // The same records and words. The current build draws its sheets in the Stage Blue look (css/oot-sheets.css): an
  // empty detail reads "Not set" instead of "—", and button copy the app writes in capitals is drawn in sentence case.
  // The setlist button now reads "View setlist" (its name moved to the accessible name: SETLIST-PILL-NAME), checked above.
  // On the drawer text, the current button's words are read as r968's (the setlist's name).
  // The tab headers' ✦ rule is gone (MENU-CONSISTENCY: no r968 decorations), so r968's ✦ is left out of the comparison.
  // The Setlists header's count lost its leading dash on purpose (HERO-COUNT-DASH: "2 setlists", not "— 2 setlists"),
  // so r968's "PERFORMANCE RUNS — 2 SETLISTS" is read without that dash.
  const same = (o, pillWords) => JSON.parse(JSON.stringify({ ...o, pill: undefined, pillName: undefined }), (k, v) => (typeof v === 'string' ? (pillWords ? v.replace(pillWords, SHOWS.shared.setlist) : v).replace(/Not set/g, '—').replace(/ ✦/g, '').toUpperCase().replace(/PERFORMANCE RUNS — /g, 'PERFORMANCE RUNS ') : v));
  assert.deepEqual(same(current, /View setlist/g), same(original));
});

test('HL2 legacy mode: unlinked gig and the corrected messages', async () => {
  await resetData();
  const s = await startPage('HL2', [...MARKERS.a, ...MARKERS.b], server.origin);
  await openApp(s.page, '', server.origin);
  await s.page.click('#tb-home');
  await openNextGigDrawer(s.page);
  await s.page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await s.page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await clickDay(s.page, SECOND_DAY);
  assert.match(await s.page.locator('#cal-drawer .r633-setlist-pill').first().innerText(), /Add setlist/);
  await s.page.click('#tb-sets'); await s.page.waitForSelector('#sc-sets.on');
  await openLinkGig(s.page, 'Shared Unlinked Set');
  assert.ok(!/linked/i.test(await visibleText(s.page, '.r639-empty-setlist-actions')));
  assert.match(await visibleText(s.page, '.r633-linked-gig-wrap'), /On Calendar, this gig’s card shows a Setlist button/);
  await s.ctx.close();
});

test('HC6b a musician gets no Edit or Delete on a gig (Calendar card, its ⋮, or its details view) and nothing changes anywhere', async () => {
  await resetData();
  const sharedBefore = await sharedSnapshot();
  const bandBefore = await bandSnapshot(BAND_B);
  const s = await startPage('HC6b', [...MARKERS.shared, ...MARKERS.a], server.origin);
  await openApp(s.page, bandQuery(BAND_B, USERS.b1), server.origin);
  await s.page.click('#tb-home');
  await s.page.waitForFunction(NEXT_GIG_SHOWN, null, { timeout: 15000 });
  await openNextGigDrawer(s.page);
  await s.page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await s.page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await clickDay(s.page, SECOND_DAY);
  const card = s.page.locator('#cal-drawer .cal-event-detail-card', { hasText: SECOND.b.title });
  assert.equal(await card.locator('.cal-ev-edit, button[aria-label="Delete event"]').count(), 0, 'no Edit or Delete on the card');
  await card.locator('.cal-ev-kebab').click();
  await s.page.waitForSelector('.cal-ev-menu');
  assert.deepEqual(await s.page.$$eval('.cal-ev-menu .cal-ev-item .songs-sheet-btn-label', (els) => els.map((e) => e.innerText.trim())), ['Share gig'], 'the ⋮ only shares');
  await s.page.keyboard.press('Escape');
  await s.page.mouse.click(5, 300);   // a tap outside closes the menu
  await card.locator('.cal-event-title').click();
  await s.page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  // Its details ⋮ holds Share gig only: no Edit, no Delete for a musician.
  await s.page.click('#gig-detail-modal button[aria-label="Gig options"]');
  assert.deepEqual(await s.page.$$eval('#detail-action-sheet .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim())), ['Share gig', 'Open show view', 'Print gig sheet', 'Note for next time here', 'Download calendar file'], 'its details ⋮: no Edit/Delete (Share and the occasional gig actions only)');
  await s.page.click('#detail-action-sheet .songs-sheet-x');
  await s.page.waitForTimeout(800);
  assert.deepEqual(await bandSnapshot(BAND_B), bandBefore, 'band gig unchanged');
  assert.deepEqual(await sharedSnapshot(), sharedBefore, 'shared data untouched');
  await shot(s.page, 'hc6b-musician-no-edit');
  await s.ctx.close();
});

test('HC7 no production or push-worker traffic, and no page errors', () => {
  assertCleanRun();
});
