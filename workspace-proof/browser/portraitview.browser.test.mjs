// Browser story PV1 (PV-1, PROFILE-PHOTO): one tap on a musician's profile photo shows it large, on Mates and in Chat.
// Pat (bandleader) adds his profile photo from Mates; Sam joins and adds his. Ed Brooks came over from the original app
// with his photo and has no account yet. On Sam's phone: Mates → tap Sam's own photo → the photo large with
// "Change my profile photo", which opens the photo first, the picture choices, credit and Save underneath; tap Pat's
// photo → Pat's photo large, nothing to change; tap Ed's → Ed's photo large, nothing to change. In Chat the same tap
// works on a message's profile photo and on the conversation's header. On Pat's phone, Ed's photo opens large with
// "Change profile photo" (a leader sets the photo of a musician who has no account), while Sam's opens large with
// nothing to change.
// Phone-size screenshots (390×844) of each go to docs/.../samples/portrait-view/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED: Ed's roster entry and his photo from the original app are written straight into the band (rules off),
//     standing in for the band's copy from the original app (the picture is a fictional image, not a person);
//   - pictures are handed to the file picker with Playwright's setInputFiles (a person picks them on the phone);
//   - the zoom slider is set with Playwright's fill (a person drags it);
//   - the band-start approval is off (composeBrowserRules default; proved in R24/UPG6).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, seed } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const FIX = path.join(HERE, 'fixtures', 'media');
const SHOTS = path.join(HERE, '..', '..', 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'portrait-view');
let testEnv, server, browser;
const J = journeys(() => server);

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  fs.mkdirSync(SHOTS, { recursive: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

/** Ed's photo as the original app's copy carries it: a 480×480 portrait rendition (a fictional picture). */
function edRendition() {
  const out = execFileSync('python3', ['-c', 'import sys,io,base64\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGB").resize((480,480))\nb=io.BytesIO();im.save(b,"JPEG",quality=85)\nprint(base64.b64encode(b.getvalue()).decode())', path.join(FIX, 'venue-harbor-lights.png')]);
  return 'data:image/jpeg;base64,' + String(out).trim();
}

const card = (page, name) => page.locator('#ml .mc', { hasText: name }).first();
async function addMyPortrait(page, name) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await card(page, name).locator('.band-member-photo-tap').click();
  await page.click('#oot-portrait-view .pv-change:has-text("Add my profile photo")');
  await page.waitForSelector('#oot-media[data-slot="portrait"]');
  await page.setInputFiles('#oot-media .med-file', path.join(FIX, 'portrait-avery.jpg'));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
  await page.waitForSelector(`#ml .mc:has-text("${name}") .band-member-photo-tap img[src^="data:image"]`, { timeout: 20000 });
}

/** What the open preview shows: the picture's size against the phone, whether all of it shows, and the controls. */
async function measure(page, sel) {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    const img = root.querySelector('.pv-photo, .med-portrait-cur');
    const r = img.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    const cs = getComputedStyle(img);
    const save = root.querySelector('.med-save'), pick = root.querySelector('.med-pick');
    const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
    return {
      tag: img.tagName, src: img.tagName === 'IMG' ? img.getAttribute('src').slice(0, 30) : '',
      natural: img.tagName === 'IMG' ? [img.naturalWidth, img.naturalHeight] : null,
      width: Math.round(r.width), frac: +(r.width / vw).toFixed(2), centred: Math.abs((r.left + r.right) / 2 - vw / 2) < 3,
      fit: cs.objectFit, topOfPanel: Math.round(r.top), vh,
      save: box(save), pick: box(pick), text: root.innerText
    };
  }, sel);
}
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });

test('PV1 one tap on a portrait shows it large on Mates and in Chat; the picture controls only where that person may change it', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const vctx = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const pat = await J.phone('PV-pat', [], null, vctx);
  await J.startBand(pat, 'Pat Rivera', 'pat.pv@example.test', 'Harbor Street Band');
  const band = await pat.page.evaluate(() => _ootBandIdNow());   // read-only probe
  const link = await J.inviteLink(pat.page);
  const sam = await J.phone('PV-sam', [], null, vctx);
  await J.join(sam, link, 'Sam Okafor', 'sam.pv@example.test', 'Harbor Street Band');
  await addMyPortrait(pat.page, 'Pat Rivera');
  await addMyPortrait(sam.page, 'Sam Okafor');
  const ed = edRendition();
  await seed(testEnv, [   // SEEDED: the band's copy from the original app
    [`bands/${band}/members/r968-2`, { name: 'Ed Brooks', inst: 'Bass', status: 'active', sample: true, r968Id: 2, portraitAssetId: 'r968-portrait-2' }],
    [`bands/${band}/media/r968-portrait-2`, { kind: 'portrait', mime: 'image/jpeg', width: 480, height: 480, hasAlpha: false, uploadedBy: 'migration', createdAt: 1, rights: true, credit: 'Original app', source: 'upload', parts: 1, crops: {}, renditions: { portrait: 'r968-portrait-2__portrait_1' }, updatedBy: 'migration', updatedAt: 1 }],
    [`bands/${band}/mediaData/r968-portrait-2__portrait_1`, { assetId: 'r968-portrait-2', part: 0, data: ed, mime: 'image/jpeg', createdBy: 'migration' }],
    [`bands/${band}/mediaData/r968-portrait-2__orig__0`, { assetId: 'r968-portrait-2', part: 0, data: ed, mime: 'image/jpeg', createdBy: 'migration' }]
  ]);
  for (const s of [pat, sam]) { await s.page.reload(); await J.homeShows(s.page, 'Harbor Street Band'); }

  const results = {};
  const sp = sam.page;
  await J.openTab(sp, 'band', '#band-roster-menu-btn');
  for (const n of ['Pat Rivera', 'Sam Okafor', 'Ed Brooks']) await sp.waitForSelector(`#ml .mc:has-text("${n}") .band-member-photo-tap img[src^="data:image"]`, { timeout: 20000 });

  // Sam's own photo: large, with Change my profile photo; that opens it large at the top, then the choices, credit and Save.
  await card(sp, 'Sam Okafor').locator('.band-member-photo-tap').click();
  await sp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
  assert.match(await sp.innerText('#oot-portrait-view'), /Only you can change your profile photo/);
  await sp.click('#oot-portrait-view .pv-change:has-text("Change my profile photo")');
  await sp.waitForSelector('#oot-media[data-slot="portrait"] img.med-portrait-cur[src^="data:image"]');
  const own = results.samOwnMates = await measure(sp, '#oot-media');
  assert.equal(own.tag, 'IMG');
  assert.ok(own.frac >= 0.45 && own.frac <= 0.6, 'about half the phone\'s width: ' + own.frac);
  assert.ok(own.centred, 'centred');
  assert.equal(own.fit, 'contain', 'the whole picture shows');
  assert.ok(own.pick && own.pick.top > own.topOfPanel, 'the picture choices are under the photo');
  assert.match(own.text, /Add a photo credit/);
  assert.ok(own.save, 'Save is there');
  await shot(sp, 'mates-own-sam');
  await sp.click('#oot-media .med-close');
  await sp.waitForSelector('#oot-media', { state: 'detached' });

  // PORTRAIT-FULL + PORTRAIT-REFRAME: the photo opens nearly full screen; Reframe my photo moves and zooms the photo
  // Sam already has (no new picture), and Mates shows the new framing at once.
  await card(sp, 'Sam Okafor').locator('.band-member-photo-tap').click();
  await sp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
  const big = results.samOwnFull = await measure(sp, '#oot-portrait-view');
  assert.ok(big.frac >= 0.85 && big.centred, 'nearly the full width of the phone: ' + big.frac);
  await shot(sp, 'mates-own-sam-full');
  const before = await sp.getAttribute('#ml .mc:has-text("Sam Okafor") .band-member-photo-tap img', 'src');
  await sp.click('#oot-portrait-view .pv-reframe:has-text("Reframe my photo")');
  await sp.waitForSelector('#oot-media[data-slot="portrait"] .med-stage', { state: 'visible', timeout: 20000 });
  assert.equal(await sp.isVisible('#oot-media .med-new-only'), false, 'no credit or rights note: it is the same photo');
  assert.ok(await sp.isVisible('#oot-media .med-zoom'), 'Zoom is there');
  await sp.locator('#oot-media .med-zoom').fill('2');
  await shot(sp, 'mates-own-sam-reframe');
  await sp.click('#oot-media .med-save');
  await sp.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
  await sp.waitForFunction((b) => { const i = document.querySelector('#ml .mc .band-member-photo-tap img'); const all = [...document.querySelectorAll('#ml .mc')].find((c) => /Sam Okafor/.test(c.textContent)); const im = all && all.querySelector('.band-member-photo-tap img'); return im && im.src.startsWith('data:image') && im.src !== b; }, before, { timeout: 20000 });
  // Reopening Reframe starts from the saved framing, not from the start.
  await card(sp, 'Sam Okafor').locator('.band-member-photo-tap').click();
  await sp.click('#oot-portrait-view .pv-reframe');
  await sp.waitForSelector('#oot-media[data-slot="portrait"] .med-stage', { state: 'visible', timeout: 20000 });
  assert.equal(await sp.inputValue('#oot-media .med-zoom'), '2', 'the saved zoom comes back');
  await sp.click('#oot-media .med-close');
  await sp.waitForSelector('#oot-media', { state: 'detached' });
  assert.equal(await sp.isVisible('#app-confirm'), false, 'only opened, nothing changed: it just closes');
  // PHOTO-DISCARD: resized and not saved: the X asks first.
  await card(sp, 'Sam Okafor').locator('.band-member-photo-tap').click();
  await sp.click('#oot-portrait-view .pv-reframe');
  await sp.waitForSelector('#oot-media[data-slot="portrait"] .med-stage', { state: 'visible', timeout: 20000 });
  await sp.locator('#oot-media .med-zoom').fill('3');
  await sp.click('#oot-media .med-close');
  await sp.waitForSelector('#app-confirm', { state: 'visible' });
  assert.equal(await sp.innerText('#app-confirm-message'), "You changed this photo but haven't saved it.");
  await sp.click('#app-confirm-cancel');
  assert.equal(await sp.inputValue('#oot-media .med-zoom'), '3', 'Keep editing keeps the change');
  await sp.click('#oot-media .med-close');
  await sp.click('#app-confirm-ok');
  await sp.waitForSelector('#oot-media', { state: 'detached' });

  // Someone else's photo and Ed's (from the original app, no account yet): large, nothing to change.
  for (const [who, key, why] of [['Pat Rivera', 'samViewsPat', /Pat Rivera sets their own profile photo/], ['Ed Brooks', 'samViewsEd', /Ed Brooks hasn't joined the app yet, so a bandleader sets this profile photo/]]) {
    await card(sp, who).locator('.band-member-photo-tap').click();
    await sp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
    const m = results[key] = await measure(sp, '#oot-portrait-view');
    assert.ok(m.frac >= 0.85 && m.centred && m.fit === 'contain', who + ': nearly the full width, centred, whole: ' + JSON.stringify(m));
    assert.equal(await sp.locator('#oot-portrait-view .pv-reframe').count(), 0, 'no Reframe on someone else\'s photo');
    assert.equal(m.save, null, who + ': nothing to save');
    assert.match(m.text, new RegExp(who));
    assert.match(m.text, why);
    assert.equal(await sp.locator('#oot-portrait-view input[type=file]').count(), 0, 'no picture choices');
    assert.equal(await sp.locator('#oot-portrait-view .pv-change').count(), 0, 'no Change on someone else\'s photo');
    await shot(sp, 'mates-' + key);
    await sp.click('#oot-portrait-view .pv-close');
    await sp.waitForSelector('#oot-portrait-view', { state: 'detached' });
  }
  const edSrc = await sp.getAttribute('#ml .mc:has-text("Ed Brooks") .band-member-photo-tap img', 'src');
  assert.equal(edSrc, ed, 'Ed\'s photo is the one carried over from the original app');

  // Chat: Pat writes in the band chat; on Sam's phone, Pat's portrait beside it opens large. The header of a
  // conversation with Ed does the same.
  await J.openBandChat(pat.page);
  await pat.page.fill('#cin', 'Soundcheck at 6.');
  await pat.page.click('#send-btn');
  await J.openBandChat(sp);
  const av = sp.locator('#cmsgs .chat-pv-tap').first();
  await av.waitFor({ timeout: 20000 });
  assert.match(await av.getAttribute('aria-label'), /View Pat Rivera's profile photo/);
  await av.click();
  await sp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
  results.chatMessage = await measure(sp, '#oot-portrait-view');
  assert.ok(results.chatMessage.frac >= 0.85 && results.chatMessage.centred);
  await shot(sp, 'chat-message-pat');
  await sp.click('#oot-portrait-view .pv-close');
  await J.openDm(sp, 'Ed Brooks');
  await sp.locator('#chat-thread-screen .chat-pv-tap').first().click();
  await sp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
  results.chatHeaderEd = await measure(sp, '#oot-portrait-view');
  assert.match(results.chatHeaderEd.text, /Ed Brooks/);
  await shot(sp, 'chat-header-ed');
  await sp.click('#oot-portrait-view .pv-close');

  // Pat (bandleader): Ed's photo opens large with the controls underneath; Sam's opens large with nothing to change.
  const pp = pat.page;
  await J.openTab(pp, 'band', '#band-roster-menu-btn');
  await pp.waitForSelector('#ml .mc:has-text("Ed Brooks") .band-member-photo-tap img[src^="data:image"]', { timeout: 20000 });
  await card(pp, 'Ed Brooks').locator('.band-member-photo-tap').click();
  await pp.click('#oot-portrait-view .pv-change:has-text("Change profile photo")');
  await pp.waitForSelector('#oot-media[data-slot="portrait"] img.med-portrait-cur[src^="data:image"]');
  results.patEditsEd = await measure(pp, '#oot-media');
  assert.ok(results.patEditsEd.frac >= 0.45 && results.patEditsEd.save, 'large, with Save');
  assert.match(results.patEditsEd.text, /Shows next to Ed Brooks/);
  await shot(pp, 'mates-pat-edits-ed');
  await pp.click('#oot-media .med-reframe-portrait');
  await pp.waitForSelector('#oot-media .med-stage', { state: 'visible', timeout: 20000 });
  await pp.locator('#oot-media .med-zoom').fill('1.5');
  await pp.click('#oot-media .med-save');
  await pp.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
  await pp.waitForFunction((e) => { const c = [...document.querySelectorAll('#ml .mc')].find((x) => /Ed Brooks/.test(x.textContent)); const im = c && c.querySelector('.band-member-photo-tap img'); return im && im.src.startsWith('data:image') && im.src !== e; }, ed, { timeout: 20000 });
  await card(pp, 'Sam Okafor').locator('.band-member-photo-tap').click();
  await pp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
  results.patViewsSam = await measure(pp, '#oot-portrait-view');
  assert.equal(results.patViewsSam.save, null, 'a leader doesn\'t change a musician\'s own portrait');
  await pp.click('#oot-portrait-view .pv-close');
  // Light mode, for the look.
  await pp.evaluate(() => document.body.classList.add('light'));   // shortcut: the Appearance setting, for the screenshot only
  await card(pp, 'Pat Rivera').locator('.band-member-photo-tap').click();
  await pp.click('#oot-portrait-view .pv-change:has-text("Change my profile photo")');
  await pp.waitForSelector('#oot-media[data-slot="portrait"] img.med-portrait-cur[src^="data:image"]');
  results.patOwnLight = await measure(pp, '#oot-media');
  await shot(pp, 'mates-own-pat-light');
  await pp.click('#oot-media .med-close');

  for (const r of Object.values(results)) delete r.text;
  fs.writeFileSync(path.join(SHOTS, 'report.json'), JSON.stringify(results, null, 2) + '\n');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await sam.ctx.close();
});
