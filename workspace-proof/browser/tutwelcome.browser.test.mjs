// Browser story TW1 (Dec 12, the bandleader: a one-time welcome on Home pointing every member to the tutorials).
// Pat starts a band: the first time Home settles, a card welcomes him with what the app does for a band (the highlight
// rows, WELCOME-HIGHLIGHTS), ▶ Watch the overview and Not now. Not now shows where to find them (⋮ at the top of Home → Help & tutorials), Got it closes it, and it never
// comes back, not after a reload either. The band is in the private beta: Sam joins through Pat's invitation, reads the
// beta terms (no card over them), taps Join beta, lands on Home and gets the card; ▶ Watch the overview opens Help with
// the overview first; reopening the app shows nothing. The smaller "New here?" line doesn't show as well. The beta
// administrator (and only they) can open the same card again from Home ⋮ → Admin → Preview tutorials welcome, as often as
// they like; previewing saves nothing.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the test harness marks the card as already seen on every phone (so the other tests' screens and tutorial
//     recordings stay as they are); this test clears that mark once per tab with its own start-up script;
//   - the band is put in the beta by writing betaBands/{band} directly in the emulator (Rich adds it from the Beta
//     dashboard), and the band's id is read with page.evaluate;
//   - Pat is made the beta administrator by writing betaAdmins/{uid} in the emulator (the Firebase console, for Rich);
//   - the light-mode pictures switch body.light through page.evaluate (pictures only, no assertions depend on them).
// OOT_TW_SHOTS=<dir> saves both cards in dark and light at 390×844.
//
// Browser story TW2 (Dec 26, WELCOME-HIGHLIGHTS, the bandleader: "make these… items and that when you tap it there's a
// larger narrative"): on a small 360×640 phone in a build with the Assistant, the card lists the nine highlights in his
// order, each a one-line button of at least 44 px; ▶ Watch the overview and Not now are on screen without scrolling;
// tapping a row opens its paragraph, tapping another closes the first, and the buttons stay on screen; on a 390×844
// phone all nine rows show without scrolling. Not now leads to the second card. (TW1 covers ▶ Watch the overview →
// Help and the build without the Assistant: eight rows, no Assistant.)
// Extra shortcut in TW2: the staging switch is injected (window.OOT_STAGING, as staging/build-staging.mjs writes it) so
// the Assistant is in the build, and the 390×844 check resizes the same phone's window.
// OOT_TW_SHOTS also saves the v2 pictures: collapsed dark and light at 390, the Assistant row open, collapsed at 360×640.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, homeMenuItem } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_TW_SHOTS || '';
/** SHORTCUT: undo the harness's "already seen" mark. The harness writes it on every page load, so this keeps what the
 *  app itself saved across a reload (copied aside as the page goes away) and clears the harness's mark on a fresh tab. */
const FRESH = () => { try {
  const K = 'oot_tut_welcome', kept = sessionStorage.getItem('tw_keep');
  if (kept) localStorage.setItem(K, kept); else localStorage.removeItem(K);
  addEventListener('pagehide', () => { try { sessionStorage.setItem('tw_keep', localStorage.getItem(K) || ''); } catch (e) {} });
} catch (e) {} };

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

const card = (page) => page.locator('#oot-tutwelcome .tw-card');
/** The highlights, in the bandleader's order (js/oot-welcome-tutorials.js HIGHLIGHTS). */
const TITLES = ['Riffley types for you', 'Propose gigs and rehearsals', 'Band and personal calendar', 'Song details fill themselves in',
  'One setlist on every phone', 'Stage mode for the gig', 'A gig flyer in a few taps', 'Gig pay, split and tracked', 'All your bands in one app'];
const LEAD = 'WELCOME TO GIGLINE Welcome to Harbor Street Band’s app Gigs, rehearsals, songs and pay for the whole band, on everyone’s phone. Tap any item to read more.';
const rowTitles = (page) => page.locator('#oot-tutwelcome .tw-hl .tw-ht').allInnerTexts();
const head = async (page) => (await page.locator('#oot-tutwelcome .tw-head').innerText()).replace(/\s+/g, ' ').trim();
/** The card after Not now while more opens are to go (SHOW-3-TIMES). */
const AGAIN = (title, times) => 'OKAY, NOT NOW ' + title + ' So this will open ' + times + ' when you open the app. Watch the overview and it won’t show again. Got it ▶ Watch the overview';
const text = async (page) => (await card(page).innerText()).replace(/\s+/g, ' ').trim();
async function shots(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const theme of ['dark', 'light']) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), theme === 'light');   // SHORTCUT (pictures only)
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + theme + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
/** Nothing opens for a few seconds (the card checks every 0.8 s and waits for two settled checks). */
async function staysAway(page, why) {
  await page.waitForTimeout(3500);
  assert.equal(await page.locator('#oot-tutwelcome').count(), 0, why);
}

const overviewOpen = async (p) => {
  await p.waitForFunction(() => { const v = document.querySelector('#oot-help video'); return v && v.getBoundingClientRect().height > 100 && /tutorials\/overview\.mp4/.test(v.currentSrc || v.src || (v.querySelector('source') || {}).src || ''); }, null, { timeout: 15000 });
  assert.equal(await p.locator('#oot-tutwelcome').count(), 0);
};
test('TW1 a one-time tutorials welcome on Home: the leader after starting a band, a bandmate after Join beta; Not now says where Help is; never again', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();

  // ── Pat starts Harbor Street Band; Home settles and the card opens. ──
  const pat = await J.phone('TW1-pat', [], FRESH, CTX);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(pat.page, 'home', '#home-menu-btn');
  await card(pat.page).waitFor({ timeout: 15000 });
  assert.equal(await head(pat.page), LEAD);
  // The live build has no Assistant: its row stays out (the card claims only what this build has).
  assert.deepEqual(await rowTitles(pat.page), TITLES.slice(1));
  assert.equal(await pat.page.locator('#oot-tutwelcome .tw-nar:visible').count(), 0, 'every paragraph closed to start');
  assert.equal(await pat.page.locator('#oot-tutwelcome .tw-go').innerText(), '▶ Watch the overview');
  await shots(pat.page, 'tw-1-welcome');

  // Not now → it says it will open two more times (SHOW-3-TIMES); Got it lands on Home. Pat started the band, so
  // the card names no bandleader to him. He closes it on the next two opens too; then it says where Help is, for good.
  await pat.page.click('#oot-tutwelcome .tw-later');
  assert.equal(await text(pat.page), AGAIN('Worth a few minutes', 'two more times'));
  await shots(pat.page, 'tw-2-not-now');
  await pat.page.click('#oot-tutwelcome .tw-ok');
  await pat.page.waitForSelector('#oot-tutwelcome', { state: 'detached' });
  await staysAway(pat.page, 'once per open');
  for (const left of ['one more time', null]) {
    await pat.page.reload(); await J.homeShows(pat.page, 'Harbor Street Band');
    await card(pat.page).waitFor({ timeout: 15000 });
    await pat.page.click('#oot-tutwelcome .tw-later');
    assert.equal(await text(pat.page), left ? AGAIN('Worth a few minutes', left) : 'ANY TIME YOU LIKE The tutorials are in Help Tap ⋮ at the top of Home, then Help & tutorials. Got it');
    await pat.page.click('#oot-tutwelcome .tw-ok');
    await pat.page.waitForSelector('#oot-tutwelcome', { state: 'detached' });
  }
  await staysAway(pat.page, 'closed for good after three opens');
  await pat.page.reload(); await J.homeShows(pat.page, 'Harbor Street Band');
  await staysAway(pat.page, 'not after reopening the app');
  assert.equal(await pat.page.locator('#oot-newhere').count(), 0, 'the smaller "New here?" line is off too');
  // What the second card says is true: ⋮ at the top of Home → Help & tutorials.
  await pat.page.click('#home-menu-btn');
  await pat.page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await pat.page.waitForSelector('#oot-help .hlp-overview');
  await pat.page.click('#oot-help .hlp-close'); await pat.page.waitForSelector('#oot-help', { state: 'detached' }).catch(() => {});

  // ── The band goes into the beta; Sam joins through Pat's invitation. ──
  const link = await J.inviteLink(pat.page);
  const bandId = await pat.page.evaluate(() => window._ootBandIdNow());   // SHORTCUT (read only)
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaBands/' + bandId).set({ name: 'Harbor Street Band', addedAt: new Date(), addedBy: 'rich-console' }); });   // SHORTCUT
  const sam = await J.phone('TW1-sam', [], FRESH, CTX);
  await sam.page.goto(link);
  await J.waitOnb(sam.page, 'invite');
  await sam.page.click('#oot-onboard .onb-go-create'); await J.waitOnb(sam.page, 'create-account');
  await J.createAccount(sam.page, 'Sam Rivers', 'sam@example.test'); await J.waitOnb(sam.page, 'join');
  await sam.page.click('#oot-onboard .onb-join');
  await J.waitOnb(sam.page, 'beta-terms', 20000);
  await staysAway(sam.page, 'never over the beta terms');
  await J.betaGate(sam.page, 'join', 'Harbor Street Band');
  await card(sam.page).waitFor({ timeout: 15000 });
  assert.equal(await head(sam.page), LEAD);
  // ▶ Watch the overview → the film opens itself, not the Help list; its × goes back to Home (OVERVIEW-FACTS).
  await sam.page.click('#oot-tutwelcome .tw-go');
  await overviewOpen(sam.page);
  await sam.page.click('#oot-help .hlp-close'); await sam.page.waitForSelector('#oot-help', { state: 'detached' }).catch(() => {});
  await staysAway(sam.page, 'done after watching');
  await sam.page.reload(); await J.homeShows(sam.page, 'Harbor Street Band');
  await staysAway(sam.page, 'not after reopening the app');
  assert.equal(await sam.page.locator('#oot-newhere').count(), 0, 'no second nudge on the photo');

  // ── Sam has no preview; Pat, made the beta administrator, can open the card again whenever he likes. ──
  await sam.page.click('#home-menu-btn');
  await sam.page.waitForSelector('#home-menu-popup #home-action-sheet');
  assert.equal(await sam.page.locator('#home-menu-popup button', { hasText: 'Preview tutorials welcome' }).count(), 0, 'administrator only');
  const patUid = await pat.page.evaluate(() => firebase.auth().currentUser.uid);   // SHORTCUT (read only)
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaAdmins/' + patUid).set({ note: 'console' }); });   // SHORTCUT
  await pat.page.reload(); await J.betaGate(pat.page, 'join', 'Harbor Street Band');   // his band is in the beta now: he joins too
  await staysAway(pat.page, 'already seen on this phone: not again after Join beta');
  await pat.page.waitForFunction(() => window._ootBetaRun && window._ootBetaRun.admin === true, null, { timeout: 15000 });
  for (let i = 0; i < 2; i++) {
    await J.openTab(pat.page, 'home', '#home-menu-btn');
    await pat.page.click('#home-menu-btn');
    await (await homeMenuItem(pat.page, 'Preview tutorials welcome')).click();
    await card(pat.page).waitFor({ timeout: 5000 });
    assert.equal(await head(pat.page), LEAD);
    await pat.page.click('#oot-tutwelcome .tw-later');
    assert.match(await text(pat.page), /will open two more times/);
    await pat.page.click('#oot-tutwelcome .tw-ok');
    await pat.page.waitForSelector('#oot-tutwelcome', { state: 'detached' });
  }
  await pat.page.reload(); await J.homeShows(pat.page, 'Harbor Street Band');
  await staysAway(pat.page, 'previewing saves nothing and opens nothing by itself');
});

/** A plain caption under a picture (pictures only). */
async function captioned(page, file, caption) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const png = await page.screenshot();
  const vp = page.viewportSize();
  const cap = await browser.newPage({ viewport: { width: vp.width + 40, height: vp.height + 140 }, deviceScaleFactor: 2 });
  await cap.setContent('<body style="margin:0;background:#fff;font:700 22px/1.3 Arial,sans-serif;color:#111;text-align:center">' +
    '<img style="display:block;margin:20px auto 0;width:' + vp.width + 'px;height:' + vp.height + 'px;border:1px solid #999" src="data:image/png;base64,' + png.toString('base64') + '">' +
    '<div style="padding:14px 16px">' + caption.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</div></body>');
  await cap.screenshot({ path: path.join(SHOTS, file), fullPage: true });
  await cap.close();
}
const light = (page, on) => page.evaluate((l) => document.body.classList.toggle('light', l), on);   // SHORTCUT (pictures only)

test('TW2 the highlights on a 360×640 phone: nine one-line rows, the buttons always on screen, one paragraph open at a time; Not now → where Help is', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const STAGING = () => { window.OOT_STAGING = true; };   // SHORTCUT: a build with the Assistant (staging)
  const pat = await J.phone('TW2-pat', [], FRESH, { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await pat.page.addInitScript(STAGING);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(pat.page, 'home', '#home-menu-btn');
  await card(pat.page).waitFor({ timeout: 15000 });
  const p = pat.page;
  // The "Welcome to … Start with your logo" note after starting the band has gone first: nothing sits over the card.
  assert.equal(await p.evaluate(() => { const t = document.getElementById('app-toast'); if (!t || !t.getClientRects().length) return false; const cs = getComputedStyle(t); return cs.display !== 'none' && Number(cs.opacity) > 0.05; }), false, 'no note over the card');
  assert.equal(await head(p), LEAD);
  assert.deepEqual(await rowTitles(p), TITLES, 'the nine highlights, in his order');

  // Every row is a button with aria-expanded, at least 44 px tall, one line, text 13 px or more.
  const rows = await p.$$eval('#oot-tutwelcome .tw-hl', (bs) => bs.map((b) => { const t = b.querySelector('.tw-ht'); const r = b.getBoundingClientRect(); const cs = getComputedStyle(t);
    return { tag: b.tagName, exp: b.getAttribute('aria-expanded'), h: r.height, font: parseFloat(cs.fontSize), oneLine: t.getClientRects().length === 1 && t.scrollWidth <= t.clientWidth + 1 && r.height < 50 }; }));
  rows.forEach((r, i) => {
    assert.equal(r.tag, 'BUTTON'); assert.equal(r.exp, 'false', TITLES[i] + ' starts closed');
    assert.ok(r.h >= 44, TITLES[i] + ' is at least 44 px tall (' + r.h + ')');
    assert.ok(r.font >= 13, TITLES[i] + ' text is 13 px or more'); assert.ok(r.oneLine, TITLES[i] + ' fits one line');
  });
  /** The card inside the screen, and both buttons fully on screen and not covered. */
  async function buttonsOnScreen(why) {
    const g = await p.evaluate(() => { const box = (s) => document.querySelector(s).getBoundingClientRect();
      const go = box('#oot-tutwelcome .tw-go'), later = box('#oot-tutwelcome .tw-later'), c = box('#oot-tutwelcome .tw-card');
      const hit = (r) => { const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el && (el.closest('.tw-go') || el.closest('.tw-later')) ? true : false; };
      return { vh: innerHeight, go: go.bottom, later: later.bottom, laterTop: later.top, card: [c.top, c.bottom], goHit: hit(go), laterHit: hit(later) }; });
    assert.ok(g.card[0] >= 0 && g.card[1] <= g.vh, why + ': the card is inside the screen ' + JSON.stringify(g));
    assert.ok(g.later <= g.vh && g.go <= g.vh, why + ': both buttons on screen ' + JSON.stringify(g));
    assert.ok(g.goHit && g.laterHit, why + ': both buttons can be tapped');
  }
  await buttonsOnScreen('collapsed at 360×640');
  await captioned(p, 'welcome-v2-collapsed-360x640.png', 'Collapsed card on a small phone (360 × 640): the buttons stay pinned at the bottom; the list scrolls');

  // Tap a row: its paragraph opens in place. Tap another: that one opens and the first closes.
  const btn = (i) => p.locator('#oot-tutwelcome .tw-hl').nth(i);
  const nar = (i) => p.locator('#oot-tutwelcome .tw-nar').nth(i);
  await btn(0).click();
  assert.equal(await btn(0).getAttribute('aria-expanded'), 'true');
  assert.ok(await nar(0).isVisible());
  assert.match(await nar(0).innerText(), /^Your AI assistant, and a time-saving way to cut down on manual entry\. In the Home ⋮ menu, describe what you need/);
  assert.match(await nar(0).innerText(), /blackout days/);
  assert.match(await nar(0).innerText(), /Look it over, then one tap sends it to the band\.$/);
  // WELCOME-COPY-V3 (Dec 26, the bandleader): "blackout days or personal days", never "busy days"; plain adult wording
  // (no exclamation marks, no em dashes) in all nine paragraphs.
  for (const t of await p.locator('#oot-tutwelcome .tw-nar').allTextContents()) {
    assert.doesNotMatch(t, /busy days|[!\u2014]/, 'no "busy days", exclamation marks or em dashes: ' + t);
  }
  assert.ok(parseFloat(await nar(0).locator('p').evaluate((e) => getComputedStyle(e).fontSize)) >= 13, 'paragraph text 13 px or more');
  await buttonsOnScreen('with the Assistant open');
  await btn(1).click();
  assert.equal(await btn(0).getAttribute('aria-expanded'), 'false', 'the first closes');
  assert.ok(!(await nar(0).isVisible()));
  assert.equal(await btn(1).getAttribute('aria-expanded'), 'true');
  assert.match(await nar(1).innerText(), /^Settle the date without chasing a group text\. Send a gig offer or rehearsal proposal/);
  assert.equal(await p.locator('#oot-tutwelcome .tw-nar:visible').count(), 1, 'one open at a time');
  // The last row, scrolled to, opens too, and the buttons still stay put.
  await btn(8).scrollIntoViewIfNeeded(); await btn(8).click();
  assert.ok(await nar(8).isVisible()); assert.equal(await btn(1).getAttribute('aria-expanded'), 'false');
  await buttonsOnScreen('with the last row open');
  await btn(8).click();
  assert.equal(await p.locator('#oot-tutwelcome .tw-nar:visible').count(), 0, 'tapping the open row closes it');

  // On a 390×844 phone all nine rows show at once, no scrolling.
  await p.setViewportSize({ width: 390, height: 844 });   // SHORTCUT: the same phone, a bigger window
  await p.waitForTimeout(200);
  await p.locator('#oot-tutwelcome .tw-rows').evaluate((l) => { l.scrollTop = 0; });
  const fit = await p.locator('#oot-tutwelcome .tw-rows').evaluate((l) => ({ sh: l.scrollHeight, ch: l.clientHeight }));
  assert.ok(fit.sh <= fit.ch + 1, 'all nine rows fit at 390×844 ' + JSON.stringify(fit));
  await buttonsOnScreen('collapsed at 390×844');
  if (SHOTS) {
    await captioned(p, 'welcome-v2-collapsed-390-dark.png', 'Collapsed card, dark mode (390 wide)');
    await light(p, true); await p.waitForTimeout(150);
    await captioned(p, 'welcome-v2-collapsed-390-light.png', 'Collapsed card, light mode (390 wide): the card stays dark');
    await light(p, false);
    await btn(0).click(); await p.waitForTimeout(250);
    await captioned(p, 'welcome-v2-assistant-open-390.png', 'The Assistant row tapped open, dark (390 wide): the final wording');
    await btn(0).click();
  }

  // Not now → the second card: it will open two more times.
  await p.click('#oot-tutwelcome .tw-later');
  assert.equal(await text(p), AGAIN('Worth a few minutes', 'two more times'));
  await p.click('#oot-tutwelcome .tw-ok');
  await p.waitForSelector('#oot-tutwelcome', { state: 'detached' });
  await staysAway(p, 'once per open');
});

// Browser story TW3 (Dec 26, SHOW-3-TIMES, the bandleader: "show it for the next three times they open it and when they
// try to close it you can say it's going to open two more times because Rich really wants you to look at it and if they
// click through it you don't have to show it again"). Pat starts Harbor Street Band and invites Sam and Lee.
//   Sam: the card opens on Home; Not now → "Pat really wants you to see these · So this will open two more times…";
//   Got it lands on Home with nothing over it; nothing more in this open. Opens the app again: the card; Not now →
//   "one more time". Third open: the card; Not now → where Help is (the old second card); Got it. Fourth open: nothing.
//   Lee: the card on the first open; Not now, then ▶ Watch the overview on the second card → Help with the overview;
//   it never opens again.
// Each bandmate gets their own invitation (links work once).
// Shortcuts a customer can't take: the harness marks the card as already seen on every phone; Sam's and Lee's phones
// clear that mark once (FRESH, as in TW1), Pat's keeps it. "Opening the app again" is a page reload; coming back
// after 30 minutes away (the other way an open is counted) is not exercised here.
test('TW3 a bandmate sees the card on three opens: Not now says Pat wants them to look and how many times are left; watching ends it', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('TW3-pat', [], null, CTX);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  const link = await J.inviteLink(pat.page);

  const sam = await J.phone('TW3-sam', [], FRESH, CTX);
  await J.join(sam, link, 'Sam Rivers', 'sam@example.test', 'Harbor Street Band');
  const s = sam.page;
  const expect = [AGAIN('Pat really wants you to see these', 'two more times'), AGAIN('Pat really wants you to see these', 'one more time'),
    'ANY TIME YOU LIKE The tutorials are in Help Tap ⋮ at the top of Home, then Help & tutorials. Got it'];
  for (let open = 0; open < 3; open++) {
    if (open) { await s.reload(); await J.homeShows(s, 'Harbor Street Band'); }
    await card(s).waitFor({ timeout: 15000 });
    assert.equal(await head(s), LEAD, 'open ' + (open + 1) + ': the welcome with the features');
    await s.click('#oot-tutwelcome .tw-later');
    assert.equal(await text(s), expect[open], 'open ' + (open + 1) + ': Not now');
    if (open === 0) await shots(s, 'tw-3-not-now-member');
    await s.click('#oot-tutwelcome .tw-ok');
    await s.waitForSelector('#oot-tutwelcome', { state: 'detached' });
    assert.ok(await s.locator('#sc-home').isVisible(), 'back on Home');
    if (open === 0) await staysAway(s, 'only once per open');
  }
  await s.reload(); await J.homeShows(s, 'Harbor Street Band');
  await staysAway(s, 'done after three opens');

  const lee = await J.phone('TW3-lee', [], FRESH, CTX);
  await J.join(lee, await J.inviteLink(pat.page), 'Lee Park', 'lee@example.test', 'Harbor Street Band');
  const l = lee.page;
  await card(l).waitFor({ timeout: 15000 });
  await l.click('#oot-tutwelcome .tw-later');
  assert.equal(await text(l), AGAIN('Pat really wants you to see these', 'two more times'));
  await l.click('#oot-tutwelcome .tw-go');
  await overviewOpen(l);
  await l.click('#oot-help .hlp-close'); await l.waitForSelector('#oot-help', { state: 'detached' }).catch(() => {});
  await l.reload(); await J.homeShows(l, 'Harbor Street Band');
  await staysAway(l, 'watching ends it for good');
});
