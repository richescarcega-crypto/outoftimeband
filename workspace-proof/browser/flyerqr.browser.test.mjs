// Browser story FQ1 (FLYER-B-QR): the ticket link goes on the flyer as a QR code a fan can scan.
//
// Jordan leads "The Velvet Lanterns" (fictional, made from the sign-up screen) and invites Sam. Jordan books "Harvest
// Night" at Copper Kettle Hall and taps Make flyer: with no ticket link there is no QR code and no QR option in ⋮.
// ⋮ → Edit words → types the ticket link in Tickets: the poster shows a "Scan for tickets" card in a free corner,
// clear of the logo, name and details. ⋮ → Ticket QR code turns it off and on again. Save. Sam, on his own phone, opens
// the gig's flyer: the saved image carries the code, and it scans to the ticket link.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the emulator build stands in for staging, and the phones are emulated;
//   - the invitation link is handed from Jordan's phone to Sam's by the test (a person would text it);
//   - checks only (no action): the saved flyer document is read from the emulator (listDocs), and the saved image's
//     pixels are read with page.evaluate so jsQR (a test-only decoder) can scan it the way a phone camera would.
//     The light-mode picture flips body.light with page.evaluate (a picture only; nothing is asserted from it).
//     Nothing is seeded, no sign-in or config is injected, and no app function is called through page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, flyerOption } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const jsQR = require('jsqr');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'The Velvet Lanterns';
const LINK = 'https://tickets.example.com/velvet-lanterns/harvest-night';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_FQ_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-fq-'));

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
const shot = async (page, name) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const pieces = async (page) => JSON.parse((await page.getAttribute('#oot-flyer .fly-canvas', 'data-pieces')) || '{}');
const overlap = (a, b) => !(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]);
async function menuLabels(page) {
  await page.click('#oot-flyer .fly-more');
  await page.waitForSelector('.cal-ev-menu[data-for="flyer-editor"]');
  const l = await page.$$eval('.cal-ev-menu[data-for="flyer-editor"] .songs-sheet-btn-label', (x) => x.map((e) => e.textContent));
  return l;
}
/** Scans an image element the way a phone camera would (jsQR over its pixels). */
async function scan(page, sel) {
  const px = await page.$eval(sel, (img) => {
    const w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0); return { w, h, d: Array.from(x.getImageData(0, 0, w, h).data) };
  });
  const r = jsQR(Uint8ClampedArray.from(px.d), px.w, px.h);
  return r && r.data;
}

test('FQ1 a ticket link becomes a QR code on the flyer, can be turned off, and scans on a bandmate\'s phone', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const jordan = await J.phone('FQ-jordan', [], null, CTX), sam = await J.phone('FQ-sam', [], null, CTX);
  const page = jordan.page, sp = sam.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); sp.on('pageerror', (e) => errors.push('sam: ' + String(e)));

  await J.startBand(jordan, 'Jordan Vale', 'jordan@example.test', BAND);
  const link = await J.inviteLink(page);
  await J.join(sam, link, 'Sam Ortiz', 'sam@example.test', BAND);
  const g = plus(6);
  await J.addGig(page, { months: monthsFrom(g), day: g.getDate(), name: 'Harvest Night', venue: 'Copper Kettle Hall', street: '12 Main St', city: 'Springfield', settime: '8:00' });

  // ── 1. Make flyer: no ticket link yet, so no QR card and no QR option. ──
  await J.openGig(page, { months: monthsFrom(g), day: g.getDate() });
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-canvas[data-pieces]', { timeout: 20000 });
  assert.equal((await pieces(page)).qr, undefined, 'no link, no code');
  assert.ok(!(await menuLabels(page)).includes('Ticket QR code'));
  await page.mouse.click(195, 60); await page.waitForFunction(() => !document.querySelector('.cal-ev-menu[data-for="flyer-editor"]'));

  // ── 2. ⋮ → Edit words → Tickets: the link. The poster shows the card at once, clear of every other piece. ──
  await flyerOption(page, 'fly-opt-words');
  await page.waitForSelector('.fly-extra[data-key="tickets"]');
  assert.match(flat(await page.innerText('.fly-qr-note')), /ticket web link also goes on the flyer as a QR code/);
  await page.fill('.fly-extra[data-key="tickets"]', LINK);
  await shot(page, 'fq1-a-words');
  await page.click('.flp-done');
  await page.waitForFunction(() => JSON.parse(document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-pieces') || '{}').qr);
  const P = await pieces(page);
  for (const p of Object.keys(P)) if (p !== 'qr') assert.ok(!overlap(P.qr, P[p]), 'the code is clear of the ' + p);
  assert.ok(P.qr[2] >= 200, 'big enough to scan: ' + P.qr[2] + 'px of 1080');
  assert.equal(await page.locator('#oot-flyer .fly-piece[data-piece="qr"]').count(), 1, 'it is a piece: tap to move or resize');
  await shot(page, 'fq1-b-qr-on');
  await page.evaluate(() => document.body.classList.add('light')); await shot(page, 'fq1-b-qr-on-light'); await page.evaluate(() => document.body.classList.remove('light'));   // picture only

  // ── 3. ⋮ → Ticket QR code: off, then on again. ──
  assert.ok((await menuLabels(page)).includes('Ticket QR code'));
  assert.equal(flat(await page.innerText('.cal-ev-menu[data-for="flyer-editor"] .fly-opt-qr .songs-sheet-btn-val')), 'On');
  await page.click('.cal-ev-menu[data-for="flyer-editor"] .fly-opt-qr');
  await waitForToast(page, (t) => t.text === 'Ticket QR code off');
  await page.waitForFunction(() => !JSON.parse(document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-pieces') || '{}').qr);
  await shot(page, 'fq1-c-qr-off');
  await flyerOption(page, 'fly-opt-qr');
  await waitForToast(page, (t) => t.text === 'Ticket QR code on');
  await page.waitForFunction(() => JSON.parse(document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-pieces') || '{}').qr);

  // ── 4. Save. ──
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => t.text === 'Flyer saved');
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const doc = Object.entries(await listDocs(testEnv, `bands/${B}/flyers`)).find(([id]) => !id.includes('__v'))[1];
  assert.equal(doc.qrOff, false);
  assert.equal(doc.extras.tickets, LINK);
  // FLYER-SAVED-HEAD / FLYER-ONE-SHARE (Dec 26): sending it (Share → Band chat → Send) doesn't move the saved image.
  const imgTop = () => page.$eval('#oot-flyer .fly-saved-img', (e) => Math.round(e.getBoundingClientRect().top));
  await page.waitForFunction(() => document.querySelector('#oot-flyer .fly-saved-img').complete);
  const top0 = await imgTop();
  assert.equal(await page.locator('#oot-flyer .fly-send-now').count(), 0, 'one way to send it: Share');
  await page.click('#oot-flyer .fly-share');
  await page.click('#oot-flyer-share .fsh-chat');
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text === 'Flyer posted to band chat');
  await page.waitForFunction(() => document.querySelector('#oot-flyer .fly-saved-img')?.complete);
  await shot(page, 'fq1-e-sent');
  { const top1 = await imgTop(); assert.ok(Math.abs(top1 - top0) <= 4, `the saved image stays put after Send: ${top0} → ${top1}`); }
  await page.click('#oot-flyer .fly-close');
  await page.waitForSelector('#oot-flyer', { state: 'detached' });

  // ── 5. Sam opens the gig's flyer on his phone: the code is on it, and it scans to the ticket link. ──
  await J.openGig(sp, { months: monthsFrom(g), day: g.getDate() });
  await sp.click('#r366-gig-flyer');
  await sp.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  await sp.waitForFunction(() => document.querySelector('#oot-flyer .fly-saved-img').complete);
  assert.equal(await scan(sp, '#oot-flyer .fly-saved-img'), LINK, 'the flyer\'s code scans to the ticket link');
  assert.ok(await sp.$eval('#oot-flyer .fly-head-sub', (e) => e.scrollWidth <= e.clientWidth + 1 && /Harvest Night/.test(e.textContent)), 'the gig name and date under Flyer are not cut off (FLYER-SAVED-HEAD)');
  await shot(sp, 'fq1-d-sam-sees');
  assert.deepEqual(errors, []);
  await jordan.ctx.close(); await sam.ctx.close();
});
