// Browser story FK1: band images and a flyer a bandleader can send in under a minute, with two signed-in musicians.
//
// Dana sets her portrait (and later replaces it) from her own Mates card; Rich sees the new face on Mates, in the
// Chat list and beside her band-chat messages; nobody can change another musician's face (a leader can for a
// sample mate, who has no account). Rich books a gig, opens Make flyer — a finished poster — changes only this
// flyer's photo and sends it without typing; Dana opens the exact poster. Story, Feed and Print preview and export
// separately; a wide six-person photo can show everyone in Story without changing Feed; the caption carries public
// details only. Rich moves the gig: Update flyer shows the old and new date, Save revised flyer, send again; Dana sees
// which is current. He books the venue again: Use last flyer for this venue keeps the design and framing, takes the
// new date and show time, and holds last time's promotional lines back for review. Layout A (visible Style · Photo ·
// Details) and B (one Customize) are captured on the same gig and artwork, at larger text and with the keyboard open.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1`, the emulator test build and `samples=1` (stands for the staging
// build's flag: Fill practice band); `flyerLayout=b` selects layout B for the comparison; phones emulated with
// Playwright; image files are handed to the picker with setInputFiles; "keyboard open" is a 412×470 viewport (the
// visible area with Android's keyboard up); clipboard and downloads are read through the browser; checks read the
// editor's state (window._ootFly), compare preview and export pixels with page.evaluate, and read Firestore with rules
// disabled to prove what was written. Footage only: a tap marker is drawn where each tap lands. The light-mode picture
// of Start from a past flyer flips body.light with page.evaluate (a picture only).
//
// Outputs: OOT_WRITE_FLYERKIT_SAMPLES=1 → docs/audit/2026-11-29-app-audit/samples/flyerkit/; OOT_RECORD_FLYERKIT_VIDEO=1
// also records the tutorial (Calendar → gig → Make flyer → Photo → Save → Share → Dana opens it).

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
import { homeMenuItem, journeys, editFromCard, flyerPanel, flyerDone, flyerShare, flyerSize } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const VENUE = 'The Lantern Room at Harbor & Vine';
const RECORD = process.env.OOT_RECORD_FLYERKIT_VIDEO === '1';
const WRITE = RECORD || process.env.OOT_WRITE_FLYERKIT_SAMPLES === '1';
const OUT = WRITE ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'flyerkit') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-flyerkit-'));
const VID = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-flyerkit-vid-'));
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] };
const VCTX = RECORD ? Object.assign({}, CTX, { recordVideo: { dir: VID, size: { width: 824, height: 1540 } } }) : CTX;
const TAPS = `addEventListener('pointerdown', function (e) { var d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:' + (e.clientX - 24) + 'px;top:' + (e.clientY - 24) + 'px;width:48px;height:48px;border-radius:50%;background:rgba(255,255,255,.30);border:3px solid rgba(255,215,94,.95);box-shadow:0 0 10px rgba(0,0,0,.6);transition:transform .5s ease-out,opacity .5s ease-out;'; (document.body || document.documentElement).appendChild(d); setTimeout(function () { d.style.transform = 'scale(1.6)'; d.style.opacity = '0'; }, 120); setTimeout(function () { d.remove(); }, 800); }, true);`;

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

const pause = (page, ms) => (RECORD ? page.waitForTimeout(ms) : Promise.resolve());
const hide = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hide(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
/** Chat redraws as portraits and messages arrive: screenshot an element, trying again if it was redrawn. */
async function elShot(loc, file) { for (let i = 0; i < 8; i++) { try { await loc.screenshot({ path: file, timeout: 3000 }); return; } catch (e) { await new Promise((r) => setTimeout(r, 400)); } } throw new Error('could not screenshot ' + file); }
const mark = (page) => page.evaluate(() => window.__toasts.length);
async function nextToast(page, m, pred, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { const hit = (await page.evaluate((k) => window.__toasts.slice(k), m)).find(pred); if (hit) return hit; await page.waitForTimeout(100); }
  throw new Error('toast not shown; saw ' + JSON.stringify(await page.evaluate((k) => window.__toasts.slice(k), m)));
}
const dayKey = (months, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(day); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0'); };
const longDate = (months, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(day); return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }); };
const shortDate = (months, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(day); return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
async function bandId() { let id = null; await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', BAND).get(); id = qs.docs[0] && qs.docs[0].id; }); return id; }
async function openGigFlyer(page, months, day, beat = 0) {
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
  await page.waitForFunction(() => { const c = document.querySelector('#oot-flyer .fly-canvas'); return !c || c.getAttribute('data-design'); }, null, { timeout: 15000 });
}
async function uploadIn(page, file) {
  await page.setInputFiles('#oot-media .med-file', path.join(FIX, file));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
}
const textNow = (page) => page.evaluate(() => Object.assign({}, _ootFly.text, { extras: Object.assign({}, _ootFly.extras) }));
const layoutKeys = (page) => page.evaluate(() => _ootFly.lastLayout.items.map((i) => i.key + ':' + i.lines.join(' / ')));
const pixelDiff = (page) => page.evaluate(() => new Promise((res) => {
  // The editor's preview (Story) and the saved export, each halved step by step (an averaging downscale, so JPEG detail
  // in fine lines doesn't alias) to 34×60: mean difference per channel (0–255).
  const shrink = (src) => { let c = src; while (c.width > 40) { const n = document.createElement('canvas'); n.width = Math.round(c.width / 2); n.height = Math.round(c.height / 2); const x = n.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n.width, n.height); c = n; } return c; };
  const cv = document.querySelector('#oot-flyer .fly-canvas'); const img = new Image();
  img.onload = () => { const full = document.createElement('canvas'); full.width = img.naturalWidth; full.height = img.naturalHeight; full.getContext('2d').drawImage(img, 0, 0);
    const a = shrink(cv), b = shrink(full); const w = Math.min(a.width, b.width), h = Math.min(a.height, b.height);
    const da = a.getContext('2d').getImageData(0, 0, w, h).data, db = b.getContext('2d').getImageData(0, 0, w, h).data;
    let s = 0; for (let i = 0; i < da.length; i += 4) s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
    res(s / (da.length / 4) / 3); };
  img.src = _ootFly.saved.export;
}));

test('FK1 portraits on Mates and in Chat; a flyer sent in under a minute without typing; formats, caption and a wide photo; a moved gig\'s revised flyer; the venue booked again reuses the design; layouts A and B', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('FK-rich', [], RECORD ? TAPS : null, VCTX); const richT0 = Date.now();
  const dana = await J.phone('FK-dana', [], RECORD ? TAPS : null, VCTX); const danaT0 = Date.now();
  const page = rich.page, dp = dana.page, cuts = {};
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', BAND);
  const B = await bandId();

  // ── 1. Portraits ──
  // Before: initials, not a blank square.
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForSelector('#ml .mc:has-text("Dana") .oot-initials');
  assert.equal((await page.innerText('#ml .mc:has-text("Dana") .oot-initials')).trim(), 'D');
  // Rich (leader) can't change Dana's portrait; he can a sample mate's (no account); his own card offers his.
  await page.locator('#ml [data-mid]', { hasText: 'Dana' }).first().locator('.oot-pop-kebab').tap();
  assert.ok(!(await page.$$eval('.cal-ev-menu .cal-ev-item', (els) => els.map((e) => e.innerText))).some((t) => /profile photo/i.test(t)), 'no profile photo item on another musician');
  await page.keyboard.press('Escape').catch(() => {}); await page.mouse.click(5, 300);
  await page.locator('#ml [data-mid]', { hasText: 'Sample Jordan' }).first().locator('.oot-pop-kebab').tap();
  assert.ok((await page.$$eval('.cal-ev-menu .cal-ev-item', (els) => els.map((e) => e.innerText))).some((t) => /Change profile photo/.test(t)), 'a sample mate\'s profile photo is the leader\'s to set');
  await page.mouse.click(5, 300);
  // Dana: her own card → ☺ Change my profile photo. The editor shows her initials now and previews Chat and Mates sizes.
  await J.openTab(dp, 'band', '#band-roster-menu-btn');
  await dp.locator('#ml [data-mid]', { hasText: 'Dana' }).first().locator('.oot-pop-kebab').tap();
  await dp.click('.cal-ev-menu .mbr-portrait');
  await dp.waitForSelector('#oot-media[data-slot="portrait"]');
  assert.match(await dp.innerText('#oot-media .med-portrait-now'), /No profile photo yet: your initials show until you add one\./);
  await dp.setInputFiles('#oot-media .med-file', path.join(FIX, 'portrait-avery.jpg'));
  await dp.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  const mini = await dp.$eval('#oot-media .med-mini-chat', (c) => { const b = c.getBoundingClientRect(); const d = c.getContext('2d').getImageData(48, 48, 1, 1).data; return { w: Math.round(b.width), h: Math.round(b.height), painted: d[3] > 0, corner: c.getContext('2d').getImageData(2, 2, 1, 1).data[3] }; });
  assert.deepEqual([mini.w, mini.h, mini.painted, mini.corner], [32, 32, true, 0], 'the Chat-size circle preview (32 px, round)');
  await dp.locator('#oot-media .med-portrait-sizes').scrollIntoViewIfNeeded();
  await shot(dp, 'fk1-a-portrait-editor');
  let m0 = await mark(dp);
  await dp.click('#oot-media .med-save');
  await nextToast(dp, m0, (t) => t.text === 'Profile photo saved');
  // Rich sees it on Mates and in Chat (list row and beside her band-chat message).
  await J.openBandChat(dp);
  await dp.fill('#cin', 'New photo, who dis'); await dp.click('#send-btn');
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForSelector('#ml .mc:has-text("Dana") .band-member-photo-tap img[src^="data:image"]', { timeout: 20000 });
  const matesSrc1 = await page.getAttribute('#ml .mc:has-text("Dana") .band-member-photo-tap img', 'src');
  await J.openTab(page, 'chat', '#chat-threads .chat-member-row');
  await page.waitForSelector('#chat-threads .chat-member-row:has-text("Dana") img[src^="data:image"]', { timeout: 20000 });
  assert.equal(await page.getAttribute('#chat-threads .chat-member-row:has-text("Dana") img', 'src'), matesSrc1, 'the same face in the Chat list');
  const bandRowSrc = await page.getAttribute('#chat-threads .chat-band-row img', 'src');
  assert.match(bandRowSrc, /^data:image\/png/, 'the band conversation shows the band\'s logo');
  await J.openBandChat(page);
  await page.waitForFunction(() => /New photo, who dis/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  const msgAv = page.locator('#cmsgs [id^="msg-"]', { hasText: 'New photo, who dis' }).last().locator('img').first();
  await msgAv.waitFor({ timeout: 15000 });
  assert.equal(await msgAv.getAttribute('src'), matesSrc1, 'and beside her messages');
  // Side by side: the same musician on Mates and in Chat (Rich's phone).
  await hide(page);
  await elShot(page.locator('#cmsgs [id^="msg-"]', { hasText: 'New photo, who dis' }).last(), path.join(OUT, 'fk1-b-dana-in-chat.png'));
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await elShot(page.locator('#ml .mc:has-text("Dana")').first(), path.join(OUT, 'fk1-b-dana-on-mates.png'));
  // Dana replaces it (tap her own photo on Mates → Change my profile photo); Rich sees the new face.
  await J.openTab(dp, 'band', '#band-roster-menu-btn');
  await dp.locator('#ml .mc:has-text("Dana") .band-member-photo-tap').first().click();
  await dp.click('#oot-portrait-view .pv-change:has-text("Change my profile photo")');
  await dp.waitForSelector('#oot-media[data-slot="portrait"] .med-portrait-cur[src^="data:image"]');
  assert.match(await dp.innerText('#oot-media .med-portrait-now'), /Current profile photo\. Reframe it, or choose a new picture below\./);
  await dp.setInputFiles('#oot-media .med-file', path.join(FIX, 'alpha-band-photo.jpg'));
  await dp.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  m0 = await mark(dp); await dp.click('#oot-media .med-save'); await nextToast(dp, m0, (t) => t.text === 'Profile photo saved');
  await page.waitForFunction((old) => { const i = document.querySelector('#ml .mc .band-member-photo-tap img'); const all = Array.from(document.querySelectorAll('#ml .mc')).find((c) => /Dana/.test(c.innerText)); const im = all && all.querySelector('.band-member-photo-tap img'); return im && im.src !== old; }, matesSrc1, { timeout: 20000 });

  // ── 2. A flyer in under a minute, no typing: Calendar → gig → Make flyer → Photo → Save → Share → Band chat ──
  await J.addGig(page, { months: 1, day: 12, name: 'Friday Night Fictional', venue: VENUE, settime: '8' });
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await dp.reload(); await J.homeShows(dp, BAND); await J.openTab(dp, 'home', '#home-menu-btn');
  cuts.rich = [(Date.now() - richT0) / 1000]; await pause(page, 1500);
  const t0 = Date.now(); let typed = 0;
  await openGigFlyer(page, 1, 12, 800);
  assert.equal(await page.getAttribute('#oot-flyer', 'data-view'), 'edit');
  assert.equal(await page.getAttribute('#oot-flyer .fly-canvas', 'data-design'), 'band-photo', 'a composed poster on screen: Band spotlight with the group photo');
  const sv = await page.locator('#oot-flyer .fly-save').boundingBox();
  assert.ok(sv.y + sv.height <= 770 && sv.height >= 48, 'Save in reach without scrolling: ' + JSON.stringify(sv));
  assert.equal(await page.innerText('#oot-flyer .fly-save'), 'Save', 'FLYER-B: one gold Save at the foot');
  let tx = await textNow(page);
  assert.deepEqual([tx.band, tx.date, tx.time, tx.venue, tx.address], [BAND, longDate(1, 12), 'Show 8:00 PM', VENUE, '418 Marigold Street, Fairview']);
  await shot(page, 'fk1-c-make-flyer-first-open');
  await pause(page, 1500);
  await flyerPanel(page, 'photo'); await pause(page, 1500);
  await page.waitForSelector('#oot-flyer-panel .med-asset:has-text("Neon night")');
  await page.locator('#oot-flyer-panel .med-asset', { hasText: 'Neon night' }).click(); await pause(page, 1200);
  await shot(page, 'fk1-d-photo-panel');
  await flyerDone(page); await pause(page, 1200);
  m0 = await mark(page);
  await page.click('#oot-flyer .fly-save');
  await nextToast(page, m0, (t) => t.text === 'Flyer saved' && isSuccess(t));
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-share');
  await pause(page, 1500);
  await shot(page, 'fk1-e-saved-poster');
  await flyerShare(page); await pause(page, 1500);
  await shot(page, 'fk1-f-share-sheet');
  await page.click('#oot-flyer-share .fsh-chat');
  await page.waitForSelector('#app-confirm', { state: 'visible' }); await pause(page, 800);
  m0 = await mark(page); await page.click('#app-confirm-ok');
  await nextToast(page, m0, (t) => t.text === 'Flyer posted to band chat');
  const elapsed = (Date.now() - t0) / 1000;
  assert.ok(elapsed < 60 && typed === 0, 'made and sent in ' + elapsed.toFixed(1) + ' s, typing nothing');
  await pause(page, 1200); cuts.rich.push((Date.now() - richT0) / 1000);
  let flyers = await listDocs(testEnv, `bands/${B}/flyers`);
  const gigA = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e.title === 'Friday Night Fictional')[0];
  const v1 = flyers['gig-' + gigA];
  const media = await listDocs(testEnv, `bands/${B}/media`);
  assert.equal(media[v1.backgroundAssetId].credit, 'Practice sample · Neon night background', 'this flyer\'s own photo');
  assert.equal((await listDocs(testEnv, `bands/${B}/branding`)).current.homePhoto.assetId !== v1.backgroundAssetId, true, 'Home keeps the group photo');
  fs.writeFileSync(path.join(OUT, 'fk1-export-story-v1.jpg'), Buffer.from(v1.export.split(',')[1], 'base64'));

  // Dana opens the exact poster.
  cuts.dana = [(Date.now() - danaT0) / 1000];
  await dp.waitForSelector('#app-banner:visible', { timeout: 4000 }).catch(() => {});
  await pause(dp, 1000);
  const banner = dp.locator('#app-banner:visible', { hasText: 'band chat' });
  let viaBanner = false;
  if (await banner.count()) await banner.click({ position: { x: 60, y: 30 } }).then(() => { viaBanner = true; }, () => {});
  if (viaBanner) { try { await dp.waitForSelector('#chat-thread-screen', { state: 'visible', timeout: 5000 }); } catch (e) { viaBanner = false; } }
  if (!viaBanner) await J.openBandChat(dp);
  await dp.waitForSelector('#cmsgs img[alt="Flyer"]', { timeout: 20000 });
  await pause(dp, 1500);
  await dp.locator('#cmsgs img[alt="Flyer"]').last().click();
  await dp.waitForSelector('#img-lightbox', { state: 'visible' });
  assert.equal(await dp.getAttribute('#img-lightbox-img', 'src'), v1.export, 'Dana opens the exact poster Rich saved');
  await pause(dp, 2500); cuts.dana.push((Date.now() - danaT0) / 1000);
  await dp.evaluate(() => _closeImageLightbox());
  // How small it shows in chat: still readable?
  // CI-FLAKES: measure once the chat image has loaded (it reads 0 px wide before that).
  // The thread can redraw once more (the flyer's "Current" state arriving), replacing the image with one still loading:
  // read the width in the same moment it is seen loaded.
  const thumb = await (await dp.waitForFunction(() => { const i = document.querySelector('#cmsgs img[alt="Flyer"]'); const w = i && i.complete ? Math.round(i.getBoundingClientRect().width) : 0; return w > 0 ? w : false; }, null, { timeout: 15000 })).jsonValue();
  await hide(dp); await elShot(dp.locator('#cmsgs img[alt="Flyer"]').last(), path.join(OUT, 'fk1-g-chat-thumbnail.png'));

  // ── 3. Formats, caption, a wide six-person photo ──
  await page.getByRole('button', { name: 'Flyer options' }).click();
  await page.click('.cal-ev-menu[data-for="saved-flyer"] .fly-edit');
  await page.waitForSelector('#oot-flyer .fly-canvas[data-design]');
  await page.waitForTimeout(800);
  if (WRITE) { const png = await page.$eval('#oot-flyer .fly-canvas', (c) => c.toDataURL('image/png')); fs.writeFileSync(path.join(OUT, 'fk1-editor-preview-story.png'), Buffer.from(png.split(',')[1], 'base64')); }
  const diff = await pixelDiff(page);
  assert.ok(diff < 6, 'the editor preview is the exported poster (mean difference ' + diff.toFixed(2) + ' of 255)');
  const lay = await page.evaluate(() => { const L = _ootFly.lastLayout; const s = (k) => (L.items.find((i) => i.key === k) || {}).size || 0; return { W: L.W, band: s('band'), date: s('date'), venue: s('venue'), time: s('time') }; });
  const scale = thumb / lay.W;
  for (const k of ['band', 'date', 'venue']) assert.ok(lay[k] * scale >= 11, k + ' still readable at chat size: ' + (lay[k] * scale).toFixed(1) + ' px at ' + thumb + ' px wide');
  // The wide six-person photo, uploaded for this flyer only.
  await flyerPanel(page, 'photo');
  await page.click('#oot-flyer-panel .fly-upload');
  await page.waitForSelector('#oot-media[data-slot="artwork"]');
  await uploadIn(page, 'group-six-landscape.jpg');
  await page.waitForSelector('#oot-flyer-panel .fly-fit');
  const storyCrop = await page.evaluate(() => { const img = _ootFly.imgs[_ootFly.bg]; return img ? (9 / 16) / (img.naturalWidth / img.naturalHeight) : null; });
  assert.ok(storyCrop && storyCrop < 0.5, 'Story shows only ' + Math.round(storyCrop * 100) + '% of the width of a wide group photo: the end musicians are cut');
  await flyerDone(page);
  await page.locator('#oot-flyer .fly-canvas').screenshot({ path: path.join(OUT, 'fk1-h-wide-story-cropped.png') });
  await flyerPanel(page, 'photo');
  await page.check('#oot-flyer-panel .fly-fit');
  await flyerDone(page);
  await page.locator('#oot-flyer .fly-canvas').screenshot({ path: path.join(OUT, 'fk1-h-wide-story-whole.png') });
  await flyerSize(page, 'feed');
  await page.waitForFunction(() => document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-format') === 'feed');
  const crops = await page.evaluate(() => JSON.parse(JSON.stringify(_ootFly.crops)));
  assert.equal(!!(crops.phone || {}).fit, true); assert.equal(!!(crops.feed || {}).fit, false, 'Feed keeps its own framing');
  await page.locator('#oot-flyer .fly-canvas').screenshot({ path: path.join(OUT, 'fk1-h-wide-feed.png') });
  await flyerSize(page, 'phone');
  // Style: three thumbnails of this gig; hide the band-name line; a remembered catchphrase.
  await flyerPanel(page, 'style');
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#oot-flyer-panel .flp-thumb')).every((c) => c.width === 216), null, { timeout: 15000 });
  assert.deepEqual(await page.$$eval('#oot-flyer-panel .fly-style span', (s) => s.map((x) => x.textContent)), ['Band spotlight', 'Venue marquee', 'Club stage', 'Type-led']);
  await shot(page, 'fk1-i-style-thumbnails');
  // Club stage (no venue artwork yet: an unbranded stage scene) and the logo shape choice: Clean circle | Original shape.
  const designBefore = await page.getAttribute('#oot-flyer .fly-canvas', 'data-design');
  await page.click('#oot-flyer-panel .fly-style[data-design="club"]');
  await page.waitForFunction(() => document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-design') === 'club', null, { timeout: 15000 });
  assert.equal(await page.getAttribute('#oot-flyer-panel .fly-shape[data-shape="auto"]', 'aria-pressed'), 'true', 'Clean circle by default');
  assert.equal(await page.innerText('#oot-flyer .fly-warn'), '', 'Club stage needs no venue artwork');
  const logoShown = await page.getAttribute('#oot-flyer .fly-canvas', 'data-logo');
  assert.ok(['circle', 'shape'].includes(logoShown), 'the band logo is on the Club stage poster: ' + logoShown);
  await page.locator('#oot-flyer .fly-canvas').screenshot({ path: path.join(OUT, 'fk1-i2-club-stage.png') });
  await page.click('#oot-flyer-panel .fly-shape[data-shape="original"]');
  await page.waitForFunction(() => document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-logo') === 'shape', null, { timeout: 15000 });
  assert.equal(await page.getAttribute('#oot-flyer-panel .fly-shape[data-shape="original"]', 'aria-pressed'), 'true');
  await page.click('#oot-flyer-panel .fly-shape[data-shape="auto"]');
  await page.waitForFunction((s) => document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-logo') === s, logoShown, { timeout: 15000 });
  await page.click(`#oot-flyer-panel .fly-style[data-design="${designBefore}"]`);
  await page.waitForFunction((d) => document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-design') === d, designBefore, { timeout: 15000 });
  await page.check('#oot-flyer-panel .fly-hideband');
  await page.fill('#oot-flyer-panel .fly-catch', 'Where the Practice Pays Off');
  await page.check('#oot-flyer-panel .fly-catch-remember');
  await flyerDone(page);
  let keys = await layoutKeys(page);
  assert.ok(!keys.some((k) => k.startsWith('band:')) && keys.some((k) => k === 'catch:Where the Practice Pays Off'), JSON.stringify(keys));
  // Details: public extras (last time's promotions, to test the repeat booking later).
  await flyerPanel(page, 'details');
  await page.fill('#oot-flyer-panel .fly-extra[data-key="doors"]', '7 PM');
  await page.fill('#oot-flyer-panel .fly-extra[data-key="cover"]', 'Free admission');
  await page.fill('#oot-flyer-panel .fly-text[data-key="message"]', "New Year's Eve");
  assert.match(await page.innerText('#oot-flyer-panel'), /never go on the flyer or its caption/);
  await flyerDone(page);
  m0 = await mark(page); await page.click('#oot-flyer .fly-save');
  await nextToast(page, m0, (t) => t.text.startsWith('New flyer version saved'));
  assert.equal((await listDocs(testEnv, `bands/${B}/branding`)).current.tagline, 'Where the Practice Pays Off', 'the catchphrase is remembered');
  // Share: Story / Feed / Print previews at their sizes; Copy caption (public only); Download.
  await flyerShare(page);
  const dims = {};
  for (const f of ['phone', 'feed', 'print']) {
    await page.click(`#oot-flyer-share .fsh-format[data-format="${f}"]`);
    await page.waitForFunction((x) => { const i = document.querySelector('#oot-flyer-share .fsh-preview'); return i.getAttribute('data-format') === x && i.complete && i.naturalWidth > 0 && /×/.test(document.querySelector('#oot-flyer-share .fsh-dims').textContent); }, f, { timeout: 15000 });
    dims[f] = (await page.innerText('#oot-flyer-share .fsh-dims')).trim();
    await page.locator('#oot-flyer-share .fsh-preview').screenshot({ path: path.join(OUT, 'fk1-j-share-' + f + '.png') });
  }
  assert.deepEqual(dims, { phone: 'Full-screen story · 9:16 · 1080×1920', feed: 'Social post · 4:5 · 1080×1350', print: 'Print poster · 8½ × 11 in · 2550×3300' });
  await page.click('#oot-flyer-share .fsh-caption');
  await nextToast(page, 0, (t) => t.text === 'Caption copied — paste it with the image');
  const caption = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(caption, BAND + ' at ' + VENUE + ' — Where the Practice Pays Off\n' + longDate(1, 12) + ' · Show 8:00 PM\n418 Marigold Street, Fairview\nDoors 7 PM · Free admission\nNew Year\'s Eve');
  fs.writeFileSync(path.join(OUT, 'fk1-caption.txt'), caption);
  await page.click('#oot-flyer-share .fsh-format[data-format="feed"]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#oot-flyer-share .fsh-download')]);
  await dl.saveAs(path.join(OUT, 'fk1-export-feed.jpg'));
  assert.match(dl.suggestedFilename(), /-feed\.jpg$/);
  await page.click('#oot-flyer-share .fsh-close');
  await page.click('#oot-flyer .fly-close');

  // ── 4. The gig moves: Update flyer → old and new dates → Save revised flyer → send; Dana sees which is current ──
  await J.openTab(page, 'cal', '#sc-cal .dc'); await J.toMonth(page, 1);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: /^12$/ }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await editFromCard(page);
  await page.waitForSelector('#gig-detail-modal.on #gd-date');
  await page.fill('#gd-date', dayKey(1, 19));
  await page.click('#gig-detail-modal #r366-gig-save');
  await page.waitForSelector('#oot-edit-review .er-save', { timeout: 15000 });
  await page.click('#oot-edit-review .er-save');
  await waitForToast(page, (x) => /^Saved — 1 bandmate told/.test(x.text), 15000);
  await J.openGig(page, { months: 1, day: 19 });
  await page.waitForFunction(() => (document.querySelector('#r366-gig-flyer .oot-flyer-label') || {}).textContent === 'Update flyer', null, { timeout: 15000 });
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-review');
  const rv = await page.innerText('#oot-flyer .fly-review');
  assert.match(rv, new RegExp('Date: ' + longDate(1, 12) + ' → ' + longDate(1, 19)), rv);
  await shot(page, 'fk1-k-update-flyer');
  await page.click('#oot-flyer .fly-revise');
  assert.equal(await page.innerText('#oot-flyer .fly-save'), 'Save revised flyer');
  assert.match(await page.innerText('#oot-flyer .fly-revising'), new RegExp('Was ' + longDate(1, 12) + ' → now ' + longDate(1, 19)));
  m0 = await mark(page); await page.click('#oot-flyer .fly-save');
  await nextToast(page, m0, (t) => /^Revised flyer saved — version 3 \(version 2 is kept\)/.test(t.text));
  await flyerShare(page); await page.click('#oot-flyer-share .fsh-chat'); await page.click('#app-confirm-ok');
  await nextToast(page, m0, (t) => t.text === 'Flyer posted to band chat');
  flyers = await listDocs(testEnv, `bands/${B}/flyers`);
  const v3 = flyers['gig-' + gigA];
  assert.deepEqual([v3.version, v3.design, v3.backgroundAssetId, v3.hideBand, v3.text.date], [3, v1.design, flyers['gig-' + gigA + '__v2'].backgroundAssetId, true, longDate(1, 19)], 'the design is kept; only the date changed');
  await dp.waitForFunction(() => document.querySelectorAll('#cmsgs img[alt="Flyer"]').length === 2, null, { timeout: 20000 });
  const states = await dp.$$eval('#cmsgs .chat-flyer-state', (els) => els.map((e) => e.textContent));
  assert.deepEqual(states, ['Older flyer — replaced by version 3 (' + shortDate(1, 19) + ') below', 'Current flyer · ' + shortDate(1, 19) + ' · version 3']);
  await shot(dp, 'fk1-l-dana-current');
  await page.click('#oot-flyer .fly-close');

  // ── 5. The venue books them again: Use last flyer for this venue ──
  await J.addGig(page, { months: 2, day: 9, name: 'Lantern Room Return', venue: VENUE, settime: '9:30p' });
  await openGigFlyer(page, 2, 9);
  // FLYER-B: the offer is in ⋮ → Flyer options; the hint line by Save points there.
  assert.equal(await page.innerText('#oot-flyer .fly-hint'), 'Played here before? Your last flyer is in ⋮');
  await page.click('#oot-flyer .fly-more');
  await page.waitForSelector('.cal-ev-menu[data-for="flyer-editor"] .fly-reuse');
  assert.match(await page.innerText('.cal-ev-menu[data-for="flyer-editor"] .fly-reuse'), new RegExp('Use last flyer for this venue[\\s\\S]*' + longDate(1, 19)));
  await shot(page, 'fk1-m-reuse-offer');
  await page.click('.cal-ev-menu[data-for="flyer-editor"] .fly-reuse');
  await page.waitForSelector('#oot-flyer .fly-carry-box');
  assert.deepEqual(await page.$$eval('#oot-flyer .fly-carry-row', (r) => r.map((x) => [x.innerText.trim(), x.querySelector('input').checked])), [['Message: “New Year\'s Eve”', false], ['Doors: “7 PM”', false], ['Cover: “Free admission”', false]], 'last time\'s promotions wait for review, unticked');
  tx = await textNow(page);
  assert.deepEqual([tx.date, tx.time, tx.message, tx.extras.cover || '', tx.catch], [longDate(2, 9), 'Show 9:30 PM', '', '', 'Where the Practice Pays Off']);
  const reused = await page.evaluate(() => ({ design: _ootFly.design, bg: _ootFly.bg, hideBand: _ootFly.hideBand, crops: JSON.stringify(_ootFly.crops) }));
  assert.deepEqual(reused, { design: v3.design, bg: v3.backgroundAssetId, hideBand: true, crops: JSON.stringify(v3.crops) }, 'style, photo and framing carried');
  await page.check('#oot-flyer .fly-carry-row:has-text("Doors") input');
  await page.waitForTimeout(500);
  keys = await layoutKeys(page);
  assert.ok(keys.includes('details:Doors 7 PM') && !keys.some((k) => /New Year|Free admission/.test(k)), JSON.stringify(keys));
  await shot(page, 'fk1-n-reused');
  m0 = await mark(page); await page.click('#oot-flyer .fly-save');
  await nextToast(page, m0, (t) => t.text === 'Flyer saved');
  await page.click('#oot-flyer .fly-close');

  // ── 5b. FLYER-B-PASTFLYER: a gig at a venue they've never played starts from any past flyer: ⋮ → Start from a past
  //    flyer shows the band's saved flyers as pictures, newest first; a tap copies that look and keeps this gig's details ──
  await J.addGig(page, { months: 2, day: 14, name: 'Barn Social', venue: 'Fictional Barn', settime: '8p' });
  await openGigFlyer(page, 2, 14);
  await page.click('#oot-flyer .fly-more');
  await page.waitForSelector('.cal-ev-menu[data-for="flyer-editor"] .fly-opt-past');
  assert.equal(await page.$('.cal-ev-menu[data-for="flyer-editor"] .fly-reuse'), null, 'a new venue has no "last flyer for this venue"');
  assert.match((await page.innerText('.cal-ev-menu[data-for="flyer-editor"] .fly-opt-past')).replace(/\s+/g, ' '), /Start from a past flyer.*2/);
  await page.click('.cal-ev-menu[data-for="flyer-editor"] .fly-opt-past');
  await page.waitForSelector('#oot-flyer-past .fly-past img');
  const past = await page.$$eval('#oot-flyer-past .fly-past', (b) => b.map((x) => [x.querySelector('.fly-past-l').textContent, x.querySelector('.fly-past-s').textContent, x.querySelector('img').naturalWidth > 0]));
  assert.deepEqual(past.map((x) => x[0]), [longDate(2, 9), longDate(1, 19)], 'newest first: ' + JSON.stringify(past));
  assert.ok(past.every((x) => x[1] === VENUE && x[2]), 'each shows its venue and its saved picture: ' + JSON.stringify(past));
  await shot(page, 'fk1-n2-past-flyers');
  await page.evaluate(() => document.body.classList.add('light')); await shot(page, 'fk1-n2-past-flyers-light'); await page.evaluate(() => document.body.classList.remove('light'));   // picture only
  await page.click('#oot-flyer-past .fly-past[data-i="0"]');
  await page.waitForSelector('#oot-flyer-past', { state: 'detached' });
  tx = await textNow(page);
  assert.deepEqual([tx.date, tx.time, tx.venue], [longDate(2, 14), 'Show 8:00 PM', 'Fictional Barn'], 'this gig\'s details stay');
  const fromPast = await page.evaluate(() => ({ design: _ootFly.design, bg: _ootFly.bg, hideBand: _ootFly.hideBand }));
  assert.deepEqual(fromPast, { design: v3.design, bg: v3.backgroundAssetId, hideBand: true }, 'that flyer\'s style and photo carried');
  assert.match(await page.innerText('#oot-flyer .fly-carry-box b'), /^From that flyer — check what still applies/, 'not "the last flyer": a past one was picked');
  await shot(page, 'fk1-n3-from-past');
  await page.click('#oot-flyer .fly-close');
  await page.click('#app-confirm-ok');
  await page.waitForSelector('#oot-flyer', { state: 'detached' });

  // ── 6. The poster-first editor (FLYER-B; the old ?flyerLayout=a|b trial is gone) on the same gig and artwork: first
  //    open, changing the photo, larger text, keyboard open ──
  await J.addGig(page, { months: 2, day: 20, name: 'Layout Check', venue: 'Fictional Hall', settime: '8' });
  const ab = {};
  for (const L of ['b']) {
    await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
    for (const [vp, tag] of [[{ width: 412, height: 770 }, ''], [{ width: 317, height: 592 }, '-large']]) {
      await page.setViewportSize(vp);
      await openGigFlyer(page, 2, 20);
      await page.waitForTimeout(600);
      ab[L + tag] = await page.evaluate(() => { const c = document.querySelector('#oot-flyer .fly-canvas').getBoundingClientRect(), s = document.querySelector('#oot-flyer .fly-save').getBoundingClientRect(); return { poster: Math.round(c.width) + '×' + Math.round(c.height), saveBottom: Math.round(s.bottom), saveH: Math.round(s.height) }; });
      assert.ok(ab[L + tag].saveBottom <= vp.height, L + tag + ': Save in reach: ' + JSON.stringify(ab[L + tag]));
      await shot(page, 'fk1-ab-' + L + tag + '-first-open');
      await flyerPanel(page, 'photo');
      await page.waitForSelector('#oot-flyer-panel[data-tab="photo"] .med-asset');
      await page.waitForTimeout(800);
      await shot(page, 'fk1-ab-' + L + tag + '-photo');
      await flyerDone(page);
      await page.click('#oot-flyer .fly-close');
    }
    // Keyboard open (412×470 visible): Details with a field focused; Done stays reachable.
    await page.setViewportSize({ width: 412, height: 470 });
    await openGigFlyer(page, 2, 20);
    await flyerPanel(page, 'details');
    await page.focus('#oot-flyer-panel .fly-text[data-key="message"]');
    const done = await page.locator('#oot-flyer-panel .flp-done').boundingBox();
    ab[L + '-keyboard'] = { doneBottom: Math.round(done.y + done.height) };
    assert.ok(done.y + done.height <= 470, L + ': Done reachable with the keyboard up');
    await shot(page, 'fk1-ab-' + L + '-keyboard');
    await flyerDone(page); await page.click('#oot-flyer .fly-close');
    await page.setViewportSize(CTX.viewport);
  }
  fs.writeFileSync(path.join(OUT, 'fk1-ab-measures.json'), JSON.stringify(ab, null, 2));

  const vr = RECORD ? await page.video().path() : null, vd = RECORD ? await dp.video().path() : null;
  await rich.ctx.close(); await dana.ctx.close();
  if (RECORD) {
    const parts = [[vr, cuts.rich, 'a.mp4'], [vd, cuts.dana, 'b.mp4']];
    for (const [src, c, o] of parts) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(Math.max(0, c[0] - 0.2)), '-to', String(c[1]), '-i', src, '-an', '-vf', 'scale=824:1540,fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', path.join(VID, o)]);
    fs.writeFileSync(path.join(VID, 'list.txt'), "file 'a.mp4'\nfile 'b.mp4'\n");
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(VID, 'list.txt'), '-c', 'copy', path.join(OUT, 'flyer-tutorial.mp4')]);
    fs.writeFileSync(path.join(OUT, 'flyer-tutorial-cuts.json'), JSON.stringify(cuts, null, 2));
  }
});
