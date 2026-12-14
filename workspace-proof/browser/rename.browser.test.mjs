// Browser story RN1 (PRODUCT-NAME, Dec 14): the app's name (OOT_BRAND.name in js/oot-brand.js; a placeholder until
// Rich picks the final one). Walks the screens where a customer reads the
// app's name, from a phone with nothing set up to a bandmate's phone, and checks none of them says "Out of Time"
// (the name of the band the app was first built for), while a returning musician from the original Out of Time app
// is told the app has the new name.
//   - Pat (a new bandleader): welcome, sign in, start Harbor Street Band, Help & tutorials, What's new.
//   - Sam (Pat's musician, the band in the private beta): Join the <name> beta, About the beta.
//   - A phone that used the original app: Welcome back, "The Out of Time app is now <name>".
//   - Files a private band sends: a setlist's Word document is headed with the band's own name (it said OUT OF TIME),
//     and a setlist sent to band chat is a file named after the band (it was OOT-…).
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build stand in for the staging build; phones are emulated with Playwright;
//   - the invitation link is handed from Pat's phone to Sam's by the test (Pat would text it);
//   - the band is put in the beta by writing betaBands/{band} directly in the emulator (Rich does it in his dashboard);
//   - "a phone that used the original app": its saved name choice (oot_me / oot_me_id) is written by an init script;
//   - Fill practice band (an admin tool, ?samples=1) adds the setlists; the phone's share menu (navigator.share) is a
//     stand-in that records the file it is handed; the chat message is read back from the emulator (an auditor's read);
//   - screenshots only: light mode is switched with the app's own toggleDarkMode() (what Display mode's button runs),
//     and the "proposal" pictures change the welcome card's top line in the page (nothing in the app changes).
// OOT_WRITE_RENAME_SAMPLES=1 writes the screenshots to docs/audit/2026-11-29-app-audit/samples/rename-bandroom/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const BRAND = require('../../js/oot-brand.js');   // the product's name: read, never typed
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Practice Band';   // "Practice" in the name: Fill practice band is offered only to such a band
const SLUG = BAND.replace(/[^A-Za-z0-9]+/g, '-');
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_RENAME_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'rename-bandroom') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-rename-'));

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

const flat = (t) => String(t).replace(/\s+/g, ' ').trim();
const hideToasts = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
/** Dark, then light (the app's own toggle, as Display mode's button), then back to dark. Screenshots only. */
async function shots(page, name) {
  await hideToasts(page); await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, name + '-dark.png') });
  await page.evaluate(() => window.toggleDarkMode());
  await hideToasts(page); await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, name + '-light.png') });
  await page.evaluate(() => window.toggleDarkMode());
}
const OLD = /Out of Time|OUT OF TIME/;
async function homeMenu(page, label) {
  for (let i = 0; i < 3; i++) {
    await J.openTab(page, 'home', '#home-menu-btn');
    await J.openHomeMenu(page);
    const item = await homeMenuItem(page, label);
    if (await item.count()) return item.first();
    await J.closeSheet(page); await page.waitForTimeout(500);
  }
  throw new Error('Home ⋮ never showed ' + label);
}

test('RN1 the app\'s name on every screen that names the app: welcome, sign in, Help, What\'s new, the beta, the upgrade; a band\'s files carry its own name', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const SHARE = () => { window.__sent = []; navigator.canShare = () => true; navigator.share = async (d) => { const files = []; for (const f of (d && d.files) || []) files.push({ name: f.name, text: await f.text() }); window.__sent.push({ title: d.title, text: d.text, files }); }; };
  const pat = await J.phone('RN1-pat', ['Out of Time', 'OUT OF TIME'], SHARE, CTX);
  const pp = pat.page;

  // ── 1. A new bandleader opens the app: the tab says the app's name; the welcome and sign-in cards. ──
  await pp.goto(J.appUrl());
  await J.waitOnb(pp, 'welcome');
  assert.equal(await pp.title(), BRAND.name);
  const welcome = await pp.innerText('#oot-onboard');
  assert.doesNotMatch(welcome, OLD);
  await shots(pp, '1-welcome');
  // Proposal only (needs the bandleader's yes): the card's top line names the app. Drawn in the page, then put back.
  const eyebrow = await pp.evaluate((name) => { const b = document.querySelector('#oot-onboard .onb-brand'); const t = b.textContent; b.textContent = name; return t; }, BRAND.upper);
  assert.equal(eyebrow, 'YOUR BAND, IN ONE PLACE');
  await shots(pp, 'P1-welcome-proposal-brand-line');
  await pp.evaluate((t) => { document.querySelector('#oot-onboard .onb-brand').textContent = t; }, eyebrow);
  await pp.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(pp, 'sign-in');
  await shots(pp, '2-sign-in');
  await pp.goto(J.appUrl());
  await J.waitOnb(pp, 'welcome');
  await pp.click('#oot-onboard .onb-go-create');
  await J.waitOnb(pp, 'create-account');
  await J.createAccount(pp, 'Pat Rivera', 'pat.rn@example.test');
  await J.waitOnb(pp, 'create-band');
  await pp.fill('#oot-onboard .onb-band-name', BAND);
  await pp.click('#oot-onboard .onb-create-band');
  await J.waitOnb(pp, 'none');
  await J.homeShows(pp, BAND);
  assert.equal(await pp.title(), BAND, 'inside a band, the tab is the band\'s name (as before)');

  // ── 2. Help & tutorials and What's new. ──
  await (await homeMenu(pp, 'Help & tutorials')).click();
  await pp.waitForSelector('#oot-help .hlp-overview');
  assert.doesNotMatch(await pp.innerText('#oot-help'), OLD);
  await shots(pp, '3-help');
  await pp.click('#oot-help .hlp-close'); await pp.waitForSelector('#oot-help', { state: 'detached' }).catch(() => {});
  await J.openTab(pp, 'home', '#home-menu-btn');
  await pp.click('#home-menu-btn');
  await pp.click('#home-menu-popup .hm-whatsnew');
  await pp.waitForSelector('#oot-whatsnew .wn-rel');
  assert.match(flat(await pp.innerText('#oot-whatsnew .wn-rel')), new RegExp('The app has a new name: ' + esc(BRAND.name) + '\\. Your bands, messages, songs and pay are all where you left them\\.'));
  await shots(pp, '4-whats-new');
  await pp.click('#oot-whatsnew .wn-close'); await pp.waitForSelector('#oot-whatsnew', { state: 'detached' });

  // ── 3. The band goes into the private beta; Sam joins from Pat's link: Join the <name> beta. ──
  const link = await J.inviteLink(pp);
  const bandId = await pp.evaluate(() => window._ootBandIdNow());   // PROBE (read only)
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaBands/' + bandId).set({ name: BAND, addedAt: new Date(), addedBy: 'rich-console' }); });   // SHORTCUT
  const sam = await J.phone('RN1-sam', ['Out of Time', 'OUT OF TIME'], null, CTX);
  const sp = sam.page;
  await sp.goto(link);
  await J.waitOnb(sp, 'invite');
  await sp.click('#oot-onboard .onb-go-create'); await J.waitOnb(sp, 'create-account');
  await J.createAccount(sp, 'Sam Okafor', 'sam.rn@example.test'); await J.waitOnb(sp, 'join');
  await sp.click('#oot-onboard .onb-join');
  await J.waitOnb(sp, 'beta-terms', 20000);
  assert.equal((await sp.innerText('#oot-onboard .onb-title')).trim(), 'Join the ' + BRAND.name + ' beta');
  await sp.locator('#oot-onboard .onb-help summary').click();
  assert.match(flat(await sp.innerText('#oot-onboard .onb-help')), new RegExp('Feedback you send may be used to improve ' + esc(BRAND.name) + ', without payment\\.'));
  await shots(sp, '5-join-the-beta');
  await J.betaGate(sp, 'join', BAND);
  await (await homeMenu(sp, 'About the beta')).click();
  await sp.waitForSelector('#oot-beta-notice #oot-beta-t');
  assert.equal((await sp.innerText('#oot-beta-notice #oot-beta-t')).trim(), 'You’re in the ' + BRAND.name + ' beta');
  await shots(sp, '6-about-the-beta');
  await sp.click('#oot-beta-notice .bn-close').catch(() => {});

  // ── 4. A phone that used the original Out of Time app: told the app's new name. ──
  const was = await J.phone('RN1-zach', ['OUT OF TIME'], () => { try { localStorage.setItem('oot_me', 'Zach Dennert'); localStorage.setItem('oot_me_id', '6'); } catch (e) {} }, CTX);   // SHORTCUT
  await was.page.goto(J.appUrl());
  await J.waitOnb(was.page, 'welcome-back');
  assert.match(flat(await was.page.innerText('#oot-onboard')), new RegExp('^YOUR BAND, IN ONE PLACE Welcome back, Zach The Out of Time app is now ' + esc(BRAND.name) + ', with accounts, so your messages and notes are yours alone\\. Open the invitation link your bandleader sent you'));
  assert.equal(await was.page.title(), BRAND.name);
  await shots(was.page, '7-welcome-back-original-app');

  // ── 5. Files a private band sends carry the band's name, never Out of Time's or OOT. ──
  await pp.goto(J.appUrl() + '&samples=1');
  await J.betaGate(pp, 'join', BAND);   // the band is in the beta now: Pat reads the terms too
  await J.openTab(pp, 'home', '#home-menu-btn');
  await pp.click('#home-menu-btn');
  await (await homeMenuItem(pp, 'Fill practice band')).click();
  await pp.click('#app-confirm-ok');
  await waitForToast(pp, (t) => t.text.startsWith('Practice band filled'), 90000);
  await pp.waitForFunction(() => typeof sets !== 'undefined' && sets.length >= 2, null, { timeout: 30000 });   // PROBE (read only)
  const first = await pp.evaluate(() => sets[0].name);   // PROBE (read only)
  await J.openTab(pp, 'sets', '#setlists-menu-btn');
  await pp.click('#setlists-menu-btn');
  await pp.locator('button.songs-sheet-btn', { hasText: 'Share all setlists' }).click();
  await pp.click('#oot-share-pv .spv-one');
  await pp.locator('#oot-song-pick .sp-row', { hasText: first }).first().click();
  await pp.waitForSelector('#oot-share-pv[data-kind="setlist"]');
  await pp.click('#oot-share-pv .spv-file[data-key="rtf"]');
  await pp.waitForFunction(() => window.__sent.some((x) => x.files.some((f) => /\.rtf$/.test(f.name))), null, { timeout: 5000 });
  const rtf = (await pp.evaluate(() => window.__sent)).flatMap((x) => x.files).find((f) => /\.rtf$/.test(f.name));
  assert.ok(rtf.name.startsWith(SLUG + '-'), rtf.name);
  assert.ok(rtf.text.includes('\\fs28\\b ' + BAND.toUpperCase() + '\\b0\\par'), 'the Word document is headed with the band\'s name');
  assert.doesNotMatch(rtf.text, OLD);
  await pp.click('#setlists-menu-btn');
  await pp.locator('button.songs-sheet-btn', { hasText: 'Share all setlists' }).click();
  await pp.waitForSelector('#oot-share-pv[data-kind="setlists"]');
  await pp.click('#oot-share-pv .spv-chat');
  let msg;
  for (let i = 0; i < 40 && !msg; i++) {
    const docs = await listDocs(testEnv, `bands/${bandId}/messages`).catch(() => ({}));   // an auditor's read
    msg = Object.values(docs).find((d) => d.shareType === 'setlists');
    if (!msg) await new Promise((r) => setTimeout(r, 250));
  }
  assert.ok(msg, 'the shared setlists reached band chat');
  assert.equal(msg.exportFilename, SLUG + '-AllSetlists.txt', 'the chat file is named after the band (it was OOT-AllSetlists.txt)');

  for (const s of [pat, sam, was]) {
    assert.deepEqual(await s.page.evaluate(() => window.__forbiddenSeen.slice()), [], 'no "Out of Time" on these phones (other than the upgrade line)');
  }
  assert.deepEqual(pageErrors.filter((e) => /RN1-/.test(e)), [], 'no page errors on these phones');
  for (const s of [pat, sam, was]) await s.ctx.close();
});
