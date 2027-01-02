// Browser story FS1: a band sets up its images, makes a gig flyer, shares it, and revises it when the gig moves.
//
// Rich leads "Fictional Fridays Practice" (fictional). He fills it on a build from before practice artwork existed,
// then on this build Fill practice band adds only the missing artwork (logo, group photo, venue photo with its
// venue, two flyer backgrounds, a portrait per sample mate); running it again adds nothing, and a Home photo he
// reframed or replaced stays his. Dana joins and sets her portrait once (Mates and Chat). Rich books a show at the
// venue, makes a flyer from the group photo, switches to the venue artwork, previews it at phone size, saves,
// reopens and sends it to band chat; Dana opens the received flyer. On a second gig he tries other images on that
// flyer only (a sample background, then an upload) — Home and the first flyer stay as they were. He changes the
// band photo from Home (WebP). Then he moves the first gig: the saved flyer keeps the old date, the gig card says
// "Update flyer", Dana's copy in chat says the gig moved; he makes a revised copy, saves version 2 and sends it;
// Dana sees which is current and the earlier one marked as replaced. Every send is Share → Band chat → Send (FLYER-ONE-SHARE).
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones emulated with Playwright (Galaxy-sized, 412×770);
//   - `samples=1` stands for the staging build's OOT_STAGING flag (it offers "Fill practice band");
//   - "a build from before practice artwork" is simulated by answering js/oot-practice-art.js with 404 for the first fill;
//   - image files are handed to the picker with setInputFiles (a person chooses them in Photos/Files);
//   - the flyer layout check reads the editor's last layout (window._ootFly.lastLayout) with page.evaluate;
//   - checks read Firestore with rules disabled (listDocs) to prove what was or wasn't written — the app never does;
//   - footage only: a tap marker is drawn where each tap lands (an init script; it changes nothing in the app).
//
// Outputs: OOT_WRITE_FLYERSTORY_SAMPLES=1 writes screenshots, the exported flyers and the editor previews to
// docs/audit/2026-11-29-app-audit/samples/flyerstory/. OOT_RECORD_FLYER_VIDEO=1 also records both phones and
// cuts the tutorial (Calendar → gig → Make flyer → preview → share → recipient opens it) to flyer-tutorial.mp4 there.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess } from './app-page.mjs';
import { homeMenuImage, homeMenuItem, journeys, editFromCard, flyerPanel, flyerDone, flyerShare, flyerText as J_flyerText, editorReady } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const VENUE = 'The Lantern Room at Harbor & Vine';
const WRITE = process.env.OOT_WRITE_FLYERSTORY_SAMPLES === '1' || process.env.OOT_RECORD_FLYER_VIDEO === '1';
const RECORD = process.env.OOT_RECORD_FLYER_VIDEO === '1';
const OUT = WRITE ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'flyerstory') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-flyerstory-'));
const VID = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-flyervid-'));
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const SIZE = { width: 412, height: 770 };
const CTX = { viewport: SIZE, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const VCTX = RECORD ? Object.assign({}, CTX, { recordVideo: { dir: VID, size: { width: 824, height: 1540 } } }) : CTX;
// Footage only: a ring where each tap lands, so a viewer sees what was tapped.
const TAPS = `addEventListener('pointerdown', function (e) {
  var d = document.createElement('div');
  d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:' + (e.clientX - 24) + 'px;top:' + (e.clientY - 24) + 'px;width:48px;height:48px;border-radius:50%;background:rgba(255,255,255,.30);border:3px solid rgba(255,215,94,.95);box-shadow:0 0 10px rgba(0,0,0,.6);transition:transform .5s ease-out,opacity .5s ease-out;';
  (document.body || document.documentElement).appendChild(d);
  setTimeout(function () { d.style.transform = 'scale(1.6)'; d.style.opacity = '0'; }, 120);
  setTimeout(function () { d.remove(); }, 800);
}, true);`;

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

/** A toast shown after `mark` (the page keeps every toast; an earlier one with the same words must not count). */
const toastMark = (page) => page.evaluate(() => window.__toasts.length);
async function nextToast(page, mark, pred, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const hit = (await page.evaluate((m) => window.__toasts.slice(m), mark)).find(pred);
    if (hit) return hit;
    await page.waitForTimeout(100);
  }
  throw new Error('toast not shown; saw: ' + JSON.stringify(await page.evaluate((m) => window.__toasts.slice(m), mark)));
}
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const pause = (page, ms) => (RECORD ? page.waitForTimeout(ms) : Promise.resolve());
const dayKey = (months, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(day); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0'); };
const longDate = (months, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(day); return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }); };
const shortDate = (months, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(day); return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
async function bandId() {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', BAND).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
async function fill(page, timeout = 60000) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  const msg = await page.innerText('#app-confirm');
  const mark = await toastMark(page);
  await page.click('#app-confirm-ok');
  const t = await nextToast(page, mark, (x) => x.text.startsWith('Practice band filled'), timeout);
  await page.waitForTimeout(500);
  return { confirm: msg, toast: t.text, ok: isSuccess(t) };
}
async function uploadIn(page, file) {
  await page.setInputFiles('#oot-media .med-file', path.join(FIX, file));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
}
async function saveMedia(page) {
  page.__mark = await toastMark(page);
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
}
/** Calendar → the day → the gig's card → details → Make flyer (or the saved flyer). */
async function openFlyer(page, { months, day }, beat = 0) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, months);
  await pause(page, beat);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await pause(page, beat);
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #r366-gig-flyer');
  await pause(page, beat);
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-canvas, #oot-flyer[data-view="saved"] .fly-saved-img');
  await page.waitForTimeout(900);
}
const flyerText = async (page) => { const x = await J_flyerText(page); delete x.catch; return x; };
const designPressed = async (page) => { await page.waitForTimeout(300); return page.$eval('#oot-flyer .fly-canvas', (c) => c.getAttribute('data-design')); };
async function pickStyle(page, design) { await flyerPanel(page, 'style'); await pause(page, 900); await page.click(`#oot-flyer-panel .fly-style[data-design="${design}"]`); await pause(page, 700); await flyerDone(page); }
async function saveFlyer(page, toast = 'Flyer saved') {
  const mark = await toastMark(page);
  await page.click('#oot-flyer .fly-save');
  await nextToast(page, mark, (t) => t.text.startsWith(toast) && isSuccess(t));
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-share');
}
async function sendFlyer(page) {
  await flyerShare(page);
  await pause(page, 1200);
  await page.click('#oot-flyer-share .fsh-chat');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  const msg = await page.innerText('#app-confirm');
  const mark = await toastMark(page);
  await page.click('#app-confirm-ok');
  await nextToast(page, mark, (t) => t.text === 'Flyer posted to band chat');
  return msg;
}
/** Every text line inside the page; the smallest size used for the date and the time. */
const layoutCheck = (page) => page.evaluate(() => {
  const L = _ootFly.lastLayout; const out = [];
  L.items.forEach((it) => it.lines.forEach((ln) => {
    const c = document.createElement('canvas').getContext('2d'); c.font = OOT_BAND_FLYER.fontFor(it);
    const w = c.measureText(ln).width; if (w > it.w + 1) out.push(it.key + ': "' + ln + '" ' + Math.round(w) + '>' + it.w);
  }));
  const size = (k) => { const it = L.items.find((i) => i.key === k); return it ? it.size : 0; };
  return { overflow: out, W: L.W, H: L.H, bottom: Math.max(...L.items.map((it) => it.y + it.lines.length * it.lineH)), warnings: L.warnings, band: size('band'), date: size('date'), time: size('time'), venue: size('venue'), lines: Object.fromEntries(L.items.map((i) => [i.key, i.lines])) };
});
/** Chat re-draws as portraits arrive: scroll to the last match, trying again if it was redrawn under us. */
async function scrollToLast(page, sel) {
  for (let i = 0; i < 10; i++) { try { await page.locator(sel).last().scrollIntoViewIfNeeded({ timeout: 1500 }); return; } catch (e) { await page.waitForTimeout(300); } }
  throw new Error('could not scroll to ' + sel);
}
const dataUrlToFile = (dataUrl, file) => fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
/** Chat as the recipient sees it: each flyer's caption and its state line. */
// Read in one step: $$eval finds the pictures, then reads them, and Chat can redraw in between (its captions then run together).
const chatFlyers = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#cmsgs img[alt="Flyer"]')).map((im) => {
  const bub = im.closest('div[style*="border-radius"]').parentElement;
  const st = bub.querySelector('.chat-flyer-state');
  return { state: st ? st.className.replace(/.*chat-flyer-(\w+).*/, '$1') : '', label: st ? st.textContent : '', caption: (bub.innerText || '').split('\n').filter(Boolean)[0] || '', shareSave: Array.from(bub.querySelectorAll('button')).some((b) => b.textContent === 'Share / Save'), src: im.src.slice(0, 60) };
}));

test('FS1 practice band artwork with one action (and again, adding nothing); portraits on Mates and Chat; a flyer from the group photo to venue artwork, saved, reopened, sent and opened by Dana; one flyer\'s own image; the gig moves and version 2 replaces it', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('FS-rich', [], RECORD ? TAPS : null, VCTX);
  const richT0 = Date.now();
  const dana = await J.phone('FS-dana', [], RECORD ? TAPS : null, VCTX);
  const danaT0 = Date.now();
  const page = rich.page, dp = dana.page;
  const cuts = [];

  // ── 1. A practice band filled on a build from before practice artwork (the art module isn't there) ──
  await page.route('**/js/oot-practice-art.js', (r) => r.fulfill({ status: 404, body: '' }));
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  const f0 = await fill(page);
  assert.match(f0.toast, /^Practice band filled — 2[6-9] songs, 2 setlists, 3 sample mates, 3 chat messages, 0 images, 0 profile photos$/, f0.toast);
  const B = await bandId();
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${B}/media`)).length, 0, 'the old build adds no images');

  // ── 2. This build: one action adds only the missing artwork ──
  await page.unroute('**/js/oot-practice-art.js');
  await page.reload(); await J.homeShows(page, BAND);
  const f1 = await fill(page, 90000);
  assert.match(f1.confirm, /sample artwork drawn for this app — a transparent logo, a wide group photo, a venue photo with its venue, two flyer backgrounds and a profile photo for each sample mate/);
  assert.match(f1.confirm, /images you replaced or reframed stay as they are/);
  assert.equal(f1.toast, 'Practice band filled — 0 songs, 0 setlists, 0 sample mates, 0 chat messages, 8 images, 3 profile photos');
  let media = await listDocs(testEnv, `bands/${B}/media`);
  const byCredit = (c) => Object.keys(media).find((k) => media[k].credit === 'Practice sample · ' + c);
  const ids = { logo: byCredit('Logo'), group: byCredit('Group photo'), venue: byCredit('Venue photo'), neon: byCredit('Neon night background'), sunset: byCredit('Sunset background') };
  for (const [k, v] of Object.entries(ids)) assert.ok(v, 'sample ' + k);
  assert.equal(media[ids.logo].hasAlpha, true, 'the logo is transparent'); assert.equal(media[ids.logo].mime, 'image/png');
  assert.equal(media[ids.group].width / media[ids.group].height, 2.4, 'a wide group photo');
  assert.ok(Object.values(media).every((m) => m.source === 'sample'), 'every sample marked as sample');
  assert.equal(Object.values(media).filter((m) => m.kind === 'portrait').length, 3);
  let branding = (await listDocs(testEnv, `bands/${B}/branding`)).current;
  assert.equal(branding.homePhoto.assetId, ids.group, 'Home: the group photo (the band had none)');
  assert.equal(branding.logo.assetId, ids.logo, 'logo (the band had none)');
  const venues = Object.values(await listDocs(testEnv, `bands/${B}/venues`));
  assert.deepEqual(venues.map((v) => [v.name, v.artworkAssetId, v.artworkApproved]), [[VENUE, ids.venue, true]], 'the fictional venue with its photo as approved artwork');
  const mates = Object.values(await listDocs(testEnv, `bands/${B}/members`)).filter((m) => m.sample);
  assert.equal(mates.filter((m) => m.portraitAssetId).length, 3, 'each sample mate has a portrait');
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  await shot(page, 'fs1-a-home-after-fill');
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForFunction(() => document.querySelectorAll('#sc-band .band-member-photo-tap img[src^="data:image"]').length === 3, null, { timeout: 20000 });
  await shot(page, 'fs1-b-mates-sample-portraits');

  // Rich reframes the Home photo (Change band photo → the sheet opens on it → Zoom in); running Fill again keeps it, adds nothing.
  await J.openTab(page, 'home', '#oot-home-photo');
  await homeMenuImage(page, 'home');
  await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  await page.fill('#oot-media .med-zoom', String(Math.min(1000, +(await page.getAttribute('#oot-media .med-zoom', 'data-fill')) + 150)));
  await saveMedia(page);
  await nextToast(page, page.__mark, (t) => t.text.startsWith('Band photo saved'));
  media = await listDocs(testEnv, `bands/${B}/media`);
  const reframed = JSON.stringify(media[ids.group].crops.home);
  assert.ok(media[ids.group].crops.home.zoom > 1.05 && media[ids.group].crops.home.fit === false, 'zoomed in past filling the frame: ' + reframed);
  const f2 = await fill(page);
  assert.equal(f2.toast, 'Practice band filled — 0 songs, 0 setlists, 0 sample mates, 0 chat messages, 0 images, 0 profile photos');
  media = await listDocs(testEnv, `bands/${B}/media`);
  assert.equal(Object.keys(media).length, 8, 'no duplicates');
  assert.equal(JSON.stringify(media[ids.group].crops.home), reframed, 'his framing kept');
  assert.equal((await listDocs(testEnv, `bands/${B}/branding`)).current.homePhoto.assetId, ids.group);

  // ── 3. Dana joins and sets her portrait once (Mates ⋮ → My portrait, a JPEG) ──
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', BAND);
  await J.openTab(dp, 'band', '#band-roster-menu-btn');
  await dp.click('#band-roster-menu-btn');
  await dp.locator('.songs-sheet-btn', { hasText: 'My profile photo' }).click();
  await dp.waitForSelector('#oot-media[data-slot="portrait"]');
  assert.equal(await dp.innerText('#oot-media .med-where'), 'Shows next to your name on Mates and in Chat in ' + BAND + '.');
  await uploadIn(dp, 'portrait-avery.jpg');
  await saveMedia(dp);
  await nextToast(dp, dp.__mark, (t) => t.text === 'Profile photo saved');
  // Rich sees it on Mates and in Chat.
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForFunction(() => document.querySelectorAll('#sc-band .band-member-photo-tap img[src^="data:image"]').length === 4, null, { timeout: 20000 });
  await J.openTab(page, 'chat', '#chat-threads .chat-member-row');
  await page.waitForSelector('#chat-threads .chat-member-row:has-text("Dana") img[src^="data:image"]', { timeout: 20000 });
  await shot(page, 'fs1-c-rich-chat-dana-portrait');

  // ── 4. A show at the venue: Calendar → New gig ──
  await J.addGig(page, { months: 1, day: 12, name: 'Friday Night Fictional', venue: VENUE, settime: '8' });
  await J.addGig(page, { months: 1, day: 26, name: 'Late Set Session', venue: VENUE, settime: '9:30p' });
  await dp.reload(); await J.homeShows(dp, BAND);
  await J.openTab(dp, 'home', '#home-menu-btn');

  // ── 5. The tutorial: Calendar → gig → Make flyer → preview → save → reopen → share ──
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await page.evaluate(() => window.scrollTo(0, 0));
  cuts.push({ who: 'rich', start: (Date.now() - richT0) / 1000 });
  await pause(page, 1500);
  await openFlyer(page, { months: 1, day: 12 }, 900);
  let t = await flyerText(page);
  assert.deepEqual(t, { band: BAND, date: longDate(1, 12), time: 'Show 8:00 PM', venue: VENUE, address: '418 Marigold Street, Fairview', message: '' });
  assert.equal(await designPressed(page), 'band-photo', 'starts from the band photo (the group photo)');
  assert.equal(await page.evaluate(() => _ootFly.bg), ids.group);
  await page.locator('#oot-flyer .fly-canvas').scrollIntoViewIfNeeded();
  await pause(page, 1800);
  let lay = await layoutCheck(page);
  assert.deepEqual(lay.overflow, [], 'long band and venue names fit (band photo)');
  await page.locator('#oot-flyer .fly-canvas').screenshot({ path: path.join(OUT, 'fs1-preview-group-photo.png') });
  await pickStyle(page, 'venue-art');
  await page.waitForFunction(() => document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-design') === 'venue-art', null, { timeout: 15000 });
  await page.waitForTimeout(500);
  assert.equal((await page.innerText('#oot-flyer .fly-warn')).trim(), '', 'the venue\'s approved artwork, nothing missing');
  assert.equal(await page.getAttribute('#oot-flyer .fly-canvas', 'data-format'), 'phone', 'phone-size preview');
  await page.locator('#oot-flyer .fly-canvas').scrollIntoViewIfNeeded();
  await pause(page, 2200);
  lay = await layoutCheck(page);
  assert.deepEqual(lay.overflow, [], 'long names fit (venue artwork)');
  assert.ok(lay.bottom <= lay.H, 'text inside the page');
  assert.ok(lay.date >= 0.045 * lay.W && lay.time >= 0.04 * lay.W, 'date and time readable at phone size: ' + lay.date + '/' + lay.time + ' px of ' + lay.W);
  const designChecks = { phone: lay };
  await page.locator('#oot-flyer .fly-canvas').screenshot({ path: path.join(OUT, 'fs1-preview-venue-art.png') });
  // Where Save, the tools (⋮ → Flyer options) and Close sit: on screen without scrolling (FLYER-B: Save at the foot).
  const rect = (s) => page.evaluate((q) => { const b = document.querySelector(q).getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width) }; }, s);
  designChecks.controls = { close: await rect('#oot-flyer .fly-close'), tools: await rect('#oot-flyer .fly-more'), save: await rect('#oot-flyer .fly-save') };
  const C = designChecks.controls;
  assert.ok(C.save.bottom <= SIZE.height && C.save.h >= 44 && C.tools.h >= 44 && C.close.h >= 40, 'Save, the tools and × in reach without scrolling: ' + JSON.stringify(C));
  await saveFlyer(page);
  await pause(page, 1200);
  designChecks.controls.share = await rect('#oot-flyer .fly-share');
  assert.ok(designChecks.controls.share.h >= 44 && designChecks.controls.share.bottom <= 770, 'Share flyer in reach');
  // Close and reopen from the Calendar: the saved flyer, version 1.
  await page.click('#oot-flyer .fly-close');
  await pause(page, 600);
  await openFlyer(page, { months: 1, day: 12 }, 500);
  assert.match((await page.innerText('#oot-flyer .fly-status')).replace(/\s+/g, ' '), /^✓ Saved · by Rich Tap Share to send it to the band chat or other apps\.$/, 'the saved confirmation sits by the header, and points to Share (FLYER-ONE-SHARE)');
  assert.match(await page.innerText('#oot-flyer .fly-saved-note'), /Changing the band photo later won't change it\./);
  assert.equal(await page.evaluate(() => _ootFly.design), 'venue-art');
  await pause(page, 600);
  await page.click('#oot-flyer .fly-saved-tap');
  await page.waitForSelector('#oot-flyer-view img.fly-export');
  await pause(page, 2500);
  await shot(page, 'fs1-d-open-saved-flyer');
  await page.click('#oot-flyer-view .fly-view-close');
  const confirm1 = await sendFlyer(page);
  assert.match(confirm1, /This posts the saved flyer \(The Lantern Room at Harbor & Vine\) to Fictional Fridays Practice's band chat\./);
  await pause(page, 1500);
  cuts.push({ who: 'rich', end: (Date.now() - richT0) / 1000 });
  let flyers = await listDocs(testEnv, `bands/${B}/flyers`);
  const gigA = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e.title === 'Friday Night Fictional')[0];
  const gigB = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e.title === 'Late Set Session')[0];
  const v1 = flyers['gig-' + gigA];
  assert.deepEqual([v1.version, v1.design, v1.venueArtAssetId, v1.text.date], [1, 'venue-art', ids.venue, longDate(1, 12)]);
  dataUrlToFile(v1.export, path.join(OUT, 'fs1-export-v1-phone.jpg'));

  // ── 6. Dana opens the received flyer ──
  cuts.push({ who: 'dana', start: (Date.now() - danaT0) / 1000 });
  await dp.waitForSelector('#app-banner:visible', { timeout: 4000 }).catch(() => {});
  await pause(dp, 1000);
  // The banner Dana's phone shows for the new chat message, if it's still up: tap it; otherwise Chat → band chat.
  const banner = dp.locator('#app-banner:visible', { hasText: 'band chat' });
  let viaBanner = false;
  if (await banner.count()) { await banner.click({ position: { x: 60, y: 30 } }).then(() => { viaBanner = true; }, () => {}); }
  if (viaBanner) { try { await dp.waitForSelector('#chat-thread-screen', { state: 'visible', timeout: 5000 }); } catch (e) { viaBanner = false; } }
  if (!viaBanner) await J.openBandChat(dp);
  await dp.waitForSelector('#cmsgs img[alt="Flyer"]', { timeout: 20000 });
  await scrollToLast(dp, '#cmsgs .chat-flyer-current');
  await pause(dp, 1800);
  let cf = await chatFlyers(dp);
  assert.deepEqual(cf.map((f) => [f.state, f.label]), [['current', 'Current flyer · ' + shortDate(1, 12)]]);
  assert.equal(cf[0].caption, '📢 ' + VENUE + ' — ' + longDate(1, 12) + ' · Show 8:00 PM');
  assert.equal(cf[0].shareSave, false, 'a flyer has no text Share / Save button: tap the image');
  await shot(dp, 'fs1-e-dana-chat-flyer-v1');
  await dp.locator('#cmsgs img[alt="Flyer"]').last().click();
  await dp.waitForSelector('#img-lightbox', { state: 'visible' });
  assert.equal(await dp.getAttribute('#img-lightbox-img', 'src'), v1.export, 'Dana opens the exact image Rich saved');
  await pause(dp, 3000);
  await shot(dp, 'fs1-f-dana-opens-flyer');
  cuts.push({ who: 'dana', end: (Date.now() - danaT0) / 1000 });
  await dp.evaluate(() => _closeImageLightbox());

  // ── 7. One flyer's own image: the second gig tries a sample background, then an upload ──
  await openFlyer(page, { months: 1, day: 26 });
  await flyerPanel(page, 'photo');
  assert.equal(await page.innerText('#oot-flyer-panel .med-where'), 'Changes only this flyer. Home, profile photos and other flyers keep their photos.');
  await page.waitForSelector('#oot-flyer-panel .flp-assets .med-asset');
  const picks = await page.$$eval('#oot-flyer-panel .med-asset', (bs) => bs.map((b) => b.getAttribute('aria-label')));
  assert.deepEqual(picks, ['Group photo (sample), on this flyer, band photo on Home', 'Sunset background (sample)', 'Neon night background (sample)', 'Venue photo (sample)'], 'one thumbnail per photo, no duplicates, no portraits or logos');
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#oot-flyer-panel .med-thumb')).every((t) => /url\(/.test(t.style.backgroundImage)), null, { timeout: 15000 });
  await shot(page, 'fs1-g-image-for-this-flyer');
  await page.locator('#oot-flyer-panel .med-asset', { hasText: 'Sunset background' }).click();
  await flyerDone(page);
  await page.waitForTimeout(900);
  assert.equal(await page.evaluate(() => _ootFly.bg), ids.sunset);
  assert.equal(await designPressed(page), 'band-photo', 'still the photo layout, now with this flyer\'s own image');
  await page.locator('#oot-flyer .fly-canvas').screenshot({ path: path.join(OUT, 'fs1-preview-sunset.png') });
  // An iPhone HEIC photo is explained; a transparent PNG goes in.
  await flyerPanel(page, 'photo');
  await page.click('#oot-flyer-panel .fly-upload');
  await page.waitForSelector('#oot-media[data-slot="artwork"]');
  assert.equal(await page.innerText('#oot-media .med-where'), 'Saved with ' + BAND + '\'s images for flyers.');
  await page.setInputFiles('#oot-media .med-file', path.join(FIX, 'phone-photo.heic'));
  assert.equal(await page.innerText('#oot-media .med-error'), 'This photo is in HEIC format, which the app can\'t read yet.');
  assert.match(await page.innerText('#oot-media .med-help-format'), /On iPhone, go to Settings → Camera → Formats, choose Most Compatible, then take the photo again/);
  assert.equal(await page.isDisabled('#oot-media .med-save'), true);
  await shot(page, 'fs1-h-heic-guidance');
  await uploadIn(page, 'wide-wordmark.png');
  await saveMedia(page);
  await nextToast(page, page.__mark, (x) => x.text === 'Artwork saved');
  await page.waitForTimeout(900);
  media = await listDocs(testEnv, `bands/${B}/media`);
  const pngId = await page.evaluate(() => _ootFly.bg);
  assert.deepEqual([media[pngId].kind, media[pngId].mime, media[pngId].hasAlpha], ['artwork', 'image/png', true], 'a transparent PNG stays transparent');
  // Back to the sunset background for this flyer, and save it.
  await page.waitForSelector('#oot-flyer-panel .flp-assets .med-asset');
  assert.equal(await page.locator('#oot-flyer-panel .med-asset').count(), 5, 'the upload added one thumbnail');
  await page.locator('#oot-flyer-panel .med-asset', { hasText: 'Sunset background' }).click();
  await flyerDone(page);
  await page.waitForTimeout(700);
  lay = await layoutCheck(page);
  assert.deepEqual(lay.overflow, []);
  await saveFlyer(page);
  flyers = await listDocs(testEnv, `bands/${B}/flyers`);
  assert.equal(flyers['gig-' + gigB].backgroundAssetId, ids.sunset);
  dataUrlToFile(flyers['gig-' + gigB].export, path.join(OUT, 'fs1-export-second-gig-sunset.jpg'));
  assert.equal((await listDocs(testEnv, `bands/${B}/branding`)).current.homePhoto.assetId, ids.group, 'Home unchanged');
  assert.equal(flyers['gig-' + gigA].export, v1.export, 'the first flyer unchanged');
  await page.click('#oot-flyer .fly-close');

  // ── 8. Change band photo from Home with a WebP image: Home changes, saved flyers don't; Fill keeps it ──
  await J.openTab(page, 'home', '#oot-home-photo');
  await homeMenuImage(page, 'home');
  await uploadIn(page, 'bravo-ai-artwork.webp');
  await saveMedia(page);
  await nextToast(page, page.__mark, (x) => x.text === 'Band photo saved — it\'s on everyone\'s Home');
  branding = (await listDocs(testEnv, `bands/${B}/branding`)).current;
  const webpId = branding.homePhoto.assetId;
  media = await listDocs(testEnv, `bands/${B}/media`);
  assert.deepEqual([media[webpId].kind, media[webpId].mime], ['photo', 'image/jpeg'], 'WebP read and kept (as JPEG: no transparency)');
  flyers = await listDocs(testEnv, `bands/${B}/flyers`);
  assert.equal(flyers['gig-' + gigA].export, v1.export, 'saved flyer A unchanged by the new band photo');
  assert.equal(flyers['gig-' + gigB].backgroundAssetId, ids.sunset, 'saved flyer B unchanged');
  const f3 = await fill(page);
  assert.equal(f3.toast, 'Practice band filled — 0 songs, 0 setlists, 0 sample mates, 0 chat messages, 0 images, 0 profile photos');
  assert.equal((await listDocs(testEnv, `bands/${B}/branding`)).current.homePhoto.assetId, webpId, 'the photo he chose stays on Home');
  await shot(page, 'fs1-i-home-webp-band-photo');

  // ── 9. The first gig moves to the 19th ──
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, 1);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: /^12$/ }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await editFromCard(page);
  await page.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(page);
  await page.fill('#gd-date', dayKey(1, 19));
  await page.click('#gig-detail-modal #r366-gig-save');
  await page.waitForSelector('#oot-edit-review .er-attn-fly', { timeout: 15000 });
  assert.match(await page.innerText('#oot-edit-review .er-attn-fly'), /Flyer still shows the old date\. After saving, update it from the gig’s card: Update flyer\./);
  await shot(page, 'fs1-j-save-move-review');
  await page.click('#oot-edit-review .er-save');
  await waitForToast(page, (x) => /^Saved — 1 bandmate told/.test(x.text), 15000);
  // The saved flyer is untouched (still the 12th) …
  flyers = await listDocs(testEnv, `bands/${B}/flyers`);
  assert.equal(flyers['gig-' + gigA].export, v1.export); assert.equal(flyers['gig-' + gigA].text.date, longDate(1, 12));
  // … the leader sees it on the gig's card …
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, 1);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: /^19$/ }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-ev-attn', { timeout: 15000 });
  assert.equal(await page.innerText('#cal-drawer .cal-ev-attn'), '⚠ Flyer still shows the old date — Update flyer');
  await shot(page, 'fs1-k-card-update-flyer');
  // … and Dana's copy in chat says the gig moved.
  await dp.waitForFunction(() => /Gig updated/.test(document.getElementById('cmsgs').innerText), null, { timeout: 20000 });
  await J.openTab(dp, 'cal', '#sc-cal .dc'); await J.openBandChat(dp);
  await dp.waitForSelector('#cmsgs .chat-flyer-moved', { timeout: 20000 });
  cf = await chatFlyers(dp);
  assert.deepEqual(cf.map((f) => [f.state, f.label]), [['moved', 'The gig moved to ' + shortDate(1, 19) + ' — this flyer shows the old date.']]);
  await scrollToLast(dp, '#cmsgs .chat-flyer-moved');
  await shot(dp, 'fs1-l-dana-chat-gig-moved');

  // ── 10. Update flyer → Make a revised copy → Save (version 2) → Send ──
  await page.click('#cal-drawer .cal-ev-attn');
  await page.waitForSelector('#oot-flyer .fly-review');
  assert.match(await page.innerText('#oot-flyer .fly-review'), /The gig changed — this flyer still shows the old details[\s\S]*Date: .* → /);
  await shot(page, 'fs1-m-flyer-needs-review');
  await page.click('#oot-flyer .fly-revise');
  await page.waitForSelector('#oot-flyer .fly-revising');
  assert.match(await page.innerText('#oot-flyer .fly-revising'), /Updated from the gig: date\./);
  assert.equal((await flyerText(page)).date, longDate(1, 19));
  lay = await layoutCheck(page);
  assert.deepEqual(lay.overflow, []);
  await page.locator('#oot-flyer .fly-canvas').screenshot({ path: path.join(OUT, 'fs1-preview-v2.png') });
  await saveFlyer(page, 'Revised flyer saved — version 2 (version 1 is kept)');
  // FLYER-ONE-SHARE (Dec 26): the saved notice points to Share, the one way to send it; no second Send button.
  assert.match((await page.innerText('#oot-flyer .fly-status')).replace(/\s+/g, ' '), /^✓ Saved · version 2 · by .+ Tap Share to send it to the band chat or other apps\.$/);
  assert.equal(await page.locator('#oot-flyer .fly-send-now, #oot-flyer .fly-send-offer').count(), 0);
  await shot(page, 'fs1-m2-saved-v2-share');
  const confirm2 = await sendFlyer(page);
  assert.match(confirm2, /This posts the saved flyer/);
  flyers = await listDocs(testEnv, `bands/${B}/flyers`);
  const v2 = flyers['gig-' + gigA];
  assert.deepEqual([v2.version, v2.text.date, v2.previous.map((p) => p.version)], [2, longDate(1, 19), [1]]);
  assert.equal(flyers['gig-' + gigA + '__v1'].export, v1.export, 'version 1 kept');
  dataUrlToFile(v2.export, path.join(OUT, 'fs1-export-v2-phone.jpg'));

  // ── 11. Dana: which one is current ──
  await dp.waitForFunction(() => document.querySelectorAll('#cmsgs img[alt="Flyer"]').length === 2, null, { timeout: 20000 });
  cf = await chatFlyers(dp);
  assert.deepEqual(cf.map((f) => [f.state, f.label]), [
    ['replaced', 'Older flyer — replaced by version 2 (' + shortDate(1, 19) + ') below'],
    ['current', 'Current flyer · ' + shortDate(1, 19) + ' · version 2']]);
  assert.equal(cf[1].caption, '📢 Updated flyer (version 2) · ' + VENUE + ' — ' + longDate(1, 19) + ' · Show 8:00 PM');
  const srcs = await dp.$$eval('#cmsgs img[alt="Flyer"]', (els) => els.map((e) => e.src));
  assert.deepEqual(srcs, [v1.export, v2.export], 'the earlier attachment is still the version-1 image; the new one is version 2');
  await scrollToLast(dp, '#cmsgs .chat-flyer-current');
  await shot(dp, 'fs1-n-dana-chat-v2-current');
  await scrollToLast(dp, '#cmsgs .chat-flyer-replaced');
  await shot(dp, 'fs1-o-dana-chat-v1-replaced');
  await dp.locator('#cmsgs .chat-flyer-gig').last().click();
  await dp.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title', { timeout: 15000 });
  assert.match(await dp.innerText('#gig-detail-modal.on #gd-body'), new RegExp(shortDate(1, 19).split(', ')[1]));

  // ── Side by side: the editor preview and the exported image Dana receives ──
  if (WRITE) {
    const side = await browser.newPage({ viewport: { width: 1200, height: 740 } });
    const b64 = (f) => 'data:image/' + (f.endsWith('.png') ? 'png' : 'jpeg') + ';base64,' + fs.readFileSync(path.join(OUT, f)).toString('base64');
    await side.setContent(`<body style="margin:0;background:#111;color:#eee;font:16px sans-serif;display:flex;gap:24px;padding:24px">
      <figure style="margin:0;flex:1"><img src="${b64('fs1-preview-venue-art.png')}" style="width:100%"><figcaption>Editor preview (phone size), as Rich sees it before saving</figcaption></figure>
      <figure style="margin:0;flex:1"><img src="${b64('fs1-export-v1-phone.jpg')}" style="width:100%"><figcaption>Exported flyer (1080×1920 JPEG) — the image posted to band chat</figcaption></figure>
      <figure style="margin:0;flex:1"><img src="${b64('fs1-export-v2-phone.jpg')}" style="width:100%"><figcaption>Version 2 after the gig moved to the 19th</figcaption></figure></body>`);
    await side.screenshot({ path: path.join(OUT, 'fs1-preview-vs-export.png'), fullPage: true });
    await side.close();
    fs.writeFileSync(path.join(OUT, 'fs1-design-checks.json'), JSON.stringify(designChecks, null, 2));
  }

  const vr = RECORD ? await page.video().path() : null, vd = RECORD ? await dp.video().path() : null;
  await rich.ctx.close(); await dana.ctx.close();
  if (RECORD) {
    const seg = (who) => [cuts.find((c) => c.who === who && c.start != null).start, cuts.find((c) => c.who === who && c.end != null).end];
    const [rs, re] = seg('rich'), [ds, de] = seg('dana');
    const parts = [[vr, rs, re, 'a.mp4'], [vd, ds, de, 'b.mp4']];
    for (const [src, s, e, o] of parts) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(Math.max(0, s - 0.2)), '-to', String(e), '-i', src, '-an', '-vf', 'scale=824:1540,fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', path.join(VID, o)]);
    fs.writeFileSync(path.join(VID, 'list.txt'), "file 'a.mp4'\nfile 'b.mp4'\n");
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(VID, 'list.txt'), '-c', 'copy', path.join(OUT, 'flyer-tutorial.mp4')]);
    fs.writeFileSync(path.join(OUT, 'flyer-tutorial-cuts.json'), JSON.stringify({ rich: [rs, re], dana: [ds, de] }, null, 2));
  }
});

// ── FS2 (SHARE-ONE-MATE): the flyer to one bandmate ──
// Pat Rivera leads "Fictional Tidewater Four"; Sam Ortiz and Jo Park join with the invitation link. Pat books a gig,
// makes and saves its flyer, then Share flyer → Send to a member… → Sam. Sam finds it in his chat with Pat; Jo finds
// it in neither the band chat nor her chat with Pat.
// Shortcuts beyond the ones named at the top of this file: light mode for screenshots is switched with the app's own
// toggleDarkMode through page.evaluate (OOT_THREE_SHOTS=<dir> saves the dark and light screenshots there).
const SHOTS3 = process.env.OOT_THREE_SHOTS || '';
async function themeShots3(page, name) {
  if (!SHOTS3) return;
  fs.mkdirSync(SHOTS3, { recursive: true });
  for (const mode of ['dark', 'light']) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }, mode);
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS3, name + '-' + mode + '.png') });
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
}

test('FS2 Share flyer → Send to a member…: Pat sends the flyer to Sam alone; Sam sees it in his chat with Pat, Jo sees it nowhere', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const BAND2 = 'Fictional Tidewater Four';
  const pat = await J.phone('FS2-pat', [], null, CTX);
  const page = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@tidewater.example.test', BAND2);
  const sam = await J.phone('FS2-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(page), 'Sam Ortiz', 'sam@tidewater.example.test', BAND2);
  const jo = await J.phone('FS2-jo', [], null, CTX);
  await J.join(jo, await J.inviteLink(page), 'Jo Park', 'jo@tidewater.example.test', BAND2);
  let B = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', BAND2).get(); B = qs.docs[0].id; });

  // Pat: a gig, its flyer (the composed poster as it opens), saved.
  await J.addGig(page, { months: 1, day: 14, name: 'Tidewater Friday', venue: 'The Copper Kettle', settime: '8' });
  await openFlyer(page, { months: 1, day: 14 });
  await saveFlyer(page);

  // Share flyer: Band chat, then One bandmate right under it, in the same row style (FLYER-SHARE-SHEET).
  await flyerShare(page);
  const acts = await page.$$eval('#oot-flyer-share .fsh-send .fsh-row', (bs) => bs.map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(acts.slice(0, 2), ['Band chat Everyone in ' + BAND2 + ' sees it', 'One bandmate Into your chat with them']);
  await page.locator('#oot-flyer-share .fsh-dm').scrollIntoViewIfNeeded();
  await themeShots3(page, 'flyer-send-to-member');
  await page.click('#oot-flyer-share .fsh-dm');
  // The same picker the setlist share sheet uses: everyone but Pat.
  await page.waitForSelector('#share-chooser-overlay');
  const names = await page.$$eval('#share-chooser-overlay button', (bs) => bs.filter((b) => b.children.length >= 2).map((b) => b.lastElementChild.textContent.trim()));
  assert.deepEqual(names.sort(), ['Jo Park', 'Sam Ortiz'], 'Sam and Jo to choose from');
  await themeShots3(page, 'flyer-member-picker');
  await page.locator('#share-chooser-overlay button', { hasText: 'Sam Ortiz' }).click();
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /This sends the saved flyer \(The Copper Kettle\) to Sam Ortiz only, in your chat with them\./);
  const mark = await toastMark(page);
  await page.click('#app-confirm-ok');
  await nextToast(page, mark, (t) => t.text === 'Flyer sent to Sam Ortiz' && isSuccess(t));

  // Written once, to the Pat–Sam conversation only; nothing in band chat.
  const band = Object.values(await listDocs(testEnv, `bands/${B}/messages`)).filter((m) => m.imageKind === 'flyer');
  assert.equal(band.length, 0, 'not posted to band chat');
  const saved = Object.values(await listDocs(testEnv, `bands/${B}/flyers`))[0];

  // Sam: his chat with Pat shows the flyer, current, and it opens the exact image Pat saved.
  await J.openDm(sam.page, 'Pat Rivera');
  await sam.page.waitForSelector('#cmsgs img[alt="Flyer"]', { timeout: 20000 });
  await scrollToLast(sam.page, '#cmsgs img[alt="Flyer"]');
  const cf = await chatFlyers(sam.page);
  assert.equal(cf.length, 1);
  assert.match(cf[0].caption, /^📢 The Copper Kettle — /);
  assert.equal(cf[0].state, 'current');
  await sam.page.locator('#cmsgs img[alt="Flyer"]').last().click();
  await sam.page.waitForSelector('#img-lightbox', { state: 'visible' });
  assert.equal(await sam.page.getAttribute('#img-lightbox-img', 'src'), saved.export, 'Sam opens the flyer Pat saved');
  if (SHOTS3) await sam.page.screenshot({ path: path.join(SHOTS3, 'flyer-sam-chat-with-pat.png') });

  // Jo: no flyer in band chat, none in her chat with Pat.
  await J.openBandChat(jo.page);
  await jo.page.waitForTimeout(1500);
  assert.equal(await jo.page.locator('#cmsgs img[alt="Flyer"]').count(), 0, 'Jo\'s band chat has no flyer');
  await J.openDm(jo.page, 'Pat Rivera');
  await jo.page.waitForTimeout(1500);
  assert.equal(await jo.page.locator('#cmsgs img[alt="Flyer"]').count(), 0, 'Jo\'s chat with Pat has no flyer');

  for (const s of [pat, sam, jo]) await s.ctx.close();
});
