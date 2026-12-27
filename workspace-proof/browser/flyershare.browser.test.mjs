// Browser story FSS (FLYER-SHARE-SHEET, Dec 26): the rebuilt Share flyer sheet, as a bandleader uses it.
//
// Jordan leads "The Velvet Lanterns" (fictional, made from the sign-up screen) and invites Sam. Jordan books "Harvest
// Night", makes and saves its flyer, then taps Share. The sheet shows the flyer in one top card with "Made for ▾"
// (a new phone starts on the place for the flyer's size: a Full-screen story → Instagram or Facebook story), then SEND (Band chat, One bandmate, Other apps, Post it, then mark it posted)
// and KEEP (Save to phone, Caption ›; Print it only for a paper flyer). Each of the five places draws the preview at
// its real size. Jordan taps quickly across all five, as a customer would, then again with the phone's processor slowed
// 4×: the preview always ends on the last place tapped (an earlier, slower picture never replaces it). The choice is
// remembered on this phone. Caption › copies the edited words. Band chat asks first and Sam sees the flyer in chat.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the emulator build stands in for staging, and the phones are emulated;
//   - the invitation link is handed from Jordan's phone to Sam's by the test (a person would text it);
//   - the 4× slower processor is Chrome's CPU throttle (DevTools protocol), standing in for an older Android phone;
//   - checks only: the clipboard is read back (navigator.clipboard.readText) and a picture flips body.light (page.evaluate).
//     Nothing is seeded, no sign-in or config is injected, and no app function is called through page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, flyerShare, flyerMadeFor, flyerPreviewReady, FLYER_DEST_FORMAT } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'The Velvet Lanterns';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_FSS_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-fss-'));
const SIZE = { feed: '1080×1350', phone: '1080×1920', print: '2550×3300' };

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const shot = async (page, name) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const preview = (page) => page.$eval('#oot-flyer-share .fsh-preview', (i) => ({ fmt: i.getAttribute('data-format'), dest: i.getAttribute('data-dest'), size: i.naturalWidth + '×' + i.naturalHeight }));
/** Taps Made for ▾ then a place, without waiting for the picture: a quick customer. */
async function quickPick(page, dest) {
  await page.click('#oot-flyer-share .fsh-madefor');
  await page.click(`.cal-ev-menu[data-for="flyer-made-for"] .fsh-dest[data-dest="${dest}"]`);
}
/** After quick taps: the preview settles on `dest`, and stays there (no slower, earlier picture lands after it). */
async function settlesOn(page, dest, why) {
  const fmt = FLYER_DEST_FORMAT[dest];
  assert.equal(await flyerPreviewReady(page, fmt, dest), SIZE[fmt], why + ': the picture is the ' + dest + ' size');
  await page.waitForTimeout(2500);
  assert.deepEqual(await preview(page), { fmt, dest, size: SIZE[fmt] }, why + ': still ' + dest + ' a moment later');
  assert.equal(await page.getAttribute('#oot-flyer-share .fsh-card', 'data-dest'), dest, why + ': Made for names it');
  assert.equal(await page.locator('#oot-flyer-share .fsh-print').isVisible(), dest === 'paper', why + ': Print it only for a paper flyer');
}

test('FSS1 Share flyer: Made for draws each place at its size, the last quick tap wins (also 4× slower), Print it for paper, Caption copies, Band chat reaches Sam', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const jordan = await J.phone('FSS-jordan', [], null, CTX), sam = await J.phone('FSS-sam', [], null, CTX);
  const page = jordan.page, sp = sam.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); sp.on('pageerror', (e) => errors.push('sam: ' + String(e)));
  await jordan.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);

  await J.startBand(jordan, 'Jordan Vale', 'jordan@example.test', BAND);
  await J.join(sam, await J.inviteLink(page), 'Sam Ortiz', 'sam@example.test', BAND);
  const g = plus(6);
  await J.addGig(page, { months: monthsFrom(g), day: g.getDate(), name: 'Harvest Night', venue: 'Copper Kettle Hall', street: '12 Main St', city: 'Springfield', settime: '8:00' });
  await J.openGig(page, { months: monthsFrom(g), day: g.getDate() });
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-save', { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.click('#oot-flyer .fly-save');
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-share');

  // ── 1. The sheet: one top card, SEND, KEEP, the note. A new phone starts on the place for the flyer's size: it was
  // made as a Full-screen story, so Instagram or Facebook story (MADEFOR-FOLLOWS-SIZE, Dec 27; it said Instagram post). ──
  await flyerShare(page);
  assert.equal(await flyerPreviewReady(page, 'phone', 'story'), SIZE.phone);
  assert.equal(flat(await page.innerText('#oot-flyer-share .fsh-top')), 'Made for Instagram or Facebook story Tap the flyer to see it full size');
  assert.deepEqual(await page.$$eval('#oot-flyer-share .fsh-lbl', (l) => l.map((x) => x.textContent)), ['Send', 'Keep']);
  assert.deepEqual(await page.$$eval('#oot-flyer-share .fsh-send .fsh-row', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim())),
    ['Band chat Everyone in ' + BAND + ' sees it', 'One bandmate Into your chat with them', 'Other apps Messages, WhatsApp, email, Instagram…', 'Post it, then mark it posted Instagram or Facebook']);
  assert.deepEqual(await page.$$eval('#oot-flyer-share .fsh-keep .fsh-row:not([hidden])', (r) => r.map((x) => x.querySelector('b').textContent)), ['Save to phone', 'Caption']);
  assert.equal(flat(await page.innerText('#oot-flyer-share .fsh-note')), 'Shared images are copies: they won\'t change if the gig does.');
  assert.doesNotMatch(await page.innerText('#oot-flyer-share'), /shaped to fit|Send as a message|Full-screen story/);
  assert.equal(await page.locator('#oot-flyer-share .fsh-format, #oot-flyer-share .fsh-caption-text, #oot-flyer-share .fsh-log').count(), 0, 'old pills, open caption box and log are gone');
  await shot(page, 'fss1-a-sheet');

  // ── 2. Made for ▾: five places, each with its shape and a tick on the chosen one; each draws at its size. ──
  await page.click('#oot-flyer-share .fsh-madefor');
  const menu = '.cal-ev-menu[data-for="flyer-made-for"]';
  assert.deepEqual(await page.$$eval(menu + ' .fsh-dest', (b) => b.map((x) => x.innerText.replace(/\s+/g, ' ').trim())),
    ['Instagram post', 'Facebook post', 'Instagram or Facebook story', 'Text or WhatsApp', 'Paper flyer to print 8½ × 11']);
  assert.deepEqual(await page.$$eval(menu + ' .fsh-dest', (b) => b.map((x) => !!x.querySelector('.fsh-tick svg'))), [false, false, true, false, false]);
  const shapes = await page.$$eval(menu + ' .fsh-shape', (s) => s.map((x) => Math.round(100 * x.getBoundingClientRect().width / x.getBoundingClientRect().height) / 100));
  assert.deepEqual(shapes.map((r) => r > 0.7 ? 'wide' : 'tall'), ['wide', 'wide', 'tall', 'tall', 'wide'], 'each shape is drawn to its proportion: ' + shapes);
  await shot(page, 'fss1-b-made-for-menu');
  await page.click(menu + ' .songs-sheet-x');
  for (const d of ['fb', 'story', 'text', 'paper', 'ig']) assert.equal(await flyerMadeFor(page, d), SIZE[FLYER_DEST_FORMAT[d]], d + ' at its real size');

  // ── 3. Quick taps across all five: the last one wins. ──
  for (const d of ['story', 'paper', 'fb', 'text', 'paper', 'story']) await quickPick(page, d);
  await settlesOn(page, 'story', 'quick taps');
  await shot(page, 'fss1-c-quick-taps');

  // ── 4. The same with the processor slowed 4× (an older Android phone): Story → Feed → Print → Story → Print. ──
  const cdp = await jordan.ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.click('#oot-flyer-share .fsh-close');
  await flyerShare(page);   // a fresh sheet: every picture is drawn again, slowly
  await quickPick(page, 'story'); await quickPick(page, 'ig'); await quickPick(page, 'paper'); await quickPick(page, 'text'); await quickPick(page, 'paper');
  await settlesOn(page, 'paper', '4× slower, ending on Paper');
  await shot(page, 'fss1-d-paper');
  await quickPick(page, 'paper'); await quickPick(page, 'story');
  await settlesOn(page, 'story', '4× slower, Paper then Story at once');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  // ── 5. Remembered on this phone; the full-size view; Print it for a paper flyer. ──
  await flyerMadeFor(page, 'paper');
  await page.click('#oot-flyer-share .fsh-close');
  await flyerShare(page);
  assert.equal(await flyerPreviewReady(page, 'print', 'paper'), SIZE.print, 'Paper flyer is remembered on this phone');
  await page.click('#oot-flyer-share .fsh-stage');
  await page.waitForSelector('#oot-flyer-view img.fly-export');
  assert.equal(await page.$eval('#oot-flyer-view img.fly-export', (i) => new Promise((r) => { const go = () => r(i.naturalWidth + '×' + i.naturalHeight); if (i.complete) go(); else i.onload = go; })), SIZE.print, 'full size shows the paper flyer');
  assert.equal(flat(await page.innerText('#oot-flyer-view .fly-view-label')), 'Made for Paper flyer');
  await page.click('#oot-flyer-view .fly-view-close');
  await page.click('#oot-flyer-share .fsh-print');
  await waitForToast(page, (t) => /^Print opened|print file was saved/.test(t.text), 20000);
  const printed = page.frameLocator('#oot-flyer-print').locator('img');
  await printed.waitFor({ state: 'attached', timeout: 10000 });
  assert.deepEqual(await printed.evaluate((im) => new Promise((r) => { const go = () => r([im.naturalWidth, im.naturalHeight]); if (im.complete) go(); else im.onload = go; })), [2550, 3300]);

  // ── 6. Caption ›: edit, Copy caption (a toast), Reset; the row shows the first line. ──
  await page.click('#oot-flyer-share .fsh-caption-open');
  const ta = '#oot-flyer-caption .fsh-caption-text';
  const cap0 = await page.inputValue(ta);
  assert.match(cap0, /^The Velvet Lanterns at Copper Kettle Hall/);
  await page.fill(ta, 'Harvest Night with The Velvet Lanterns!\n' + cap0);
  await page.click('#oot-flyer-caption .fsh-caption');
  await waitForToast(page, (t) => t.text === 'Caption copied: paste it with the image');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'Harvest Night with The Velvet Lanterns!\n' + cap0);
  await shot(page, 'fss1-e-caption');
  await page.click('#oot-flyer-caption .fsh-caption-done');
  assert.equal(flat(await page.innerText('#oot-flyer-share .fsh-caption-open')), 'Caption Harvest Night with The Velvet Lanterns!');
  await page.click('#oot-flyer-share .fsh-caption-open');
  await page.click('#oot-flyer-caption .fsh-caption-reset');
  assert.equal(await page.inputValue(ta), cap0, 'Reset brings back the flyer\'s own words');
  await page.click('#oot-flyer-caption .fsh-caption-done');

  // ── 7. Band chat: asks first, then Sam sees the flyer, marked current. ──
  await page.click('#oot-flyer-share .fsh-chat');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await page.innerText('#app-confirm')), new RegExp('^Send flyer to ' + BAND + '\\?'));
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text === 'Flyer posted to band chat');
  await J.openBandChat(sp);
  await sp.waitForSelector('#cmsgs img[alt="Flyer"]', { timeout: 20000 });
  await sp.locator('#cmsgs .chat-flyer-current').last().waitFor({ timeout: 15000 });

  assert.deepEqual(errors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await jordan.ctx.close(); await sam.ctx.close();
});
