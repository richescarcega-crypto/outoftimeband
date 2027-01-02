// ASSIST-SEARCH-BAR browser stories (Dec 26, the bandleader: "a search pill or bar… tap and speak… and then you can
// provide one or more options"; mock-ups approved, "Yes let's build it"). Local emulators, a fictional band, a 390 × 844
// phone. Home ⋮ → Assistant opens on one bar and a big mic; the words are ranked by the phone's own rules:
//   SB1 a clear ask → Best match (what it understood, as tags) → "Open New gig" → the New gig form, filled from the
//       same words (said once), with the one line; nothing reaches the band before the form's own button;
//   SB2 vague words → equal choices, and each opens its own form;
//   SB3 nothing matches → "I can't help with that one yet." and "Show everything I can do ›", the full list;
//   SB4 the mic where speech recognition isn't there (or is an iPhone home-screen app): the cursor goes in the bar and
//       "Tap the mic on your keyboard" shows. Never silently nothing.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; the band is made through the screens;
//   - the staging flag is injected (addInitScript: window.OOT_STAGING) with no assistant worker address, so only the
//     phone's rules read the words (the worker path is covered by assist-ai);
//   - SB4 removes the browser's speech API, or poses as an iPhone home-screen app (user agent and navigator.standalone),
//     in an init script;
//   - Firestore is read with rules off to check nothing was written; never written;
//   - pictures: the light theme is switched with body.classList (OOT_ASSIST_SHOTS=dir).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, homeMenuItem, closeEditorDiscarding } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SHOTS = process.env.OOT_ASSIST_SHOTS || '';
const PHONE = { viewport: { width: 390, height: 844 } };
let testEnv, server, browser;
const J = journeys(() => server);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const iso = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const STAGING = 'window.OOT_STAGING = true;';

/** A Friday in next month, as words and as a day. */
function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7);
  return { iso: iso(d), say: MON[d.getMonth()] + ' ' + d.getDate(), label: WD[d.getDay()] + ' ' + MON[d.getMonth()] + ' ' + d.getDate() };
}
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
const WATCHED = ['events', 'gigdetails', 'proposals', 'announcements', 'offers', 'gigOffers', 'messages', 'availability'];
async function bandData(b) { const out = {}; for (const c of WATCHED) out[c] = await listDocs(testEnv, 'bands/' + b + '/' + c); return JSON.stringify(out); }

const DPR = SHOTS ? { deviceScaleFactor: 2 } : {};
async function shoot(page, name) {
  if (!SHOTS) return;
  await page.evaluate(() => { const s = document.querySelector('#oot-assist .oot-action-sheet'); if (s) s.scrollTop = 0; });
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => { document.body.classList.toggle('light', t === 'light'); const x = document.getElementById('app-toast'); if (x) x.style.display = 'none'; }, theme);   // pictures only
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + theme + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
/** Home ⋮ → Assistant, as a person would: the bar, not a list. */
async function openAssistant(page) {
  await page.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 });
  await J.closeOverlays(page);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Ask Riffley')).click();
  await page.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find');
}
/** Close whatever form the Assistant opened, as a person would (its ×; "Discard" if it asks). */
async function closeForm(page) {
  if (await page.isVisible('#gig-detail-modal.on')) await closeEditorDiscarding(page).catch(() => {});
  if (await page.isVisible('#reh-sheet button[aria-label="Close"]')) {
    await page.click('#reh-sheet button[aria-label="Close"]');
    try { await page.waitForSelector('#app-confirm', { state: 'visible', timeout: 1500 }); await page.click('#app-confirm-ok'); } catch (e) {}
    await page.waitForSelector('#reh-sheet', { state: 'detached', timeout: 5000 });
  }
  if (await page.isVisible('#oot-ann .ann-close')) { await page.click('#oot-ann .ann-close'); await page.waitForSelector('#oot-ann', { state: 'detached', timeout: 5000 }); }
  await J.closeOverlays(page);
}
/** Type the words in the bar and tap the keyboard's Search (Enter). */
async function say(page, words) {
  await page.fill('#oot-assist .as-find', words);
  await page.press('#oot-assist .as-find', 'Enter');
}
const results = (page) => page.innerText('#oot-assist .as-results').then(flat);
const cards = (page) => page.$$eval('#oot-assist .as-results .as-rcard', (x) => x.map((c) => ({ a: c.getAttribute('data-a'), best: c.classList.contains('as-best'), name: c.querySelector('.as-rn').textContent.trim() })));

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

test('SB1-SB3 one bar and a big mic: a clear ask opens its form filled from the same words; vague words give equal choices that each open their form; words that fit nothing offer the forms, Personal first, and the full list', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const rich = await J.phone('SB-rich', [], STAGING, PHONE);
  await J.startBand(rich, 'Rich Rivers', 'rich@searchbar.example.test', 'Harbor Search Band');
  const B = await bandId('Harbor Search Band'), p = rich.page;
  await p.reload(); await J.homeShows(p, 'Harbor Search Band');
  const data0 = await bandData(B);

  // ── Opened: the bar, the mic, one line, things to try; no list ──
  await openAssistant(p);
  assert.equal(await p.getAttribute('#oot-assist .as-find', 'placeholder'), 'What do you want to do?');
  assert.ok(await p.isVisible('#oot-assist .as-mic'), 'the big mic');
  assert.equal(flat(await p.innerText('#oot-assist .as-mic-hint')), 'Tap to type Tap to talk');
  assert.match(flat(await p.innerText('#oot-assist .as-try')), /^Tap one to try it Gig at Elks Lodge Friday, 8 to 11 I’m away next weekend Add Valerie to our songs Rehearse Tuesday or Wednesday at 7$/i);
  assert.equal(await p.isVisible('#oot-assist .as-step-pick'), false, 'no list on the first screen');
  assert.equal(flat(await p.innerText('#oot-assist .as-all')), 'Show everything I can do ›');
  await shoot(p, 'assist-1-opened');

  // ── SB1 a clear ask: the best match, what it understood, near matches; Open fills the form from the same words ──
  await say(p, `gig at the Blue Note ${F.say} load in 6`);
  await p.waitForSelector('#oot-assist .as-results .as-best');
  const c1 = await cards(p);
  assert.deepEqual(c1.map((c) => c.a), ['gig', 'gigOffer', 'gigChange']);
  assert.equal(c1[0].name, 'New gig · Blue Note · ' + F.label);
  const best = flat(await p.innerText('#oot-assist .as-best'));
  assert.match(best, /Puts it on the Calendar and alerts the band\./);
  assert.match(best, /Venue Blue Note/); assert.match(best, new RegExp('Date ' + F.label.replace(/ /g, ',? ?'))); assert.match(best, /Load-in 6:00 PM/);
  assert.match(await results(p), /^Best match .* Open New gig Or did you mean .*Gig offer .* Change a gig /i);
  assert.equal(await p.isVisible('#oot-assist .as-try'), false, 'the examples step aside once there are words');
  const noRed = await p.evaluate(() => Array.from(document.querySelectorAll('#oot-assist *')).every((el) => { const c = getComputedStyle(el); return ![c.color, c.borderTopColor, c.backgroundColor].some((v) => /^rgba?\((?:2[0-5]\d|1[89]\d), (?:[0-6]?\d), (?:[0-6]?\d)/.test(v)); }));
  assert.ok(noRed, 'no red anywhere');
  await shoot(p, 'assist-2-gig-with-details');
  await p.click('#oot-assist .as-open');
  await p.waitForFunction(() => { const n = document.querySelector('.oot-af-note'); return n && n.offsetParent !== null; }, null, { timeout: 15000 });
  assert.equal(await p.evaluate(() => !!document.getElementById('oot-assist')), false, 'the Assistant handed over to the form');
  assert.equal(await p.inputValue('#gd-venue'), 'Blue Note', 'filled from the same words, said once');
  assert.equal(await p.inputValue('#gd-date'), F.iso);
  assert.equal(await p.inputValue('#gd-loadin'), '6:00 PM');
  assert.match(flat(await p.innerText('.oot-af-note .oot-af-from')), /^Tap any field to edit\.$/);
  assert.equal(await bandData(B), data0, 'nothing written before the form\'s own Add gig');
  await closeForm(p);

  // ── SB2 vague words: equal choices, no primary; each opens its own form ──
  for (const [a, opened] of [['gigOffer', '#reh-sheet .gof-form'], ['announcement', '#oot-ann .ann-new']]) {
    await openAssistant(p);
    await say(p, 'share with the band');
    await p.waitForSelector('#oot-assist .as-results .as-rcard');
    assert.deepEqual((await cards(p)).map((c) => [c.a, c.best]), [['gigOffer', false], ['announcement', false]]);
    assert.match(await results(p), /^Which one\? .*Gig offer Ask the band In, Maybe or Out first\. Nothing is booked yet\. › .*Announcement Goes on every bandmate’s Home and alerts their phones\. ›$/i);
    assert.equal(await p.isVisible('#oot-assist .as-open'), false, 'no primary button among equal choices');
    if (a === 'gigOffer') await shoot(p, 'assist-3-vague-ask');
    await p.click(`#oot-assist .as-rcard[data-a="${a}"]`);
    await p.waitForSelector(opened, { timeout: 15000 });
    assert.equal(await p.evaluate(() => !!document.getElementById('oot-assist')), false, a + ': the Assistant handed over');
    await closeForm(p);
  }
  assert.equal(await bandData(B), data0, 'still nothing written');

  // ── SB3 nothing matches: one plain line, and the full list as the way on ──
  await openAssistant(p);
  await say(p, 'banana bread recipe');
  await p.waitForSelector('#oot-assist .as-lost');
  assert.match(await results(p), /^Which one\? I couldn’t tell which form that is, so your words weren’t sent to the AI\. Pick one and I’ll fill it in\. /i);
  assert.deepEqual((await cards(p)).map((c) => c.a), ['personal', 'busy', 'gig', 'gigOffer', 'rehearsal', 'customDate', 'announcement']);
  await shoot(p, 'assist-4-no-match');
  await p.click('#oot-assist .as-all');
  await p.waitForSelector('#oot-assist .as-step-pick:not([hidden]) .as-task');
  assert.equal(flat(await p.innerText('#oot-assist .as-title')), 'Everything I can do');
  assert.ok((await p.$$eval('#oot-assist .as-task', (x) => x.map((b) => b.textContent))).some((t) => /Book a gig/.test(t)), 'the full list');
  await p.locator('#oot-assist .as-task', { hasText: 'Make an announcement' }).click();
  await p.waitForSelector('#oot-assist .as-step-say:not([hidden]) .as-text');
  assert.equal(flat(await p.textContent('#oot-assist .as-go')), 'Prepare announcement');
  assert.deepEqual(pageErrors, []);
});

test('SB4 the mic never silently does nothing: with no speech API, and in an iPhone home-screen app, it puts the cursor in the bar and says to use the keyboard\'s mic', { timeout: 200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const cases = [
    ['no speech API', STAGING + ' delete window.SpeechRecognition; delete window.webkitSpeechRecognition;', PHONE],
    ['iPhone home-screen app', STAGING + ' Object.defineProperty(navigator, "standalone", { get: () => true });',
      { viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' }],
    // RIFFLEY-MIC-IPAD: an iPad says it's a Mac. Shortcut: a stand-in speech API that starts and never hears a word.
    ['iPad home-screen app', STAGING + ' Object.defineProperty(navigator, "standalone", { get: () => true }); Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 }); window.SpeechRecognition = window.webkitSpeechRecognition = function () { this.start = this.stop = this.abort = function () {}; };',
      { viewport: { width: 834, height: 1194 }, hasTouch: true, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)' }]
  ];
  let n = 0;
  for (const [what, init, opts] of cases) {
    n++;
    const ph = await J.phone('SB4-' + n, [], init, opts);
    await J.startBand(ph, 'Mo Mic', `mo${n}@searchbar.example.test`, 'Mic Test Band ' + n);
    const p = ph.page;
    await openAssistant(p);
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    await p.click('#oot-assist .as-mic');
    await p.waitForFunction(() => /Tap the mic on your keyboard/.test((document.querySelector('#oot-assist .as-mic-hint') || {}).textContent || ''), null, { timeout: 5000 });
    assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('as-find')), true, what + ': the cursor is in the bar');
    // Words typed with the keyboard's mic work as typed ones.
    await p.keyboard.type('I can\'t make the 22nd');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#oot-assist .as-best[data-a="busy"]');
    assert.equal(flat(await p.textContent('#oot-assist .as-open')), 'Open Blackout days', what);
  }
  assert.deepEqual(pageErrors, []);
});

// RIFFLEY (request 545, Dec 30): the assistant has a name and the bandleader's logo.
test('RIF1 Home ⋮ has Riffley’s logo; its screen shows the logo that fits the theme, says hello the first two times only, and fits a small phone; nothing still says Assistant on its own', { timeout: 200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const ph = await J.phone('RIF-rich', [], STAGING, { ...PHONE, ...DPR });
  await J.startBand(ph, 'Rich Rivers', 'rich@riffley.example.test', 'Harbor Riff Band');
  const p = ph.page, HELLO = 'Hi, I’m Riffley, your GigLine AI Assistant. Tell me what you need, and I’ll fill in the form.';
  await p.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 });
  await J.closeOverlays(p); await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn');
  const row = await homeMenuItem(p, 'Ask Riffley');
  // HOME-MENU-TOP (Jan 2): the whole logo on its blend, the same in dark and light; its name for a screen reader.
  assert.equal(await row.getAttribute('aria-label'), 'Riffley, AI assistant');
  assert.deepEqual(await row.locator('img').evaluateAll((is) => is.map((i) => [i.getAttribute('src'), i.naturalWidth > 0])), [['brand/Riffley.svg', true]], 'one logo, loaded');
  assert.equal(await row.locator('svg').count(), 0, 'the old small mark is gone');
  if (SHOTS) { await row.scrollIntoViewIfNeeded(); await shoot(p, 'riffley-0-menu'); }
  await p.keyboard.press('Escape'); await p.evaluate(() => { const m = document.getElementById('home-menu-popup'); if (m) m.remove(); });
  for (const [n, size] of [[1, PHONE.viewport], [2, { width: 360, height: 640 }], [3, PHONE.viewport]]) {
    await p.setViewportSize(size);
    await openAssistant(p);
    assert.equal(await p.locator('#oot-assist .as-hello').count(), n < 3 ? 1 : 0, 'hello on opening ' + n);
    if (n < 3) assert.equal(flat(await p.innerText('#oot-assist .as-hello')), HELLO);
    for (const light of [false, true]) {
      await p.evaluate((l) => document.body.classList.toggle('light', l), light);
      const vis = await p.$$eval('#oot-assist .as-logo img', (is) => is.filter((i) => i.offsetWidth).map((i) => [i.getAttribute('src').split('?')[0], i.naturalWidth > 0]));
      assert.deepEqual(vis, [['brand/Riffley.svg', true]], 'one logo, loaded, in dark and light');
    }
    await p.evaluate(() => document.body.classList.remove('light'));
    const m = await p.evaluate(() => { const r = (q) => document.querySelector('#oot-assist ' + q).getBoundingClientRect(); return { bar: r('.as-bar').bottom, x: r('.as-close').width, xr: r('.as-close').right, w: innerWidth, h: innerHeight }; });
    assert.ok(m.bar < m.h && m.x >= 40 && m.xr <= m.w, 'the bar and the X are on the screen: ' + JSON.stringify(m));
    const fit = await p.evaluate(() => { const G = [...document.querySelectorAll('#oot-assist .as-logo img')].find((e) => e.offsetWidth).getBoundingClientRect(), x = document.querySelector('#oot-assist .as-close').getBoundingClientRect(); return { shape: G.width / G.height, gap: x.left - G.right }; });
    assert.ok(Math.abs(fit.shape - 950 / 384) < 0.02 && fit.gap > 40, 'the locked logo keeps its shape and is clear of the X: ' + JSON.stringify(fit));
    const g = await p.evaluate(() => { const r = (q) => { const x = [...document.querySelectorAll('#oot-assist ' + q)].find((e) => e.offsetWidth).getBoundingClientRect(); return { l: x.left, h: x.height, m: x.top + x.height / 2 }; }; return { logo: r('.as-logo'), x: r('.as-close'), bar: r('.as-bar') }; });
    assert.ok(g.logo.h <= 48 && g.logo.h >= 36, 'smaller than the 56 px app logo, still easy to read: ' + g.logo.h);
    assert.ok(Math.abs(g.logo.m - g.x.m) <= 1.5 && Math.abs(g.logo.l - g.bar.l) <= 1, 'the X centres on the logo, and the logo lines up with the box under it: ' + JSON.stringify(g));
    assert.equal(await p.evaluate((b) => document.querySelector('#oot-assist .as-card').innerText.includes(b), await p.evaluate(() => _ootBandName())), false, 'no "For <band>" line: people know which band they are in (the bandleader, Jan 2)');
    if (SHOTS) await shoot(p, 'riffley-' + n + '-opened');
    await p.click('#oot-assist .as-close');
  }
  await openAssistant(p);
  assert.doesNotMatch(flat(await p.innerText('#oot-assist')).replace('AI Assistant', ''), /\b[Aa]ssistant\b/, 'only the logo and the hello say AI Assistant');
  assert.deepEqual(pageErrors, []);
});
