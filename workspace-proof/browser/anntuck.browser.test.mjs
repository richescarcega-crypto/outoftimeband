// Browser story test: ANN-TUCK (request 257, Dec 15; request 525, Dec 29). × on Home's announcement closes it for good:
// it never drops back down by itself. It waits in a gold 📣 on the band bar (every tab), with no number; 📣 opens it any
// time. With a last day it waits through that day; with none, 7 days for a bandmate, and for a leader as long as the
// band can see it. After that it's in Home ⋮ → Announcements. Ended or taken down: 📣 goes away by itself.
// Fictional band "Fictional Fridays": Pat (owner, posts) and Sam (musician). Galaxy width (412 × 770).
//
// Each person does what they would on their own phone: Home ⋮ → Announcements → New announcement → Post; × on Home;
// 📣 on the band bar; Announcements → Hidden for me → Show on my Home; Announcements → More actions → Take down for everyone.
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright, each its own browser context;
//   - REWIND: "8 days later" is made by moving this phone's saved closing time back in localStorage (page.evaluate); an
//     old "last dropped down" time from the version before is put there the same way, as an upgraded phone has one;
//   - TICK: the once-a-minute time check is run at once (page.evaluate) instead of waiting for the minute;
//   - the light-theme pictures flip body.light with page.evaluate (screenshots only; nothing is asserted from them);
//   - toasts are hidden before a picture (page.evaluate);
//   - ANNOUNCE-TUCK-JUMP: a requestAnimationFrame log is put in the page and read back (page.evaluate), around Pat's ×,
//     Pat's 📣 and Sam's × (with reduced motion emulated by Playwright for that one); the taps themselves are real.
//   - ANNOUNCE-TAKEDOWN-JUMP (second test): the same log on both phones around Post to the band and Take down (one
//     with reduced motion emulated on Sam's phone); the taps themselves are real.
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
const frameLog = (page, max = 150) => page.evaluate((max) => {
  const log = window.__annFrames = [];
  const top = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return r.height ? Math.round(r.top * 10) / 10 : null; };
  requestAnimationFrame(function f(now) {
    if (window.__annFrames !== log) return;
    const host = document.getElementById('announce-card');
    const hr = host && host.getClientRects().length ? host.getBoundingClientRect() : null;
    const cards = host ? [...host.querySelectorAll('.ann-b-card')] : [];
    const sp = document.querySelector('#sc-home > .ann-space');
    log.push({ t: Math.round(now), header: top('#home-header-row'), social: top('#home-social-row'), hostH: hr ? Math.round(hr.height) : 0,
      card: cards.length > 0 && !!hr && hr.height > 4, minOp: cards.length ? Math.min(...cards.map((c) => Number(getComputedStyle(c).opacity))) : null,
      space: sp ? Math.round(sp.getBoundingClientRect().height) : 0,
      ghost: !!document.querySelector('.ann-ghost'), mega: !!document.querySelector('#oot-band-bar .bb-ann') });
    if (log.length < max) requestAnimationFrame(f);
  });
}, max);
const frames = async (page, ms = 1800) => { await page.waitForTimeout(ms); return page.evaluate(() => { const l = window.__annFrames; window.__annFrames = null; return l; }); };
/** Take-3 review (Dec 24): the film is 824 px wide for a 412 px phone and the recorder repeats frames, so 40 film px is
 *  20 px here across two filmed frames. No Home landmark moves more than 16 px in any 33 ms (a filmed frame), nor in
 *  one drawn frame however late it comes (skipped with reduced motion, which changes at once). */
const STEP_MAX = 16;
function noJump(log, what) {
  for (const k of ['header', 'social']) for (let i = 1; i < log.length; i++) {
    const a = log[i - 1][k], b = log[i][k];
    if (a != null && b != null) assert.ok(Math.abs(b - a) <= STEP_MAX, `${what}: Home's ${k} moved ${Math.round(b - a)} px in one frame (frame ${i}, ${log[i].t - log[i - 1].t} ms): ${JSON.stringify(log.slice(Math.max(0, i - 2), i + 2))}`);
    for (let j = i - 1; j >= 0 && log[i].t - log[j].t <= 34; j--) {
      const c = log[j][k];
      if (c != null && b != null) assert.ok(Math.abs(b - c) <= STEP_MAX, `${what}: Home's ${k} moved ${Math.round(b - c)} px in ${log[i].t - log[j].t} ms (frames ${j}–${i}): ${JSON.stringify(log.slice(j, i + 1))}`);
    }
  }
}
/** The biggest landmark step between two frames (for the log). */
const peakStep = (log) => Math.max(0, ...log.slice(1).map((f, i) => Math.max(Math.abs((f.header ?? 0) - (log[i].header ?? 0)), Math.abs((f.social ?? 0) - (log[i].social ?? 0)))));
/** ANNOUNCE-TAKEDOWN-JUMP: no blank room on Home. A spacer only while the notice's copy is flying to 📣, and while the
 *  notice's room shows, the notice is drawn in full. */
function noBlank(log, what) {
  log.forEach((f, i) => {
    assert.ok(f.space <= 1 || f.ghost, `${what}: frame ${i} has an empty space where the notice was: ${JSON.stringify(log.slice(Math.max(0, i - 2), i + 2))}`);
    assert.ok(!(f.hostH > 4) || f.card, `${what}: frame ${i} shows the notice's room with no notice in it: ${JSON.stringify(f)}`);
    if (f.card) assert.ok(f.minOp >= 0.9, `${what}: frame ${i} shows the notice not fully drawn (opacity ${f.minOp})`);
  });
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
/** REWIND (named shortcut): this phone closed everything `days` ago, and carries the old version's drop-down time. */
const rewind = (page, days) => page.evaluate((days) => { const t = String(Date.now() - days * 86400000); for (const k of Object.keys(localStorage)) if (k.startsWith('oot_ann_closed_')) { localStorage.setItem(k, t); localStorage.setItem(k.replace('oot_ann_closed_', 'oot_ann_peek_'), t); } }, days);
/** TICK (named shortcut): the once-a-minute check, now. */
const tick = (page) => page.evaluate(() => _ootAnnTimeTick());

test('ANN-TUCK × closes the announcement into 📣 on the band bar and it stays closed; 📣 opens it any time; Show on my Home restores it; with no last day it leaves a bandmate\'s 📣 after a week and a leader\'s only when it\'s taken down', { timeout: 240000 }, async () => {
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
  await waitForToast(sp, (t) => /^Closed\. Tap 📣 at the top to see it again until [A-Z][a-z]{2}, [A-Z][a-z]{2} \d+\.$/.test(t.text));
  await mega(sp).waitFor();
  assert.equal(await card(sp).count(), 0, 'the card is gone from Home');
  assert.equal(await sp.locator('.ann-strip').count(), 0, 'no strip on Home');
  assert.equal(await mega(sp).getAttribute('aria-label'), 'Closed announcement. Show it');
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
  assert.equal(await tucked(sp).locator('.ann-t-keep').count(), 0, 'no Keep on Home button on it');
  await sp.waitForTimeout(6800);
  assert.ok(await tucked(sp).isVisible(), 'opened by hand, it stays open');
  await shots(sp, '3-opened-from-megaphone');
  // × tucks it away again: nothing saved, 📣 stays.
  await tucked(sp).locator('.ann-b-x').click();
  await tucked(sp).waitFor({ state: 'detached' });
  assert.ok(await mega(sp).isVisible());

  // Days later it still doesn't come back by itself, even after the app is reopened, and it's still in 📣 (it has a last day).
  await rewind(sp, 8);
  await sp.waitForTimeout(6000);
  assert.equal(await card(sp).count(), 0, 'it stays closed');
  await sp.reload();
  await mega(sp).waitFor({ timeout: 30000 });
  await sp.waitForTimeout(6000);
  assert.equal(await card(sp).count(), 0, 'reopening the app does not bring it back');
  assert.ok(await mega(sp).isVisible(), 'dated: 📣 keeps it through its last day');

  // Home ⋮ → Announcements → Hidden for me → Show on my Home: back as a normal card, 📣 gone.
  await annSheet(sp);
  await sp.locator('#oot-ann .ann-hidden > summary').click();
  await sp.locator('#oot-ann .ann-hidden .ann-show').click();
  await waitForToast(sp, (t) => t.text === 'Back on your Home screen.');
  await sp.click('#oot-ann .ann-close'); await J.closeOverlays(sp);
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
  console.log('[ANNOUNCE-TUCK-JUMP tuck] peak step', peakStep(tuckLog), 'px');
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
  // ANNOUNCE-TUCK-JUMP: 📣 on Home opens the room for the card over ~450-550 ms; the card is drawn in full from its first
  // frame (no blank card), and Home glides down.
  await frameLog(p);
  await mega(p).click();
  const openLog = await frames(p);
  console.log('[ANNOUNCE-TUCK-JUMP open]', openLog.length, 'frames; header', openLog[0].header, '→', openLog[openLog.length - 1].header);
  assert.ok(openLog[openLog.length - 1].header - openLog[0].header > 60, 'Home moved down to make room');
  console.log('[ANNOUNCE-TUCK-JUMP open] peak step', peakStep(openLog), 'px');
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

  // One with no last day: Sam's 📣 holds it for a week from the ×; Pat's as long as the band can see it.
  await post(p, 'New shared folder for photos.', () => p.selectOption('#oot-ann .ann-until', 'none'));
  await p.click('#oot-ann .ann-close'); await J.closeOverlays(p);
  await card(sp).waitFor({ timeout: 15000 });
  await card(sp).locator('.ann-b-x').click();
  await waitForToast(sp, (t) => t.text === 'Closed. Tap 📣 at the top to see it again this week.');
  await card(p).locator('.ann-b-x').click();
  await waitForToast(p, (t) => t.text === 'Tucked into 📣 at the top. The band still sees it until you take it down.');
  await mega(sp).waitFor(); await mega(p).waitFor();
  await rewind(sp, 6); await tick(sp);
  assert.ok(await mega(sp).isVisible(), 'six days on, still in 📣');
  await mega(sp).click(); await tucked(sp).waitFor(); await tucked(sp).locator('.ann-b-x').click(); await tucked(sp).waitFor({ state: 'detached' });
  await rewind(sp, 8); await rewind(p, 8); await tick(sp); await tick(p);
  await mega(sp).waitFor({ state: 'detached' });
  assert.equal(await card(sp).count(), 0, 'it leaves 📣, not back onto Home');
  assert.ok(await mega(p).isVisible(), "the leader's stays while the band can see it");
  await annSheet(sp);
  await sp.locator('#oot-ann .ann-hidden > summary').click();
  assert.equal(await sp.locator('#oot-ann .ann-hidden .ann-row').count(), 1, 'still in Announcements');
  await sp.click('#oot-ann .ann-close'); await J.closeOverlays(sp);

  assert.deepEqual(pageErrors.filter((e) => /ANT-/.test(e)), [], 'no page errors');
});

/** Posts from the Announcements sheet (Home ⋮ → Announcements → ＋ New announcement → Post to the band). `before` runs
 *  just before the Post tap. */
async function post(page, text, before) {
  await annSheet(page);
  await page.click('#oot-ann .ann-composer summary');
  await page.fill('#oot-ann .ann-new', text);
  if (before) await before();
  await page.click('#oot-ann .ann-post');
  await waitForToast(page, (t) => /Posted to the band/.test(t.text));
}
/** Take down for everyone on the sheet's first row in `panel` (More actions → Take down for everyone → Take down).
 *  `before` runs just before the confirm's Take down. */
async function takeDown(page, panel, before) {
  const row = page.locator('#oot-ann ' + panel + ' .ann-row').first();
  await row.locator('.ann-manage summary').click();
  await row.locator('.ann-down').click();
  await page.waitForSelector('#app-confirm-ok', { state: 'visible' });
  if (before) await before();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text === 'Taken down for everyone');
}
/** Home glided by more than `min` px (down when posted, up when taken down), with no jump and no blank room. */
function glided(log, what, dir, min = 40) {
  const first = log.find((f) => f.header != null), last = [...log].reverse().find((f) => f.header != null);
  const moved = (last.header - first.header) * dir;
  console.log(`[ANNOUNCE-TAKEDOWN-JUMP ${what}]`, log.length, 'frames; header', first.header, '→', last.header, '; peak step', peakStep(log), 'px');
  assert.ok(moved > min, `${what}: Home moved ${dir > 0 ? 'down' : 'up'} by the notice's room (${moved} px)`);
  noJump(log, what); noBlank(log, what);
}
/** Reduced motion: Home changes in one step (never an in-between position) and never shows a blank room. */
function atOnce(log, what) {
  const tops = log.map((f) => f.header).filter((v) => v != null);
  const distinct = [...new Set(tops)];
  console.log(`[ANNOUNCE-TAKEDOWN-JUMP ${what}] header positions`, distinct);
  assert.equal(distinct.length, 2, `${what}: Home moves once, at once (positions ${distinct.join(', ')})`);
  noBlank(log, what);
}

test('ANNOUNCE-TAKEDOWN-JUMP posting and taking a notice down glide Home on every phone (no jump, no blank space); the lesson\'s path (tucked, 📣, its text, Take down) too; reduced motion changes at once', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('ANT-pat2', [], null, CTX);
  await J.startBand(pat, 'Pat', 'pat@example.test', 'Fictional Fridays');
  const sam = await J.phone('ANT-sam2', [], null, CTX);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam', 'sam@example.test', 'Fictional Fridays');
  const p = pat.page, sp = sam.page;
  await J.openTab(p, 'home', '#home-social-row');
  await J.openTab(sp, 'home', '#home-social-row');
  const both = async () => { await frameLog(p, 400); await frameLog(sp, 400); };
  const read = async () => { const [a, b] = await Promise.all([frames(p, 3500), frames(sp, 3500)]); return [a, b]; };

  // 1. Pat posts: her Home (behind the sheet) and Sam's Home make room for it with a glide.
  await post(p, MSG, both);
  let [pl, sl] = await read();
  glided(pl, 'post, Pat', 1); glided(sl, 'post, Sam', 1);
  await card(sp).waitFor();
  await p.click('#oot-ann .ann-close'); await J.closeOverlays(p);   // CLOSE-BACK: the Home ⋮ it was opened from comes back: its ×
  await card(p).waitFor();

  // 2. Pat takes it down from the sheet's Active list while it's on both Homes: the notice stays drawn while its room
  //    closes (no empty block first, no snap).
  await annSheet(p);
  await takeDown(p, '', both);
  [pl, sl] = await read();
  glided(pl, 'take down, Pat', -1); glided(sl, 'take down, Sam', -1);
  assert.equal(await card(p).count(), 0); assert.equal(await card(sp).count(), 0);
  assert.equal(await p.locator('#announce-card').isVisible(), false, 'nothing left on Pat\'s Home');
  assert.equal(await sp.locator('#announce-card').isVisible(), false, 'nothing left on Sam\'s Home');
  await p.click('#oot-ann .ann-close'); await J.closeOverlays(p);   // CLOSE-BACK: the Home ⋮ it was opened from comes back: its ×

  // 3. The lesson's path: Pat posts again, tucks it (×), opens it from 📣, taps its text, and takes it down from Hidden
  //    for me. Her Home, with the opened card behind the sheet, and Sam's Home both glide.
  await post(p, 'Soundcheck at 4 sharp.');
  await p.click('#oot-ann .ann-close'); await J.closeOverlays(p);   // CLOSE-BACK: the Home ⋮ it was opened from comes back: its ×
  await card(p).waitFor(); await card(sp).waitFor({ timeout: 15000 });
  await card(p).locator('.ann-b-x').click();
  await mega(p).waitFor();
  await p.waitForFunction(() => !document.querySelector('.ann-ghost') && !document.querySelector('#sc-home > .ann-space'));
  await mega(p).click();
  await tucked(p).waitFor();
  await p.waitForTimeout(900);   // its room has opened
  await tucked(p).locator('.ann-b-open').click();
  await p.waitForSelector('#oot-ann .ann-hidden[open] .ann-row');
  await takeDown(p, '.ann-hidden', both);
  [pl, sl] = await read();
  glided(pl, 'lesson take down, Pat', -1); glided(sl, 'lesson take down, Sam', -1);
  await p.click('#oot-ann .ann-close'); await J.closeOverlays(p);   // CLOSE-BACK: the Home ⋮ it was opened from comes back: its ×
  await mega(p).waitFor({ state: 'detached', timeout: 15000 });

  // 4. Reduced motion on Sam's phone: the notice comes and goes at once, never a blank room.
  await sp.emulateMedia({ reducedMotion: 'reduce' });
  await post(p, 'Bring the long cables.', () => frameLog(sp, 400));
  atOnce(await frames(sp, 3500), 'post, Sam (reduced motion)');
  await card(sp).waitFor();
  await takeDown(p, '', () => frameLog(sp, 400));
  atOnce(await frames(sp, 3500), 'take down, Sam (reduced motion)');
  assert.equal(await card(sp).count(), 0);
  await sp.emulateMedia({ reducedMotion: null });

  assert.deepEqual(pageErrors.filter((e) => /ANT-/.test(e)), [], 'no page errors');
});
