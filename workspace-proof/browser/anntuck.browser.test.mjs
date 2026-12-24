// Browser story test: ANN-TUCK (request 257, Rich, Dec 15). Rich: "a way to take it down, but still be aware that an
// announcement exists". × on Home's announcement tucks it into a gold 📣 on the band bar (every tab) instead of
// leaving a "you hid…" strip on Home. About every 12 hours on that phone, and again on its last day, opening Home lets
// the card peek down for 6 seconds with a draining line, then it tucks itself away. Touching it while it peeks keeps
// it open; 📣 opens it any time; "Keep on Home" puts it back for good. Ended or taken down: 📣 goes away by itself.
// Fictional band "Fictional Fridays": Pat (owner, posts) and Sam (musician). Galaxy width (412 × 770).
//
// Each person does what they would on their own phone: Home ⋮ → Announcements → New announcement → Post; × on Home;
// 📣 on the band bar; Keep on Home; Announcements → More actions → Take down for everyone.
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright, each its own browser context;
//   - REWIND: "12 hours later" is made by rewinding this phone's last-peek time in localStorage (page.evaluate),
//     instead of waiting 12 hours;
//   - the light-theme pictures flip body.light with page.evaluate (screenshots only; nothing is asserted from them);
//   - toasts are hidden before a picture (page.evaluate);
//   - ANNOUNCE-TUCK-JUMP: a requestAnimationFrame log is put in the page and read back (page.evaluate), around Pat's ×,
//     Pat's 📣 and Sam's × (with reduced motion emulated by Playwright for that one); the taps themselves are real.
// Screenshots: OOT_WRITE_ANNTUCK_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/anntuck/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_ANNTUCK_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'anntuck') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-anntuck-'));
const MSG = 'Saturday load-in moved to 5:30 PM. Bring the long cables!';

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

const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
async function shots(page, name) {
  await hideToast(page); await page.waitForTimeout(300);
  for (const light of [false, true]) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, name + (light ? '-light' : '-dark') + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
const card = (pg) => pg.locator('#announce-card .ann-b-card');
const tucked = (pg) => pg.locator('#announce-card .ann-tucked');
const mega = (pg) => pg.locator('#oot-band-bar .bb-ann');
async function annSheet(page) {
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first().click();
  await page.waitForSelector('#oot-ann');
}
/** ANNOUNCE-TUCK-JUMP (Dec 24): every frame from just before a tap, ~2 s: where Home's landmarks are, whether the
 *  notice is on Home (and drawn: opacity), whether its flying copy is up, and whether 📣 is on the band bar.
 *  SHORTCUT (named): page.evaluate puts the log in the page and reads it back. */
const frameLog = (page) => page.evaluate(() => {
  const log = window.__annFrames = [];
  const top = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return r.height ? Math.round(r.top * 10) / 10 : null; };
  requestAnimationFrame(function f(now) {
    if (window.__annFrames !== log) return;
    const host = document.getElementById('announce-card');
    const hr = host && host.getClientRects().length ? host.getBoundingClientRect() : null;
    const cards = host ? [...host.querySelectorAll('.ann-b-card')] : [];
    log.push({ t: Math.round(now), header: top('#home-header-row'), social: top('#home-social-row'), hostH: hr ? Math.round(hr.height) : 0,
      card: cards.length > 0 && !!hr && hr.height > 4, minOp: cards.length ? Math.min(...cards.map((c) => Number(getComputedStyle(c).opacity))) : null,
      ghost: !!document.querySelector('.ann-ghost'), mega: !!document.querySelector('#oot-band-bar .bb-ann') });
    if (log.length < 150) requestAnimationFrame(f);
  });
});
const frames = async (page) => { await page.waitForTimeout(1800); return page.evaluate(() => { const l = window.__annFrames; window.__annFrames = null; return l; }); };
/** No Home landmark moves more than 40 px from one frame to the next (skipped with reduced motion, which changes at once). */
function noJump(log, what) {
  for (const k of ['header', 'social']) for (let i = 1; i < log.length; i++) {
    const a = log[i - 1][k], b = log[i][k];
    if (a != null && b != null) assert.ok(Math.abs(b - a) <= 40, `${what}: Home's ${k} moved ${Math.round(b - a)} px in one frame (frame ${i}): ${JSON.stringify(log.slice(Math.max(0, i - 2), i + 2))}`);
  }
}
/** Tucking: every frame has the notice on Home, its flying copy, or 📣 after the copy has flown (reduced motion: no copy). */
function neverGone(log, what, reduced) {
  let flown = false;
  log.forEach((f, i) => {
    assert.ok(f.card || f.ghost || (f.mega && (reduced || flown)), `${what}: frame ${i} has neither the notice nor its tucked state: ${JSON.stringify(log.slice(Math.max(0, i - 2), i + 2))}`);
    if (f.ghost) flown = true;
  });
  if (!reduced) assert.ok(flown, `${what}: the notice flew to 📣`);
}
/** REWIND (named shortcut): pretend this phone last saw it peek 13 hours ago. */
const rewind = (page) => page.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('oot_ann_peek_')) localStorage.setItem(k, String(Date.now() - 13 * 3600 * 1000)); } });

test('ANN-TUCK × tucks the announcement into 📣 on the band bar (no strip on Home); 📣 drops it back down; it peeks after 12 hours and tucks itself away; a touch keeps it open; Keep on Home restores it; taken down, 📣 goes away — leader and musician, both themes', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('ANT-pat', [], null, CTX);
  await J.startBand(pat, 'Pat', 'pat@example.test', 'Fictional Fridays');
  const sam = await J.phone('ANT-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam', 'sam@example.test', 'Fictional Fridays');
  const p = pat.page, sp = sam.page;
  await J.openTab(p, 'home', '#home-social-row');

  // Pat posts.
  await annSheet(p);
  await p.click('#oot-ann .ann-composer summary');
  await p.fill('#oot-ann .ann-new', MSG);
  await p.click('#oot-ann .ann-post');
  await waitForToast(p, (t) => /Posted to the band/.test(t.text));
  await p.click('#oot-ann .ann-close');
  await card(p).waitFor();
  assert.equal(await mega(p).count(), 0, 'no 📣 while it is on Home');
  await J.openTab(sp, 'home', '#home-social-row');
  await card(sp).waitFor({ timeout: 15000 });
  await shots(sp, '1-on-home');

  // Sam: × tucks it into 📣. No strip, no card.
  await card(sp).locator('.ann-b-x').click();
  await waitForToast(sp, (t) => t.text === 'Tucked into 📣 at the top. Tap 📣 to see it again.');
  await mega(sp).waitFor();
  assert.equal(await card(sp).count(), 0, 'the card is gone from Home');
  assert.equal(await sp.locator('.ann-strip').count(), 0, 'no strip on Home');
  assert.equal(await mega(sp).getAttribute('aria-label'), '1 tucked-away announcement. Show it');
  const mb = await mega(sp).boundingBox();
  assert.ok(mb.width >= 40 && mb.height >= 30, '📣 is easy to tap: ' + JSON.stringify(mb));
  await sp.waitForTimeout(700);   // the fly-in has landed
  assert.equal(await sp.locator('.ann-ghost').count(), 0, 'the flying copy is cleaned up');
  await shots(sp, '2-tucked');

  // 📣 is on every tab; from Songs it brings Sam back to Home with the card open.
  await J.openTab(sp, 'songs', '#tb-songs');
  assert.ok(await mega(sp).isVisible(), '📣 on Songs too');
  await mega(sp).click();
  await tucked(sp).waitFor();
  assert.ok(await sp.locator('#home-social-row').isVisible(), 'back on Home');
  assert.equal(flat(await tucked(sp).locator('.ann-b-text').innerText()), MSG);
  assert.equal(await tucked(sp).locator('.ann-peek-bar').count(), 0, 'opened by hand: no countdown');
  await sp.waitForTimeout(6800);
  assert.ok(await tucked(sp).isVisible(), 'opened by hand, it stays open');
  await shots(sp, '3-opened-from-megaphone');
  // × tucks it away again: nothing saved, 📣 stays.
  await tucked(sp).locator('.ann-b-x').click();
  await tucked(sp).waitFor({ state: 'detached' });
  assert.ok(await mega(sp).isVisible());

  // No peek before 12 hours.
  await sp.waitForTimeout(3500);
  assert.equal(await tucked(sp).count(), 0, 'no peek before 12 hours');

  // 12 hours later (REWIND): Home peeks, with the draining line, then tucks itself away.
  await rewind(sp);
  await tucked(sp).waitFor({ timeout: 6000 });
  assert.equal(await tucked(sp).locator('.ann-peek-bar').count(), 1, 'peek shows its countdown line');
  await sp.waitForTimeout(1200);
  await shots(sp, '4-peek');
  await tucked(sp).waitFor({ state: 'detached', timeout: 9000 });
  assert.ok(await mega(sp).isVisible(), 'back in 📣');
  // It does not peek again straight away.
  await sp.waitForTimeout(3500);
  assert.equal(await tucked(sp).count(), 0, 'one peek, not a loop');

  // Peek again; this time Sam touches it and it stays.
  await rewind(sp);
  await tucked(sp).waitFor({ timeout: 6000 });
  await tucked(sp).locator('.ann-b-meta').click();
  assert.equal(await tucked(sp).locator('.ann-peek-bar').count(), 0, 'touched: the countdown stops');
  await sp.waitForTimeout(7000);
  assert.ok(await tucked(sp).isVisible(), 'touched: it stays open');

  // Keep on Home: back as a normal card, 📣 gone.
  await tucked(sp).locator('.ann-t-keep').click();
  await waitForToast(sp, (t) => t.text === 'Back on your Home screen.');
  await mega(sp).waitFor({ state: 'detached' });
  await card(sp).waitFor();
  assert.equal(await tucked(sp).count(), 0);

  // Pat (leader) tucks it too; the toast says the band still sees it. ANNOUNCE-TUCK-JUMP: Home glides up, no frame
  // without the notice (on Home or flying) or 📣.
  await frameLog(p);
  await card(p).locator('.ann-b-x').click();
  const tuckLog = await frames(p);
  console.log('[ANNOUNCE-TUCK-JUMP tuck]', tuckLog.length, 'frames; header', tuckLog[0].header, '→', tuckLog[tuckLog.length - 1].header);
  assert.ok(tuckLog[0].header - tuckLog[tuckLog.length - 1].header > 60, 'Home moved up into the room the notice took');
  noJump(tuckLog, 'Pat ×'); neverGone(tuckLog, 'Pat ×', false);
  await waitForToast(p, (t) => /^Tucked into 📣 at the top\. The band still sees it until [A-Z][a-z]{2}, [A-Z][a-z]{2} \d+\.$/.test(t.text));
  await mega(p).waitFor();
  assert.equal(await p.locator('.ann-strip').count(), 0, 'no strip for the leader either');
  await card(sp).waitFor();   // still on Sam's Home
  // Sam tucks it again, with reduced motion on his phone: it changes at once, still with no frame without either.
  await sp.emulateMedia({ reducedMotion: 'reduce' });
  await frameLog(sp);
  await sp.locator('#announce-card .ann-b-x').click();
  const redLog = await frames(sp);
  neverGone(redLog, 'Sam × (reduced motion)', true);
  assert.ok(redLog.every((f) => !f.ghost), 'reduced motion: no flying copy');
  await sp.emulateMedia({ reducedMotion: null });
  await mega(sp).waitFor();

  // Pat takes it down for everyone: both 📣 go away.
  // Pat: 📣 → the card → its text opens Announcements with the tucked one showing → More actions → Take down.
  // ANNOUNCE-TUCK-JUMP: 📣 on Home opens the room for the card over ~280 ms; the card is drawn in full from its first
  // frame (no blank card), and Home glides down.
  await frameLog(p);
  await mega(p).click();
  const openLog = await frames(p);
  console.log('[ANNOUNCE-TUCK-JUMP open]', openLog.length, 'frames; header', openLog[0].header, '→', openLog[openLog.length - 1].header);
  assert.ok(openLog[openLog.length - 1].header - openLog[0].header > 60, 'Home moved down to make room');
  noJump(openLog, 'Pat 📣');
  openLog.forEach((f, i) => { if (f.card) assert.ok(f.minOp >= 0.9, `Pat 📣: frame ${i} shows the card's room with the card not drawn (opacity ${f.minOp})`); });
  assert.ok(openLog.every((f) => f.mega), '📣 stays while it is open');
  await tucked(p).locator('.ann-b-open').click();
  await p.waitForSelector('#oot-ann .ann-hidden[open] .ann-row');
  const row = p.locator('#oot-ann .ann-hidden .ann-row').first();
  await row.locator('.ann-manage summary').click();
  await row.locator('.ann-down').click();
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => t.text === 'Taken down for everyone');
  await p.click('#oot-ann .ann-close');
  await mega(p).waitFor({ state: 'detached', timeout: 15000 });
  await mega(sp).waitFor({ state: 'detached', timeout: 15000 });
  assert.equal(await card(sp).count(), 0);

  assert.deepEqual(pageErrors.filter((e) => /ANT-/.test(e)), [], 'no page errors');
});
