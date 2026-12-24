// Reproduction of Home on the day of a gig (Galaxy 412 × 770 with Chrome's bar). Not in the suite: run it by hand
// with `firebase emulators:exec ... "node --test browser/tonight-repro.browser.test.mjs"`; screenshots go to the scratchpad.
import { test, before, after } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, editFromCard } from './journeys.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser; const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const OUT = '/tmp/claude-0/-home-user-outoftimeband/7db38f91-6423-5f05-a79c-ae6d521f7131/scratchpad/tonight';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
before(async () => { fs.mkdirSync(OUT, { recursive: true }); testEnv = await initTestEnv(); server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port }); browser = await chromium.launch(); configureHarness({ browser, origin: server.origin }); });
after(async () => { await browser.close(); await server.close(); await testEnv.cleanup(); });
const state = (page, title) => page.evaluate((t) => {
  const vis = (e) => { if (!e) return false; const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && b.height > 0 && b.bottom > 0 && b.top < innerHeight; };
  const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.height)]; };
  const leaves = Array.from(document.querySelectorAll('#sc-home *')).filter((e) => vis(e) && Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.includes(t)));
  const card = document.getElementById('next-gig-countdown');
  const ton = document.getElementById('ngc-tonight');
  return {
    titleOccurrences: leaves.map((e) => (e.id || e.className || e.tagName) + ': ' + e.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)),
    tiles: ['ngc-days', 'ngc-hrs', 'ngc-min'].map((id) => (document.getElementById(id) || {}).textContent),
    tilesShown: vis(document.querySelector('#next-gig-countdown .ngc-tile')),
    tonight: ton ? { shown: vis(ton), box: box(ton), cardBottom: card.getBoundingClientRect().bottom, clipped: ton.getBoundingClientRect().bottom > card.getBoundingClientRect().bottom } : null,
    card: box(card), tonightCard: box(document.getElementById('oot-tonight')), photo: box(document.getElementById('home-social-row')), hero: box(document.querySelector('#sc-home .hero')),
    detail: (document.getElementById('ngc-detail') || {}).textContent,
  };
}, title);
async function setUp(s, band, gigDay, months, settime, withArt) {
  await J.startBand(s, 'Rich', band.toLowerCase().replace(/\W/g, '') + '@example.test', band);
  const page = s.page;
  if (withArt) {
    await J.openTab(page, 'home', '#oot-home-logo');
    await page.click('#oot-home-logo .oot-logo-add');
    await page.waitForSelector('#oot-media .med-band-id code', { state: 'attached' });
    await page.click('#oot-media .med-support > summary');   // BAND-ID-SUPPORT: Rich opens Support details to read it
    const id = await page.innerText('#oot-media .med-band-id code');
    await page.click('#oot-media .med-close');
    await page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, id);
    await page.reload(); await page.waitForSelector('#oot-home-logo');
    await page.click('#oot-home-logo .oot-logo-add');
    await page.click('#oot-media .med-oot-original');
    await page.waitForFunction(() => document.querySelector('#oot-media .med-new-only') && getComputedStyle(document.querySelector('#oot-media .med-new-only')).display !== 'none');
    await page.click('#oot-media .med-save');
    await waitForToast(page, (t) => t.text === 'Band logo saved');
    await page.click('#oot-home-photo .oot-home-photo-add');
    await page.setInputFiles('#oot-media .med-file-any', path.join(FIX, 'group-six-landscape.jpg'));
    await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
    await page.click('#oot-media .med-save');
    await page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  }
  await J.addGig(page, { months, day: gigDay, name: 'November Party', venue: 'Fictional Ballroom', loadin: '5:30', sc: '6:45', settime });
  await J.openTab(page, 'home', '#home-menu-btn'); await page.waitForTimeout(2500);
}
test('repro', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const today = new Date();
  const rich = await J.phone('T-rich', [], null, CTX);
  await setUp(rich, 'OOT Staging Band', today.getDate(), 0, '7:30', true);
  await rich.page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  console.log('TODAY', JSON.stringify(await state(rich.page, 'November Party')));
  await rich.page.screenshot({ path: path.join(OUT, '1-today-eece12d.png') });
  // Same gig moved to tomorrow, 7:30 PM: what does the countdown aim at?
  const tm = new Date(); tm.setDate(tm.getDate() + 1);
  await J.openTab(rich.page, 'cal', '#sc-cal .dc');
  await rich.page.locator('#sc-cal .dc', { has: rich.page.locator('.dn', { hasText: new RegExp('^' + today.getDate() + '$') }) }).first().click();
  await editFromCard(rich.page);
  const tk = tm.getFullYear() + '-' + String(tm.getMonth() + 1).padStart(2, '0') + '-' + String(tm.getDate()).padStart(2, '0');
  await rich.page.fill('#gd-date', tk); await rich.page.click('#r366-gig-save'); await rich.page.waitForTimeout(1500);
  await J.openTab(rich.page, 'home', '#home-menu-btn'); await rich.page.waitForTimeout(1500);
  const st = await state(rich.page, 'November Party');
  const now = new Date(); const target = new Date(tk + 'T19:30:00'); const ms = target - now;
  console.log('TOMORROW', JSON.stringify(st.tiles), 'expected to 7:30 PM', Math.floor(ms / 86400000), Math.floor((ms % 86400000) / 3600000), Math.floor((ms % 3600000) / 60000));
  await rich.page.screenshot({ path: path.join(OUT, '2-tomorrow-730.png') });
  await rich.ctx.close();
  // Midnight with Home open: a fresh phone whose clock starts at 11:58 PM the night before.
  const sam = await J.phone('T-sam', [], null, CTX);
  await setUp(sam, 'Second Set', tm.getDate(), tm.getMonth() !== today.getMonth() ? 1 : 0, '7:30', false);
  const t0 = new Date(today); t0.setHours(23, 58, 0, 0);
  await sam.page.clock.install({ time: t0 });
  await sam.page.reload(); await J.homeShows(sam.page, 'Second Set');
  await sam.page.waitForTimeout(2500);
  console.log('BEFORE-MIDNIGHT', JSON.stringify((await state(sam.page, 'November Party')).tiles), await sam.page.evaluate(() => new Date().toString()));
  await sam.page.clock.fastForward('03:00'); await sam.page.waitForTimeout(1500);
  const after = await state(sam.page, 'November Party');
  console.log('AFTER-MIDNIGHT', JSON.stringify({ tiles: after.tiles, tonight: after.tonight, occ: after.titleOccurrences, tonightCard: after.tonightCard }), await sam.page.evaluate(() => new Date().toString()));
  await sam.page.screenshot({ path: path.join(OUT, '3-after-midnight-home-open.png') });
  await sam.ctx.close();
});
