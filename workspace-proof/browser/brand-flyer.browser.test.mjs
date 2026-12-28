// Browser tests: band images and gig flyers, through the real screens (local emulators,
// fictional bands, generated fictional images in browser/fixtures/media).
//
// Every account, band, membership, gig, image, venue and flyer here is made by the app's
// own screens: sign-up → Create my band → Add band photo → Calendar → New Gig → Make flyer.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` stands in for the deploy setting that turns accounts on;
//   - the test build points Firebase at the local emulators;
//   - image files are handed to the file picker with Playwright's setInputFiles (a person
//     chooses them from Photos/Files);
//   - "Find venue details" runs against a controlled, fictional search provider injected
//     as window.OOT_VENUE_PROVIDER (no live search service is connected; see ROADMAP 3.2b);
//   - BF3 deletes one stored image part with rules disabled, to stand in for an image
//     that can no longer be loaded (the app itself never deletes images);
//   - BL1 seeds Out of Time's shared r968 gig, as the legacy tests do, and opens its flyer
//     editor with page.evaluate(openFlyerForGig) — the same call the gig's Make flyer button makes;
//   - layout checks read the editor's last layout (window._ootFly) with page.evaluate.
//
// Samples for desktop review: OOT_WRITE_FLYER_SAMPLES=1 npm run test:browser writes them to
// docs/audit/2026-11-29-app-audit/samples/flyers/ (otherwise downloads go to a temp folder).
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, seed, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, waitForToast, isSuccess, shot, startWatchedPage, forbiddenSeen, newMusicianPage, openApp
} from './app-page.mjs';
import { homeMenuImage, closeSheet, flyerPanel, flyerDone, flyerFill, flyerShare, flyerMadeFor, flyerSendToChat, flyerText as J_flyerText, openInvite, flyerSize, mediaPick, mediaMenuItem } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let testEnv, server, browser;
const PW = 'band-pass-123';
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
// Downloads land in a temp folder; with OOT_WRITE_FLYER_SAMPLES=1 they refresh the reviewed samples in docs/.
const SAMPLES = process.env.OOT_WRITE_FLYER_SAMPLES === '1'
  ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'flyers')
  : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-flyers-'));
const OOT_ROSTER = ['Jim Loughrie', 'Amy Eisenberg', 'Rich Escarcega', 'Ed Escarcega', 'Rachel Cervantes', 'Zach Dennert'];
const VENUE = 'Harbor Lights Supper Club';
const BOOKING = 'Morgan Booker 555-0142';
const PROVIDER = {
  ok: `window.OOT_VENUE_PROVIDER = { name: 'Fictional Venue Directory (test)', search: function(q){ return Promise.resolve(/harbor/i.test(q) ? [{ name: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction, CA', phone: '(555) 010-2000', website: 'harborlights.example', url: 'https://directory.example/harbor-lights' }] : []); } };`,
  down: `window.OOT_VENUE_PROVIDER = { name: 'Fictional Venue Directory (test)', search: function(){ return Promise.reject(new Error('service unavailable')); } };`
};

async function resetEmulators() {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
}
const appUrl = () => server.origin + '/?accounts=1';
async function phone(label, forbid = [], provider) {
  const s = await startWatchedPage(label, [...OOT_ROSTER, ...forbid], server.origin, { permissions: ['clipboard-read', 'clipboard-write'] });
  if (provider) await s.page.addInitScript(provider);
  return s;
}
async function waitOnb(page, state, timeout = 15000) {
  await page.waitForFunction((st) => { const o = document.getElementById('oot-onboard'); return st === 'none' ? (!o || o.style.display === 'none') : (o && o.style.display !== 'none' && o.getAttribute('data-onb') === st); }, state, { timeout });
}
async function createAccount(page, name, email) {
  await page.fill('#oot-onboard .onb-name', name);
  await page.fill('#oot-onboard .onb-email', email);
  await page.fill('#oot-onboard .onb-password', PW);
  await page.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box
  await page.click('#oot-onboard .onb-submit');
}
async function startBand(s, name, email, bandName) {
  await s.page.goto(appUrl());
  await waitOnb(s.page, 'welcome');
  await s.page.click('#oot-onboard .onb-go-create');
  await waitOnb(s.page, 'create-account');
  await createAccount(s.page, name, email);
  await waitOnb(s.page, 'create-band');
  await s.page.fill('#oot-onboard .onb-band-name', bandName);
  await s.page.click('#oot-onboard .onb-create-band');
  await waitOnb(s.page, 'none');
  await s.page.waitForFunction((n) => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === n, bandName, { timeout: 15000 });
  await s.page.waitForFunction(() => !!document.body.getAttribute('data-band-role'), null, { timeout: 15000 });   // Home has settled for your role
}
async function closeGigDetails(page) {
  const x = page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]');
  if (await x.count()) await x.first().click();     // the gig details' × button
}
async function openTab(page, id, readySelector) {
  if (await page.locator('#oot-flyer').count()) await page.click('#oot-flyer .fly-close');
  await closeGigDetails(page);
  for (let i = 0; i < 20; i++) {
    if (await page.isVisible(readySelector)) return;
    await page.click('#tb-' + id);
    try { await page.waitForSelector(readySelector, { state: 'visible', timeout: 750 }); return; } catch (e) {}
  }
  throw new Error('tab ' + id + ' did not open');
}
async function matesMenu(page, label) {
  await openTab(page, 'band', '#band-roster-menu-btn');
  if (label === 'Invite a musician') { await openInvite(page); return; }   // the setup panel, else Mates ⋮
  await page.click('#band-roster-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: label }).click();
}
async function inviteAndJoin(owner, joiner, name, email) {
  await matesMenu(owner.page, 'Invite a musician');
  await owner.page.click('#oot-invite .inv-create');
  await owner.page.waitForSelector('#oot-invite .inv-link');
  const link = await owner.page.inputValue('#oot-invite .inv-link');
  await owner.page.click('#oot-invite .inv-close');
  await joiner.page.goto(link);
  await waitOnb(joiner.page, 'invite');
  await joiner.page.click('#oot-onboard .onb-go-create');
  await waitOnb(joiner.page, 'create-account');
  await createAccount(joiner.page, name, email);
  await waitOnb(joiner.page, 'join');
  await joiner.page.click('#oot-onboard .onb-join');
  await waitOnb(joiner.page, 'none');
  await joiner.page.waitForFunction(() => !!document.body.getAttribute('data-band-role'), null, { timeout: 15000 });   // Home has settled for their role
}
/** Image editor: choose a file, optionally zoom, confirm rights, save. */
async function uploadImage(page, file, { ai = false, zoom = null, credit = '' } = {}) {
  if (await page.locator('#oot-media[data-v2]').count()) {
    // MEDIA-SHEET-SIMPLE (Band logo / Band photo): Change picture → Choose from phone; Zoom slider; Change picture → Photo credit.
    await mediaPick(page, path.join(FIX, file));
    if (zoom) await page.fill('#oot-media .med-zoom', String(+(await page.getAttribute('#oot-media .med-zoom', 'data-fill')) + 60));   // just past filling the frame
    if (credit) { await mediaMenuItem(page, '.med2-m-credit'); await page.fill('#oot-media .med-credit', credit); await page.click('#oot-media .med2-done'); }
    await page.click('#oot-media .med-save');
    await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
    return;
  }
  await page.setInputFiles('#oot-media .med-file', path.join(FIX, file));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  if (zoom) await page.fill('#oot-media .med-zoom', String(zoom));
  if (credit) { await page.click('#oot-media .med-credit-wrap summary'); await page.fill('#oot-media .med-credit', credit); }
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
}
async function addBandPhotoFromHome(page, file, opts) {
  await openTab(page, 'home', '#oot-home-photo');
  if (await page.locator('#oot-home-photo .oot-home-photo-add').count()) await page.click('#oot-home-photo .oot-home-photo-add'); else await homeMenuImage(page, 'home');
  await page.waitForSelector('#oot-media[data-slot="home"]');
  await uploadImage(page, file, opts);
  await waitForToast(page, (t) => t.text.startsWith('Band photo saved'));
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 15000 });
}
/** Swipe the calendar grid (a mouse drag stands in for the finger; phones have no month arrows) until it shows this month + n. */
async function toMonth(page, months) {
  await closeGigDetails(page);
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  const want = await page.evaluate((n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return d.getFullYear() * 12 + d.getMonth(); }, months);
  for (let guard = 0; guard < 24; guard++) {
    const cur = await page.evaluate(() => CY * 12 + CM);
    if (cur === want) break;
    const b = await page.locator('#cgrid-wrap').boundingBox();
    const y = b.y + b.height - 6, from = cur < want ? 0.85 : 0.15, to = cur < want ? 0.15 : 0.85;
    await page.mouse.move(b.x + b.width * from, y);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * to, y, { steps: 4 });
    await page.mouse.up();
    try { await page.waitForFunction((c) => CY * 12 + CM !== c, cur, { timeout: 1500 }); } catch (e) {}
    await page.waitForTimeout(700);                // let the slide animation finish
  }
  assert.equal(await page.evaluate(() => CY * 12 + CM), want, 'calendar month');
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
}
/** Calendar → next month ×n → empty day → GIG → New Gig sheet → Add Gig. */
async function addGig(page, { months, day, name, venue, street = '', city = '', settime = '', contact = '' }) {
  await openTab(page, 'cal', '#sc-cal .dc');
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  await toMonth(page, months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await page.locator('#evm button', { hasText: 'Show, performance' }).click();
  await page.waitForSelector('#gd-name');
  await page.fill('#gd-name', name);
  await page.fill('#gd-venue', venue);
  if (street) await page.fill('#gd-street', street);
  if (city) await page.fill('#gd-city', city);
  if (settime) { await page.fill('#gd-settime', settime); await page.locator('#gd-settime').blur(); }
  if (contact) await page.fill('#gd-contact', contact);
  await page.click('#gig-detail-modal #gd-body button.sb');            // Add Gig
  await page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await page.waitForTimeout(600);
}
/** Calendar day → gig card → gig details → Make flyer. */
async function makeFlyer(page, { months, day }) {
  await openTab(page, 'cal', '#sc-cal .dc');
  await toMonth(page, months);
  const cell = page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first();
  await cell.click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #r366-gig-flyer');
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-canvas, #oot-flyer[data-view="saved"] .fly-saved-img');
  await page.waitForTimeout(800);
}
/** The flyer's text (Details panel). From a saved poster, Edit flyer first. */
async function flyerText(page) {
  if (await page.locator('#oot-flyer[data-view="saved"]').count()) {
    await page.getByRole('button', { name: 'Flyer options' }).click();
    await page.click('.cal-ev-menu[data-for="saved-flyer"] .fly-edit');
  }
  const t = await J_flyerText(page);
  delete t.catch;
  return t;
}
/** The design the poster is drawn in. */
async function designPressed(page) {
  await page.waitForTimeout(300);
  return page.$eval('#oot-flyer .fly-canvas', (c) => c.getAttribute('data-design'));
}
/** Style → a design → Done. */
async function pickStyle(page, design) {
  await flyerPanel(page, 'style');
  await page.click(`#oot-flyer-panel .fly-style[data-design="${design}"]`);
  await flyerDone(page);
}
/** Photo → zoom → Done (for the format the poster shows). */
async function zoomTo(page, v) {
  await flyerPanel(page, 'photo');
  await page.fill('#oot-flyer-panel .fly-zoom', String(v));
  await flyerDone(page);
}
async function zoomNow(page) {
  await flyerPanel(page, 'photo');
  const v = await page.inputValue('#oot-flyer-panel .fly-zoom');
  await flyerDone(page);
  return v;
}
async function bandIdByName(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const qs = await ctx.firestore().collection('bands').where('name', '==', name).get();
    id = qs.docs[0] && qs.docs[0].id;
  });
  return id;
}
async function saveFlyer(page) {
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => t.text === 'Flyer saved' && isSuccess(t));
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-share');
}
/** Share flyer → Made for (the place that makes this format) → Save to phone (the real buttons); returns the saved file path. */
async function download(page, format, outName) {
  await flyerShare(page);
  await flyerMadeFor(page, format);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#oot-flyer-share .fsh-download')]);
  await page.click('#oot-flyer-share .fsh-close');
  const out = path.join(SAMPLES, outName || dl.suggestedFilename());
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await dl.saveAs(out);
  return { file: out, name: dl.suggestedFilename() };
}
function imageSize(file) {
  const b = Buffer.isBuffer(file) ? file : fs.readFileSync(file);
  if (b[0] === 0x89) return { type: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  for (let i = 2; i < b.length;) {           // JPEG: find SOF0/SOF2
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m === 0xc0 || m === 0xc2) return { type: 'jpeg', h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}
/** The flyer's layout as drawn: every text line must sit inside the page margins. */
async function layoutCheck(page) {
  return page.evaluate(() => {
    const L = _ootFly.lastLayout; const out = [];
    L.items.forEach((it) => it.lines.forEach((ln) => {
      const c = document.createElement('canvas').getContext('2d');
      c.font = OOT_BAND_FLYER.fontFor(it);
      const w = c.measureText(ln).width;
      if (w > it.w + 1) out.push(it.key + ': "' + ln + '" ' + Math.round(w) + '>' + it.w);
    }));
    const bottom = Math.max(...L.items.map((it) => it.y + it.lines.length * it.lineH));
    return { overflow: out, bottom, H: L.H, warnings: L.warnings, minSize: Math.min(...L.items.filter((i) => i.lines.length).map((i) => i.size)) };
  });
}

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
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

test('BF1 two bands brand their app and make flyers for gigs at the same venue; each uses its own artwork and details; a saved flyer survives a new Home photo', async () => {
  await resetEmulators();
  // ── ALPHA: owner Avery, from a blank phone ──
  const avery = await phone('BF1-avery', ['BRAVO Unit', 'Emery Bravo'], PROVIDER.ok);
  await startBand(avery, 'Avery Alpha', 'avery@alpha.example.test', 'ALPHA Crew');
  await openTab(avery.page, 'home', '#oot-home-photo');
  assert.match(await avery.page.innerText('#oot-home-photo'), /Add a band photo/);

  // An iPhone HEIC photo is explained, not accepted.
  await avery.page.click('#oot-home-photo .oot-home-photo-add');
  await avery.page.waitForSelector('#oot-media[data-slot="home"]');
  await avery.page.setInputFiles('#oot-media .med-file', path.join(FIX, 'phone-photo.heic'));
  assert.match(await avery.page.innerText('#oot-media .med-error'), /HEIC format/);
  assert.match(await avery.page.innerText('#oot-media .med-help-format'), /Most Compatible/);
  assert.equal(await avery.page.isDisabled('#oot-media .med-save'), true);
  await shot(avery.page, 'bf1-heic-help');
  // BAND-IMG-SIZE: a small photo gets a gentle note with the size to use, and can still be saved; a big one clears it.
  await avery.page.setInputFiles('#oot-media .med-file', path.join(FIX, 'small-phone-photo.jpg'));
  await avery.page.waitForSelector('#oot-media .med-lowres', { state: 'visible' });
  assert.match(await avery.page.innerText('#oot-media .med-lowres'), /small \(640 × 480 pixels\).*at least 1200 pixels wide.*You can still save this one\./s);
  assert.equal(await avery.page.isVisible('#oot-media .med-error'), false, 'a size note, not an error');
  await shot(avery.page, 'bf1-small-photo-note');
  await avery.page.setInputFiles('#oot-media .med-file', path.join(FIX, 'alpha-band-photo.jpg'));
  await avery.page.waitForSelector('#oot-media .med-lowres', { state: 'hidden' });
  await avery.page.click('#oot-media .med-close');
  await avery.page.click('#app-confirm-ok');   // PHOTO-DISCARD: the picked photo wasn't saved
  await avery.page.waitForSelector('#oot-media', { state: 'detached' });

  await addBandPhotoFromHome(avery.page, 'alpha-band-photo.jpg', { zoom: 1.2, credit: 'Fictional photographer' });
  await shot(avery.page, 'bf1-alpha-home-photo');
  // Transparent logo (Mates ⋮ → Band logo) and Avery's portrait (Mates ⋮ → My portrait).
  await matesMenu(avery.page, 'Band logo');
  await avery.page.waitForSelector('#oot-media[data-slot="logo"]');
  await uploadImage(avery.page, 'alpha-logo-transparent.png');
  await matesMenu(avery.page, 'My profile photo');
  await avery.page.waitForSelector('#oot-media[data-slot="portrait"]');
  await uploadImage(avery.page, 'portrait-avery.jpg');
  await avery.page.waitForSelector('#sc-band .band-member-photo-tap img[src^="data:image"]', { timeout: 15000 });
  await openTab(avery.page, 'home', '#oot-band-logo');

  const ALPHA = await bandIdByName('ALPHA Crew');
  const alphaMedia = Object.values(await listDocs(testEnv, `bands/${ALPHA}/media`));
  const logo = alphaMedia.find((m) => m.kind === 'logo');
  assert.equal(logo.hasAlpha, true, 'logo keeps transparency');
  assert.equal(logo.mime, 'image/png');
  const alphaMediaById = await listDocs(testEnv, `bands/${ALPHA}/media`);
  const alphaPhotoId = Object.keys(alphaMediaById).find((k) => alphaMediaById[k].kind === 'photo');
  const photo = alphaMediaById[alphaPhotoId];
  assert.equal(photo.mime, 'image/jpeg');
  assert.ok(Math.max(photo.width, photo.height) <= 2400, 'original kept at up to 2400 px for re-cropping');
  const mediaData = await listDocs(testEnv, `bands/${ALPHA}/mediaData`);
  const dataSize = (docId) => imageSize(Buffer.from(mediaData[docId].data.split(',')[1], 'base64'));
  const homeSize = dataSize(photo.renditions.home);
  assert.equal(homeSize.type, 'jpeg'); assert.equal(homeSize.w, 1200, 'display version sized for Home');
  assert.ok(Math.abs(homeSize.w / homeSize.h - photo.crops.home.aspect) < 0.01, 'shaped like the Home panel the owner framed it in');
  assert.equal(dataSize(alphaMediaById[Object.keys(alphaMediaById).find((k) => alphaMediaById[k].kind === 'logo')].renditions.logo).type, 'png', 'logo display version keeps transparency');
  assert.equal(photo.credit, 'Fictional photographer');
  assert.deepEqual(dataSize(alphaMedia.find((m) => m.kind === 'portrait').renditions.portrait), { type: 'jpeg', w: 480, h: 480 });

  // ── A bandmate joins and sees the band's own images on their phone ──
  const blake = await phone('BF1-blake', ['BRAVO Unit', 'Emery Bravo']);
  await inviteAndJoin(avery, blake, 'Blake Alpha', 'blake@alpha.example.test');
  await openTab(blake.page, 'home', '#oot-home-photo img.oot-home-photo-img');
  await blake.page.click('#home-menu-btn');
  assert.equal(await blake.page.locator('#home-menu-popup .hm-change-photo, #home-menu-popup .hm-change-logo').count(), 0, 'members don\'t get Change band photo or Change logo in Home ⋮');
  await closeSheet(blake.page);
  await openTab(blake.page, 'band', '#band-roster-menu-btn');
  await blake.page.waitForSelector('#sc-band .band-member-photo-tap img[src^="data:image"]', { timeout: 15000 });
  await blake.page.click('#tb-chat');
  await blake.page.waitForSelector('#chat-threads .chat-member-row img[src^="data:image"]', { timeout: 15000 });
  await shot(blake.page, 'bf1-blake-chat-portrait');

  // ── ALPHA's first gig at the venue, entered on the Calendar ──
  await addGig(avery.page, { months: 2, day: 16, name: 'Winter Supper Show', venue: VENUE, street: '200 Pier Rd', city: 'Port Fiction', settime: '8', contact: BOOKING });
  await makeFlyer(avery.page, { months: 2, day: 16 });
  let t = await flyerText(avery.page);
  const d16 = new Date(); d16.setDate(1); d16.setMonth(d16.getMonth() + 2); d16.setDate(16);
  assert.deepEqual(t, { band: 'ALPHA Crew', date: d16.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), time: 'Show 8:00 PM', venue: VENUE, address: '200 Pier Rd, Port Fiction', message: '' });
  assert.equal(await designPressed(avery.page), 'band-photo', 'starts from the band photo');
  assert.match(await avery.page.innerText('#oot-flyer .fly-private'), /Booking contact \(private, never printed\): Morgan Booker/);

  // Find venue details: candidate, source and suggested fields; the bandleader corrects the street.
  await flyerPanel(avery.page, 'details'); await avery.page.click('#oot-flyer-panel .fly-find');
  await avery.page.click('#oot-venue .ven-search');
  await avery.page.waitForSelector('#oot-venue .ven-cand');
  const cand = await avery.page.innerText('#oot-venue .ven-cand');
  assert.match(cand, /Harbor Lights Supper Club/);
  assert.match(cand, /Source: Fictional Venue Directory \(test\)/);
  assert.match(cand, /Suggested: 200 Pier Road · Port Fiction, CA · \(555\) 010-2000 · harborlights\.example/);
  await shot(avery.page, 'bf1-venue-candidate');
  await avery.page.click('#oot-venue .ven-review');
  await avery.page.fill('#oot-venue .ven-f[data-k="street"]', '200 Pier Road, Suite B');
  await avery.page.click('#oot-venue .ven-use');
  await waitForToast(avery.page, (x) => x.text === 'Venue details saved for next time');
  t = await flyerText(avery.page);
  assert.equal(t.address, '200 Pier Road, Suite B, Port Fiction, CA');
  // Approved venue artwork, saved with the venue.
  await flyerPanel(avery.page, 'photo'); await avery.page.click('#oot-flyer-panel .fly-venue-art');
  await avery.page.waitForSelector('#oot-media[data-slot="artwork"]');
  await uploadImage(avery.page, 'venue-harbor-lights.png', { credit: 'Venue-provided (fictional)' });
  await avery.page.waitForFunction(() => _ootFly && _ootFly.design === 'venue-art', null, { timeout: 15000 });
  if (await avery.page.locator('#oot-flyer-panel').count()) await flyerDone(avery.page);
  // Back to the band photo for this flyer, with a message.
  await pickStyle(avery.page, 'band-photo');
  await flyerFill(avery.page, 'message', 'Doors at 6 · Reservations recommended');
  await zoomTo(avery.page, 1.15);
  await flyerSize(avery.page, 'print');
  await zoomTo(avery.page, 1.4);
  await flyerSize(avery.page, 'phone');
  assert.equal(await zoomNow(avery.page), '1.15', 'phone and print keep their own framing');
  const lay = await layoutCheck(avery.page);
  assert.deepEqual(lay.overflow, []);
  assert.ok(lay.bottom <= lay.H, 'text inside the page');
  await saveFlyer(avery.page);
  const flyerDoc = (id) => listDocs(testEnv, `bands/${ALPHA}/flyers`).then((d) => d[id]);
  const gigs1 = Object.entries(await listDocs(testEnv, `bands/${ALPHA}/events`)).find(([, e]) => e.title === 'Winter Supper Show');
  const alphaFlyer = await flyerDoc('gig-' + gigs1[0]);
  assert.equal(alphaFlyer.design, 'band-photo');
  assert.equal(alphaFlyer.backgroundAssetId, alphaPhotoId, 'starts from ALPHA\'s Home photo');
  assert.ok(!JSON.stringify(alphaFlyer.text).includes('Morgan'), 'booking contact never on the flyer');
  assert.ok(alphaFlyer.crops.phone && alphaFlyer.crops.print && alphaFlyer.crops.phone.zoom !== alphaFlyer.crops.print.zoom);
  const venues = Object.values(await listDocs(testEnv, `bands/${ALPHA}/venues`));
  assert.equal(venues.length, 1);
  assert.equal(venues[0].source.kind, 'search');
  assert.equal(venues[0].source.provider, 'Fictional Venue Directory (test)');
  assert.equal(venues[0].artworkApproved, true);
  assert.ok(!JSON.stringify(venues[0]).includes('Morgan'), 'booking contact not stored with the public venue details');

  // Open the actual export; download phone and print samples.
  await avery.page.click('#oot-flyer .fly-saved-tap');
  await avery.page.waitForSelector('#oot-flyer-view img.fly-export');
  assert.equal(await avery.page.getAttribute('#oot-flyer-view img.fly-export', 'src'), alphaFlyer.export);
  await shot(avery.page, 'bf1-open-export');
  await avery.page.click('#oot-flyer-view .fly-view-close');
  const phoneDl = await download(avery.page, 'phone', 'sample-phone-ALPHA-Crew-Harbor-Lights.jpg');
  const k16 = new Date(); k16.setDate(1); k16.setMonth(k16.getMonth() + 2); k16.setDate(16);
  assert.equal(phoneDl.name, 'ALPHA-Crew-Harbor-Lights-Supper-Club-' + k16.getFullYear() + '-' + String(k16.getMonth() + 1).padStart(2, '0') + '-16-phone.jpg');
  assert.deepEqual(imageSize(phoneDl.file), { type: 'jpeg', w: 1080, h: 1920 });
  const printDl = await download(avery.page, 'print', 'sample-print-ALPHA-Crew-Harbor-Lights.png');
  assert.match(printDl.name, /print-letter\.png$/);
  assert.deepEqual(imageSize(printDl.file), { type: 'png', w: 2550, h: 3300 });

  // Send to band chat: Blake gets it on his phone.
  await flyerSendToChat(avery.page);
  await waitForToast(avery.page, (x) => x.text === 'Flyer posted to band chat');
  await blake.page.click('#tb-chat');
  await blake.page.locator('#chat-threads .chat-band-row .chat-thread-open').click();
  await blake.page.waitForSelector('#cmsgs img[src^="data:image/jpeg"]', { timeout: 15000 });
  await shot(blake.page, 'bf1-blake-receives-flyer');
  await avery.page.click('#oot-flyer .fly-close');

  // ── ALPHA's second gig at the same venue: name only; the venue memory fills the rest ──
  await addGig(avery.page, { months: 2, day: 26, name: 'Late Winter Show', venue: 'Harbor Lights Supper Club', settime: '9' });
  await makeFlyer(avery.page, { months: 2, day: 26 });
  assert.match(await avery.page.innerText('#oot-flyer'), /Using your saved details for Harbor Lights Supper Club/);
  t = await flyerText(avery.page);
  assert.equal(t.address, '200 Pier Road, Suite B, Port Fiction, CA');
  assert.equal(await avery.page.locator('#oot-flyer .fly-private').count(), 0);
  await pickStyle(avery.page, 'venue-art');
  await avery.page.waitForTimeout(600);
  assert.equal((await avery.page.innerText('#oot-flyer .fly-warn')).trim(), '', 'approved venue artwork reused, nothing missing');
  await saveFlyer(avery.page);
  await download(avery.page, 'phone', 'sample-phone-ALPHA-Crew-venue-artwork.jpg');
  await avery.page.click('#oot-flyer .fly-close');

  // ── BRAVO: a different band, AI artwork, same venue, no venue search connected ──
  const emery = await phone('BF1-emery', ['ALPHA Crew', 'Avery Alpha', 'Blake Alpha', 'Suite B']);
  await startBand(emery, 'Emery Bravo', 'emery@bravo.example.test', 'BRAVO Unit');
  await addBandPhotoFromHome(emery.page, 'bravo-ai-artwork.webp', { ai: true });
  await addGig(emery.page, { months: 2, day: 23, name: 'Bravo at the Harbor', venue: VENUE, settime: '7:30p' });
  await makeFlyer(emery.page, { months: 2, day: 23 });
  assert.doesNotMatch(await emery.page.innerText('#oot-flyer'), /Using your saved details/, 'ALPHA\'s venue memory is private to ALPHA');
  await flyerPanel(emery.page, 'details'); await emery.page.click('#oot-flyer-panel .fly-find');
  await emery.page.click('#oot-venue .ven-search');
  assert.match(await emery.page.innerText('#oot-venue .ven-state[data-state="not-connected"]'), /isn't connected yet/);
  await emery.page.click('#oot-venue .ven-manual');
  await emery.page.fill('#oot-venue .ven-f[data-k="street"]', '200 Pier Road');
  await emery.page.fill('#oot-venue .ven-f[data-k="city"]', 'Port Fiction');
  await emery.page.click('#oot-venue .ven-use');
  await waitForToast(emery.page, (x) => x.text === 'Venue details saved for next time');
  t = await flyerText(emery.page);
  assert.equal(t.band, 'BRAVO Unit');
  assert.equal(t.time, 'Show 7:30 PM');
  const d23 = new Date(); d23.setDate(1); d23.setMonth(d23.getMonth() + 2); d23.setDate(23);
  assert.equal(t.date, d23.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }));
  assert.equal(t.address, '200 Pier Road, Port Fiction');
  assert.equal(await designPressed(emery.page), 'band-photo');
  await saveFlyer(emery.page);
  await download(emery.page, 'phone', 'sample-phone-BRAVO-Unit-AI-artwork.jpg');

  const BRAVO = await bandIdByName('BRAVO Unit');
  const bravoMedia = await listDocs(testEnv, `bands/${BRAVO}/media`);
  const bravoPhotoId = Object.keys(bravoMedia).find((k) => bravoMedia[k].kind === 'photo');
  assert.equal(bravoMedia[bravoPhotoId].source, 'upload', 'no AI question any more: every new picture is an upload'); assert.equal(bravoMedia[bravoPhotoId].rights, true, 'saving is the confirmation');
  assert.equal(bravoMedia[bravoPhotoId].mime, 'image/jpeg', 'WebP artwork stored as JPEG (no transparency)');
  const bravoFlyer = Object.values(await listDocs(testEnv, `bands/${BRAVO}/flyers`))[0];
  assert.equal(bravoFlyer.backgroundAssetId, bravoPhotoId, 'BRAVO\'s flyer uses BRAVO\'s artwork');
  const alphaMediaIds = Object.keys(await listDocs(testEnv, `bands/${ALPHA}/media`));
  assert.ok(alphaMediaIds.includes(alphaFlyer.backgroundAssetId), 'ALPHA\'s flyer uses ALPHA\'s photo');
  assert.ok(!alphaMediaIds.includes(bravoPhotoId));
  assert.notEqual(bravoFlyer.export, alphaFlyer.export);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${BRAVO}/venues`)).length, 1);

  // ── ALPHA changes its Home photo; the approved flyer stays as it was ──
  await addBandPhotoFromHome(avery.page, 'portrait-avery.jpg');
  const branding = (await listDocs(testEnv, `bands/${ALPHA}/branding`)).current;
  assert.notEqual(branding.homePhoto.assetId, alphaFlyer.backgroundAssetId, 'Home now shows a different photo');
  await makeFlyer(avery.page, { months: 2, day: 16 });
  assert.match((await avery.page.innerText('#oot-flyer .fly-status')).replace(/\s+/g, ' '), /^✓ Saved · by Avery Alpha Tap Share to send it to the band chat or other apps\.$/);
  assert.match(await avery.page.innerText('#oot-flyer .fly-saved-note'), /Changing the band photo later won't change it\./);
  assert.equal(await avery.page.getAttribute('#oot-flyer .fly-saved-img', 'src'), alphaFlyer.export, 'the saved poster opens first');
  assert.equal(await avery.page.evaluate(() => _ootFly.bg), alphaFlyer.backgroundAssetId, 'editor reopens with the approved image');
  assert.equal((await flyerText(avery.page)).message, 'Doors at 6 · Reservations recommended');
  await avery.page.click('#oot-flyer .fly-close');
  await makeFlyer(avery.page, { months: 2, day: 16 });
  await avery.page.click('#oot-flyer .fly-saved-tap');
  assert.equal(await avery.page.getAttribute('#oot-flyer-view img.fly-export', 'src'), alphaFlyer.export, 'the approved export is unchanged');
  assert.deepEqual(await flyerDoc('gig-' + gigs1[0]), alphaFlyer);

  for (const s of [avery, blake, emery]) assert.deepEqual(await forbiddenSeen(s.page), [], 'no other band or Out of Time data on screen');
  for (const c of [avery, blake, emery]) await c.ctx.close();
});

test('BF2 a member can set their own portrait but not the band\'s images; a long venue name still fits; venue search unavailable falls back to manual entry', async () => {
  await resetEmulators();
  const owner = await phone('BF2-owner', [], PROVIDER.down);
  await startBand(owner, 'Quinn Quartet', 'quinn@example.test', 'The Quinn Quartet');
  const mem = await phone('BF2-member');
  await inviteAndJoin(owner, mem, 'Riley Member', 'riley@example.test');
  // Member: Home shows a note, not an Add button; Mates offers My portrait only.
  await openTab(mem.page, 'home', '#oot-home-photo');
  assert.match(await mem.page.innerText('#oot-home-photo'), /Your band photo will appear here once the bandleader adds one/);
  await openTab(mem.page, 'band', '#band-roster-menu-btn');
  await mem.page.click('#band-roster-menu-btn');
  assert.equal(await mem.page.locator('.songs-sheet-btn', { hasText: 'Band photo' }).count(), 0);
  await mem.page.locator('.songs-sheet-btn', { hasText: 'My profile photo' }).click();
  await mem.page.waitForSelector('#oot-media[data-slot="portrait"]');
  await uploadImage(mem.page, 'portrait-avery.jpg');
  await waitForToast(mem.page, (x) => x.text === 'Profile photo saved');

  // Long venue name, no band photo and no logo: the first draft still looks intentional.
  const LONG = 'The Extraordinarily Long-Named Harbor Lights Supper Club and Oyster Bar at Fictional Pier Forty-Two';
  await addGig(owner.page, { months: 1, day: 12, name: 'Long Name Night', venue: LONG, street: '42 Fictional Pier', city: 'Port Fiction', settime: '9' });
  await makeFlyer(owner.page, { months: 1, day: 12 });
  assert.equal(await designPressed(owner.page), 'type', 'no photo yet: the Type-led design');
  for (const format of ['phone', 'print']) {
    await flyerSize(owner.page, format);
    await owner.page.waitForTimeout(500);
    const lay = await layoutCheck(owner.page);
    assert.deepEqual(lay.overflow, [], format + ': no line wider than the page');
    assert.ok(lay.bottom <= lay.H, format + ': text inside the page');
    assert.ok(lay.minSize >= (format === 'phone' ? 30 : 70), format + ': text stays legible (' + lay.minSize + 'px)');
  }
  assert.equal((await flyerText(owner.page)).venue, LONG, 'the full name stays editable');
  await flyerSize(owner.page, 'phone');
  // Venue search is down: the bandleader is told and finishes by hand.
  await flyerPanel(owner.page, 'details'); await owner.page.click('#oot-flyer-panel .fly-find');
  await owner.page.click('#oot-venue .ven-search');
  await owner.page.waitForSelector('#oot-venue .ven-state[data-state="unavailable"]');
  assert.match(await owner.page.innerText('#oot-venue .ven-state'), /unavailable right now\. Enter the details yourself/);
  await owner.page.click('#oot-venue .ven-manual');
  assert.equal(await owner.page.inputValue('#oot-venue .ven-f[data-k="name"]'), LONG);
  await owner.page.click('#oot-venue .ven-use');
  await waitForToast(owner.page, (x) => x.text === 'Venue details saved for next time');
  await saveFlyer(owner.page);
  await download(owner.page, 'phone', 'check-long-venue-no-photo-phone.jpg');
  await download(owner.page, 'print', 'check-long-venue-no-photo-print.png');
  const B = await bandIdByName('The Quinn Quartet');
  assert.equal(Object.values(await listDocs(testEnv, `bands/${B}/venues`))[0].source.kind, 'manual');
  for (const c of [owner, mem]) await c.ctx.close();
});

test('BF3 a missing image is reported in the editor and the flyer still renders', async () => {
  await resetEmulators();
  const owner = await phone('BF3-owner');
  await startBand(owner, 'Sky Saxton', 'sky@example.test', 'Saxton Six');
  await addBandPhotoFromHome(owner.page, 'alpha-band-photo.jpg');
  await addGig(owner.page, { months: 1, day: 9, name: 'Missing Image Night', venue: 'Fictional Hall', settime: '8' });
  const B = await bandIdByName('Saxton Six');
  // Shortcut (named): remove the stored original's data to stand in for an image that can't be loaded.
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const qs = await ctx.firestore().collection(`bands/${B}/mediaData`).get();
    for (const d of qs.docs) if (/__orig__/.test(d.id)) await d.ref.delete();
  });
  // Reopen the app (a later visit), so nothing is served from this phone's memory.
  await owner.page.reload();
  await owner.page.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Saxton Six', null, { timeout: 15000 });
  await makeFlyer(owner.page, { months: 1, day: 9 });
  await owner.page.waitForSelector('#oot-flyer .fly-warning');
  assert.match(await owner.page.innerText('#oot-flyer .fly-warn'), /The chosen photo is no longer available/);
  await saveFlyer(owner.page);
  const out = await download(owner.page, 'phone', 'check-missing-image-phone.jpg');
  assert.deepEqual(imageSize(out.file), { type: 'jpeg', w: 1080, h: 1920 });
  await owner.ctx.close();
});

test('BL1 Out of Time (r968) keeps its own Home artwork and flyer editor', async () => {
  await resetEmulators();
  await seed(testEnv, [
    ['events/g1', { id: 'g1', type: 'gig', date: '2027-02-20', title: 'r968 Gig', note: 'Legacy Hall' }],
    ['gigdetails/g1', { venue: 'Legacy Hall', city: 'Oldtown' }]
  ]);
  const p = await newMusicianPage('BL1', server.origin);
  await openApp(p.page, '', server.origin);
  assert.equal(await p.page.evaluate(() => document.body.classList.contains('oot-band-mode')), false);
  assert.equal(await p.page.locator('#oot-home-photo').count(), 0, 'no band placeholder in r968');
  await p.page.evaluate(() => openFlyerForGig(events.find((e) => String(e.id) === 'g1')));
  await p.page.waitForSelector('#flyer-modal.on', { timeout: 10000 });
  assert.equal(await p.page.locator('#oot-flyer').count(), 0, 'band flyer editor not used for Out of Time');
  await p.ctx.close();
});
