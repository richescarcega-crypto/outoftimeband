// Browser tests: Home on the day of a gig (Option A — the Next gig card becomes Tonight in the same spot).
// Galaxy width with Chrome's address bar (412 × 770), the original Out of Time logo and catchphrase, the
// six-person photo, November Party at Load-in 5:30 · Sound check 6:45 · Show 7:30 PM. Local emulators,
// fictional bands and events; everything is set up through the screens.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - the band is designated as Out of Time's by ID the way the staging build does (window.OOT_R968_BAND_IDS);
//   - Dana's phone runs on a controlled clock (Playwright clock) to cross midnight; leaving and returning to
//     the app are dispatched in the page (headless Chromium never hides a page);
//   - the phone's Back button is Playwright's page.goBack();
//   - the photo's left and right end bars are found by reading a screenshot's pixels in the page.
//
// Screenshots: OOT_WRITE_TONIGHT_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/hometonight/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, editFromCard, supportBandId, mediaMenuItem, mediaPick, mediaFill, editorReady } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_TONIGHT_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'hometonight') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-tonight-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/** Home (twin pills): how often a title shows, the gold pill's lines and box, clipping, the photo's box, other bands' lines. */
const home = (page, title) => page.evaluate((t) => {
  const vis = (e) => { if (!e) return false; const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && b.height > 0 && b.width > 0; };
  const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
  const sc = document.getElementById('sc-home');
  const leaves = Array.from(sc.querySelectorAll('*')).filter((e) => vis(e) && Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.includes(t)));
  const g = document.querySelector('#oot-twin .oot-pill-gig');
  const q = (c) => { const e = g && g.querySelector(c); return e ? e.innerText : ''; };
  return {
    count: leaves.length,
    tonight: /^TONIGHT/.test(q('.op-k')), state: g && g.getAttribute('data-state'),
    kicker: q('.op-k'), title: q('.op-m'), sub: q('.op-s'), extra: q('.op-x'),
    clipped: g ? Array.from(g.querySelectorAll('span')).filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className) : ['no pill'],
    card: box(document.getElementById('oot-twin')), photo: box(document.getElementById('home-social-row')),
    photoFit: (document.getElementById('oot-home-photo') || {}).getAttribute ? document.getElementById('oot-home-photo').getAttribute('data-fit') : null,
    oldTonightCard: !!document.getElementById('oot-tonight') || (document.getElementById('next-gig-countdown') && getComputedStyle(document.getElementById('next-gig-countdown')).display !== 'none'),
    other: Array.from(document.querySelectorAll('#oot-tonight-other .tn-other')).map((b) => b.innerText.replace(/\s+/g, ' ').trim()),
  };
}, title);
/** The photo slot's pixels: are the fixture's left-end (yellow) and right-end (cyan) bars on screen? */
async function ends(page) {
  const b = await page.locator('#oot-home-photo').boundingBox();
  const png = await page.screenshot({ clip: { x: b.x, y: b.y, width: b.width, height: b.height } });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    let yellow = false, cyan = false;
    for (const f of [0.35, 0.5, 0.65]) {
      const row = x.getImageData(0, Math.floor(img.height * f), img.width, 1).data;
      for (let i = 0; i < img.width; i++) { const r = row[i * 4], g = row[i * 4 + 1], bl = row[i * 4 + 2]; if (r > 200 && g > 200 && bl < 90) yellow = true; if (r < 90 && g > 200 && bl > 200) cyan = true; }
    }
    return { yellow, cyan };
  }, png.toString('base64'));
}
/** Through the screens: designate the band (as the staging build does), the original logo, the six-person photo. */
async function brand(page, fit) {
  await J.openTab(page, 'home', '#oot-home-logo');
  const id = await supportBandId(page);   // BAND-ID-SUPPORT: Home ⋮ → App version & updates → Support details
  await page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, id);
  await page.reload(); await page.waitForSelector('#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add');
  await mediaMenuItem(page, '.med-oot-original');   // Change photo → Out of Time's original logo
  await page.waitForSelector('#oot-media[data-ready]:not([data-asset]) .med-save:not([disabled])');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.click('#oot-home-photo .oot-home-photo-add');
  await mediaPick(page, path.join(FIX, 'group-six-landscape.jpg'));   // opens whole (PHOTO-ZOOM-FROM-WHOLE)
  if (!fit) await mediaFill(page);
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  return id;
}
async function editGigDate(page, from, toKey) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  const now = new Date(); const months = (from.getFullYear() - now.getFullYear()) * 12 + from.getMonth() - now.getMonth();
  await J.toMonth(page, months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + from.getDate() + '$') }) }).first().click();
  await editFromCard(page, page.locator('#cal-drawer .cal-event-detail-card', { hasText: 'November Party' }));
  await page.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(page);
  await page.fill('#gd-date', toKey);
  await page.click('#r366-gig-save');
  // The review before saving: this test checks Home, so it saves without telling anyone (GF1 covers telling).
  await page.click('#oot-edit-review .er-quiet');
  await waitForToast(page, (t) => /^Moved to /.test(t.text));
}

test('HT1 the night before → midnight with Home open → Tonight in place: once, Load-in · Sound check · Show 7:30 PM, nothing blank or cut off, photo unchanged; the countdown aims at 7:30 (not 8); reopening after midnight; rescheduling updates Home live; no show time = TBD; Show the whole photo kept', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HT1-rich', [], null, CTX);
  const dana = await J.phone('HT1-dana', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
  await brand(rich.page, false);
  const today = new Date(); const tomorrow = new Date(); tomorrow.setDate(today.getDate() + 1);
  const mt = tomorrow.getMonth() !== today.getMonth() ? 1 : 0;
  await J.addGig(rich.page, { months: mt, day: tomorrow.getDate(), name: 'November Party', venue: 'Fictional Ballroom', loadin: '5:30', sc: '6:45', settime: '7:30' });
  await J.openTab(rich.page, 'sets', '#setlists-menu-btn');
  await rich.page.click('#setlists-menu-btn');
  await rich.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await rich.page.fill('#r636-setlist-name', 'Party Set');
  const opt = await rich.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /November Party/.test(x[1])));
  await rich.page.selectOption('#r636-setlist-gig', opt[0]);
  await rich.page.click('#r636-create-save');
  await rich.page.waitForFunction(() => /Party Set/.test((document.getElementById('sll') || {}).textContent || ''), null, { timeout: 15000 });
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'OOT Staging Band');
  // Dana's phone: Home open from 11:57 PM the night before.
  const t0 = new Date(today); t0.setHours(23, 57, 0, 0);
  await dana.page.clock.install({ time: t0 });
  await dana.page.reload(); await J.homeShows(dana.page, 'OOT Staging Band').catch(() => {});
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.waitForFunction(() => /November Party/.test((document.querySelector('#oot-twin .oot-pill-gig') || {}).textContent || ''), null, { timeout: 15000 });
  await dana.page.waitForTimeout(1500);
  let H = await home(dana.page, 'November Party');
  assert.deepEqual([H.tonight, H.kicker, H.title, H.sub], [false, 'NEXT GIG', 'November Party', 'Tomorrow · Load-in 5:30 PM']);
  const before = H;
  await shot(dana.page, 'ht1-night-before');
  // The live countdown lives in the gig's own view: to load-in (5:30 PM), 17 h 33 min from 11:57 PM.
  await dana.page.click('#oot-twin .oot-pill-gig');
  await dana.page.waitForSelector('#oot-show .sv-count');
  assert.match(await dana.page.innerText('#oot-show .sv-count'), /^Load-in in 17 hrs 3[23] min$/, 'to load-in, 5:30 PM (from 11:57 PM, give or take the seconds the clock ran)');
  await phoneBack(dana.page);
  // Midnight passes with Home open.
  await dana.page.clock.fastForward('04:00');
  await dana.page.clock.runFor(31000);
  await dana.page.waitForTimeout(800);
  H = await home(dana.page, 'November Party');
  assert.equal(H.tonight, true, 'after midnight, Home open: Tonight');
  assert.equal(H.count, 1, 'November Party once on Home');
  assert.equal(H.oldTonightCard, false, 'no second Tonight card');
  assert.deepEqual([H.kicker, H.title, H.sub], ['TONIGHT', 'November Party', 'Load-in 5:30 PM'], 'gig day: load-in first');
  assert.deepEqual(H.clipped, [], 'nothing cut off');
  assert.deepEqual(H.card, before.card, 'the same row, same size');
  assert.deepEqual(H.photo, before.photo, 'the photo keeps its box');
  await shot(dana.page, 'ht1-tonight-after-midnight');
  // Open show → the show view; × → Home.
  await dana.page.click('#oot-twin .oot-pill-gig');
  await dana.page.waitForSelector('#oot-show .sv-title');
  assert.match(await dana.page.innerText('#oot-show .sv-title'), /November Party/);
  // TONIGHT-STAGESET-PLAIN: Stage settings wears the page's own button look with a gold edge; both buttons' words sit in
  // the middle, and Directions is on its own line, clear of the venue's name. Dark and light. (Light is set by class here;
  // a customer picks it in Display mode.)
  for (const light of [false, true]) {
    await dana.page.evaluate((l) => document.body.classList.toggle('light', l), light); await dana.page.waitForTimeout(400);
    const look = await dana.page.evaluate(() => ['.sv-stageset', '.sv-maps'].map((q) => {
      const e = document.querySelector('#oot-show ' + q); if (!e) return null;
      const c = getComputedStyle(e), b = e.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect();
      return { bg: c.backgroundColor, ink: c.color, edge: c.borderTopColor, off: (t.top + t.bottom) / 2 - (b.top + b.bottom) / 2, h: b.height, top: b.top, right: b.right };
    }));
    const venue = await dana.page.evaluate(() => { const e = document.querySelector('#oot-show .sv-maps').parentElement.querySelector('b'); return e.getBoundingClientRect().bottom; });
    console.log('[STAGESET]', light ? 'light' : 'dark', JSON.stringify(look), 'venue ends', venue);
    if (process.env.HT_SHOTS) await dana.page.screenshot({ path: process.env.HT_SHOTS + '/gold-' + (light ? 'light' : 'dark') + '.png' });
    assert.equal(look[0].bg, look[1].bg, 'the page\'s own button look'); assert.equal(look[0].ink, look[1].ink);
    assert.equal(look[0].edge, light ? 'rgb(168, 121, 0)' : 'rgb(245, 197, 24)', 'a gold edge');
    assert.equal(await dana.page.innerText('#oot-show .sv-stageset .ss-d'), 'Click, lyric scroll, pedal');
    assert.ok(await dana.page.evaluate(() => { const L = (q) => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#oot-show .sv-stageset ' + q)); return r.getBoundingClientRect().left; }; return Math.abs(L('.ss-t') - L('.ss-d')) < 1; }), 'the small line starts under the S of Stage');
    for (const b of look) { assert.ok(Math.abs(b.off) <= 1.5, 'words in the middle: ' + b.off); assert.ok(b.h >= 44); }
    assert.ok(look[1].top >= venue + 6, 'Directions is clear of the venue\'s name');
  }
  await dana.page.evaluate(() => document.body.classList.remove('light'));
  // Dec 10 (Rich): on show night the setlist comes right after the times, before Where; no calendar-file button.
  const secs = await dana.page.locator('#oot-show .sv-sec > span').allTextContents();   // as written (COLOUR-E draws them in capitals)
  assert.ok(secs.indexOf('Setlist') >= 0 && secs.indexOf('Setlist') < secs.indexOf('Where'), 'Setlist before Where: ' + secs.join(' | '));
  assert.equal(await dana.page.locator('#oot-show .oot-cal-add').count(), 0);
  await phoneBack(dana.page);
  assert.equal(await dana.page.locator('#oot-show').count(), 0, 'Back closes the show');
  // Rich moves the gig to tomorrow: Dana's Home (still open) goes back to the countdown; then back to today.
  await editGigDate(rich.page, tomorrow, ymd(new Date(tomorrow.getTime() + 86400000)));
  await dana.page.waitForFunction(() => !/^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || ''), null, { timeout: 15000 });
  await editGigDate(rich.page, new Date(tomorrow.getTime() + 86400000), ymd(tomorrow));
  await dana.page.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || ''), null, { timeout: 15000 });
  // GIG-PAST-MIDNIGHT: the set runs past the next midnight. Dana comes back to the app at about 12:02 AM: still Tonight, and the
  // setlist is still on the Setlists tab; at about 4:03 AM both move on. (SHORTCUT: the page's clock is moved, and leaving the app is simulated.)
  const back = async (jump) => {
    await dana.page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await dana.page.clock.fastForward(jump);
    await dana.page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
    await dana.page.clock.runFor(2000); await dana.page.waitForTimeout(800);
  };
  const setlists = async () => { await J.openTab(dana.page, 'sets', '#setlists-menu-btn'); await dana.page.waitForTimeout(600); const r = await dana.page.evaluate(() => ({ cards: [...document.querySelectorAll('#sll .slc')].map((e) => /Party Set/.test(e.textContent)), past: !!document.querySelector('.sl-past-toggle') })); await J.openTab(dana.page, 'home', '#home-menu-btn'); return r; };
  await back('24:00:00');
  assert.match(await dana.page.evaluate(() => new Date().toTimeString()), /^00:/, 'after the next midnight');
  assert.equal((await home(dana.page, 'November Party')).tonight, true, 'just after the next midnight: last night’s gig is still Tonight');
  assert.deepEqual(await setlists(), { cards: [true], past: false }, 'its setlist is still on the Setlists tab');
  await shot(dana.page, 'ht1-still-tonight-after-midnight');
  await back('04:00:00');
  assert.match(await dana.page.evaluate(() => new Date().toTimeString()), /^04:/);
  assert.equal((await home(dana.page, 'November Party')).tonight, false, 'after 4 AM: no longer Tonight');
  assert.deepEqual(await setlists(), { cards: [], past: true }, 'after 4 AM: under Show past setlists');
  // A canceled gig or a daytime show doesn't linger; no show time counts as a night gig.
  assert.deepEqual(await dana.page.evaluate(() => [_ootNightGig('7:30 PM', false), _ootNightGig('12:30 AM', false), _ootNightGig('', false), _ootNightGig('2:00 PM', false), _ootNightGig('7:30 PM', true)]), [true, true, true, false, false]);
  await dana.ctx.close();

  // No show time: the countdown says TBD. Rich adds a later gig without a time and moves November Party away.
  const later = new Date(); later.setDate(later.getDate() + 3);
  await J.addGig(rich.page, { months: later.getMonth() !== today.getMonth() ? 1 : 0, day: later.getDate(), name: 'Time TBD Show', venue: 'Somewhere', loadin: '' });
  await editGigDate(rich.page, tomorrow, ymd(new Date(later.getTime() + 2 * 86400000)));
  await J.openTab(rich.page, 'home', '#home-menu-btn');
  await rich.page.waitForFunction(() => /Time TBD Show/.test((document.querySelector('#oot-twin .oot-pill-gig') || {}).textContent || ''), null, { timeout: 15000 });
  await rich.page.waitForTimeout(800);
  H = await home(rich.page, 'Time TBD Show');
  assert.match(H.sub, /· Time TBD$/, 'no times: Time TBD');
  await shot(rich.page, 'ht1-time-tbd');
  await rich.ctx.close();
});

test('HT2 today: two gigs (one canceled) — the active one leads, the other is one tap away and labelled Canceled; the rehearsal pill opens the rehearsal; another band’s gig names the band, opens that band’s Home, and its ✕ hides it for today; Show the whole photo keeps all six', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HT2-rich', [], null, CTX);
  const sam = await J.phone('HT2-sam', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
  await brand(rich.page, true);
  const page = rich.page;
  const today = new Date();
  await J.addGig(page, { months: 0, day: today.getDate(), name: 'Sunset Brunch', venue: 'Pier Pavilion', loadin: '11:00a', sc: '11:45a', settime: '1p' });
  await J.addGig(page, { months: 0, day: today.getDate(), name: 'November Party', venue: 'Fictional Ballroom', loadin: '5:30', sc: '6:45', settime: '7:30' });
  await J.addRehearsal(page, { months: 0, day: today.getDate(), title: 'Run-through', loc: 'Garage', start: '11:30p', end: '11:59p' });
  // Another band Rich plays in has a gig today too.
  await J.startBand(sam, 'Sam', 'sam@example.test', 'Second Set');
  await J.addGig(sam.page, { months: 0, day: today.getDate(), name: 'Late Show', venue: 'Night Owl Club', loadin: '10', settime: '11' });
  await J.join(rich, await J.inviteLink(sam.page), 'Rich', 'rich@example.test', 'Second Set');
  await J.switchBand(page, 'OOT Staging Band');
  // Cancel the brunch (⋮ → Cancel gig).
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, 0);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + today.getDate() + '$') }) }).first().click();
  await page.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Sunset Brunch' }).locator('.cal-ev-kebab').click();
  await page.click('.cal-ev-menu .cal-ev-cancelgig');
  await page.waitForSelector('#oot-gc .gc-save');
  await page.click('#oot-gc .gc-save');
  await page.waitForSelector('#oot-gc', { state: 'detached' });   // it closes itself once the cancel is saved
  await J.closeOverlays(page);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || '') && !!document.querySelector('#oot-tonight-other .tn-other'), null, { timeout: 20000 });
  await page.waitForTimeout(1000);
  let H = await home(page, 'November Party');
  assert.deepEqual([H.kicker, H.title, H.sub, H.extra], ['TONIGHT', 'November Party', 'Load-in 5:30 PM', '1 canceled · see the day'], 'the active gig leads');
  assert.equal(H.count, 1); assert.equal((await home(page, 'Sunset Brunch')).count, 0, 'the other gig is one tap away, not repeated');
  assert.deepEqual(H.other, ['Also today · Second Set: Late Show · Load-in 10:00 PM ›'], 'another band’s gig names the band');
  assert.equal((await page.innerText('#oot-twin .oot-pill-reh')).replace(/\s+/g, ' ').trim(), 'REHEARSAL TODAY Run-through 11:30 PM–11:59 PM', 'the rehearsal, on its own pill');
  assert.equal(H.photoFit, 'whole', 'Show the whole photo kept');
  const e = await ends(page);
  assert.ok(e.yellow && e.cyan, 'all six people, end to end: ' + JSON.stringify(e));
  await shot(page, 'ht2-two-gigs-rehearsal-other-band');
  // The other gig: one tap into the day's list, labelled Canceled beside its name; it opens its own show.
  await page.click('#oot-twin .oot-pill-gig');
  await page.waitForSelector('#oot-daylist .dl-row');
  assert.deepEqual(await page.$$eval('#oot-daylist .dl-row', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim())), ['Load-in 5:30 PM November Party Fictional Ballroom ›', 'Load-in 11:00 AM Sunset Brunch CANCELED Pier Pavilion ›']);
  await shot(page, 'ht2-the-canceled-one');
  await page.locator('#oot-daylist .dl-row', { hasText: 'Sunset Brunch' }).click();
  await page.waitForSelector('#oot-show .sv-title');
  assert.match(await page.innerText('#oot-show .sv-title'), /Sunset Brunch/);
  assert.match(await page.innerText('#oot-show'), /CANCELED/);
  await phoneBack(page); await phoneBack(page);
  // The rehearsal pill opens the rehearsal (not the gig).
  await page.click('#oot-twin .oot-pill-reh');
  await page.waitForSelector('#gig-detail-modal.on .r382-rh-hero');
  assert.equal(await page.innerText('#gig-detail-modal .r366-gig-title'), 'Run-through');
  await phoneBack(page);
  assert.equal(await page.evaluate(() => document.querySelector('.sc.on').id), 'sc-home');
  // Another band's gig today (Dec 10, Rich: "it should go to the homepage… when does it go away?"): its line takes you
  // to that band's Home and you stay there; Bands switches back. Its ✕ hides it for the rest of the day.
  await page.click('#oot-tonight-other .tn-other');
  await page.waitForFunction(() => (document.querySelector('#oot-band-bar .bb-name') || {}).textContent === 'Second Set', null, { timeout: 20000 });
  await page.waitForTimeout(3000);
  assert.equal(await page.innerText('#oot-band-bar .bb-name'), 'Second Set', 'still in the band that was tapped');
  assert.equal(await page.evaluate(() => document.querySelector('.sc.on').id), 'sc-home', 'on that band’s Home');
  assert.equal(await page.locator('#oot-show .sv-title:visible').count(), 0, 'no show page opened');
  await shot(page, 'ht2-other-band-home');
  await J.switchBand(page, 'OOT Staging Band');
  await J.homeShows(page, 'OOT Staging Band').catch(() => {});
  await page.waitForFunction(() => (document.querySelector('#oot-band-bar .bb-name') || {}).textContent === 'OOT Staging Band', null, { timeout: 15000 });
  await page.waitForTimeout(800);
  assert.equal(await page.evaluate(() => document.querySelector('.sc.on').id), 'sc-home', 'back on Home');
  H = await home(page, 'November Party');
  assert.ok(H.tonight && H.count === 1, 'this band’s Tonight again');
  await page.waitForSelector('#oot-tonight-other .tn-other-x');
  await page.click('#oot-tonight-other .tn-other-x');
  assert.equal(await page.locator('#oot-tonight-other').count(), 0, 'hidden after ✕');
  await page.reload(); await J.homeShows(page, 'OOT Staging Band').catch(() => {}); await home(page, 'November Party'); await page.waitForTimeout(2500);
  assert.equal(await page.locator('#oot-tonight-other .tn-other').count(), 0, 'stays hidden today');
  for (const s of [rich, sam]) await s.ctx.close();
});

test('HT3 GIG-PAST-MIDNIGHT: another band\'s night gig stays on Home until 4 AM, on a phone open on a band with nothing that day', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HT3-rich', [], null, CTX);
  const sam = await J.phone('HT3-sam', [], null, CTX);
  const page = rich.page, today = new Date();
  await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
  await J.startBand(sam, 'Sam', 'sam@example.test', 'Second Set');
  await J.addGig(sam.page, { months: 0, day: today.getDate(), name: 'Late Show', venue: 'Night Owl Club', loadin: '10', settime: '11' });
  await J.join(rich, await J.inviteLink(sam.page), 'Rich', 'rich@example.test', 'Second Set');
  await J.switchBand(page, 'OOT Staging Band');
  // SHORTCUT: the page's clock is set to 11:57 PM and moved on.
  const t0 = new Date(today); t0.setHours(23, 57, 0, 0);
  await page.clock.install({ time: t0 });
  await page.reload(); await J.homeShows(page, 'OOT Staging Band').catch(() => {});
  await J.openTab(page, 'home', '#home-menu-btn');
  const line = () => page.evaluate(() => [...document.querySelectorAll('#oot-tonight-other .tn-other')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  await page.waitForSelector('#oot-tonight-other .tn-other', { timeout: 20000 });
  assert.deepEqual(await line(), ['Also today · Second Set: Late Show · Load-in 10:00 PM ›'], '11:57 PM');
  const on = async (jump) => { await page.clock.fastForward(jump); await page.clock.runFor(31000); await page.waitForTimeout(1500); await page.clock.runFor(1000); };
  await on('05:00');
  assert.match(await page.evaluate(() => new Date().toTimeString()), /^00:0/);
  assert.deepEqual(await line(), ['Also tonight · Second Set: Late Show · Load-in 10:00 PM ›'], 'after midnight, still playing');
  await shot(page, 'ht3-other-band-after-midnight');
  await on('04:00:00');
  assert.match(await page.evaluate(() => new Date().toTimeString()), /^04:0/);
  assert.deepEqual(await line(), [], 'after 4 AM it is over');
});
