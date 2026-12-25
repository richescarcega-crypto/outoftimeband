// Browser story BD1: the private Beta dashboard, with two fictional bands.
// Rich (the beta administrator) adds Harbor Street Band and Velvet Static Trio with the band codes their leaders
// send; each musician is asked on their own phone and decides; Rich then opens a band, finds a musician who tried
// the app, sees where they stopped, and whether they came back.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the beta administrator document is created directly in the emulator, standing in for Rich creating
//     betaAdmins/{his uid} in the Firebase console (no app account can create one — rules test R21.5);
//   - time passing: Sam's and Quinn's phones run with their clock set back (Playwright clock) so their first
//     sessions are 20 and 9 days old; nothing in the app or the data is changed to fake it;
//   - the band code is copied from the leader's phone by the test (a leader would text it to Rich);
//   - `?accounts=1` and the emulator test build stand in for the staging build; phones are emulated;
//   - a phone sending the app to the background is simulated with page.evaluate: it sets document.visibilityState
//     to 'hidden' and fires the browser's own visibilitychange event (headless Chromium never backgrounds a page);
//   - the privacy check reads the stored activity with rules disabled (an auditor's read, not an app path);
//   - Quinn's lesson is muted and skipped to its last moment through page.evaluate, on a seekable copy of the same
//     clip (the test server does not answer byte ranges); a person watches it to the end (TUTORIAL-TRACK).
// OOT_WRITE_BETA_DASH_SAMPLES=1 writes the screenshots to docs/audit/2026-11-29-app-audit/samples/beta-dashboard/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { homeMenuItem, journeys, openInvite, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const DAY = 24 * 3600 * 1000;
const WRITE = process.env.OOT_WRITE_BETA_DASH_SAMPLES === '1';
const OUT = WRITE ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'beta-dashboard') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-betadash-'));
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });
const TYPED = ['Running ten minutes late', 'The Copper Kettle', '12 Dock St', 'Harbor Street Opener'];

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  await testEnv.clearFirestore(); await clearAuthUsers();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

async function homeMenu(page, label) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  const item = await homeMenuItem(page, label);
  return item;
}
async function bandCode(page) {
  const item = await homeMenu(page, 'About the beta');
  await item.click();
  await page.waitForSelector('#oot-beta-notice .bn-code');
  const code = await page.innerText('#oot-beta-notice .bn-code');
  // BETA-JOIN-ORDER: a band not yet in the beta is told to send the code before anyone is invited.
  const say = await page.innerText('#oot-beta-notice');
  if (/isn.t in the beta/.test(say)) assert.match(say, /before you invite anyone/);
  await page.click('#oot-beta-notice .bn-close, #oot-beta-notice .bn-keep');
  return code.trim();
}
async function uidOf(email) {
  const r = await fetch(`http://${AUTH.host}:${AUTH.port}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true }) });
  return (await r.json()).localId;
}
/** A phone whose clock runs `daysBehind` days behind (time passing; see header). */
async function phoneAt(label, daysBehind) {
  const s = await J.phone(label);
  if (daysBehind) await s.ctx.clock.setSystemTime(new Date(Date.now() - daysBehind * DAY));
  return s;
}
/** The app goes to the background (another app opened, phone locked): page.evaluate, a named shortcut. */
async function background(page) {
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
}
const dash = (page) => page.locator('#oot-beta-dash');
async function dashCard(page, sel, hasText) { const c = dash(page).locator(sel, { hasText }); await c.first().waitFor(); return c.first(); }

test('BD1 Beta dashboard: two fictional bands, opt-in on each phone, a tester who stopped and one who came back', async () => {
  // ── Rich: an ordinary account (his own band), then made beta administrator in the console (shortcut). ──
  const rich = await J.phone('rich');
  await J.startBand(rich, 'Rich B', 'rich.beta@example.test', 'Beta Office Band');
  const richUid = await uidOf('rich.beta@example.test');
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaAdmins/' + richUid).set({ note: 'console' }); });

  // ── Harbor Street Band: Pat starts it, invites Sam and Lee with links, and Jo by name. ──
  const pat = await J.phone('pat');
  await J.startBand(pat, 'Pat Harbor', 'pat@harbor.test', 'Harbor Street Band');
  const samLink = await J.inviteLink(pat.page);
  const leeLink = await J.inviteLink(pat.page);
  await J.openTab(pat.page, 'band', '#band-roster-menu-btn');
  await openInvite(pat.page);
  await pat.page.fill('#oot-invite .inv-for', 'Jo Rivera');
  await pat.page.click('#oot-invite .inv-create');
  await pat.page.waitForSelector('#oot-invite .inv-link');
  await pat.page.click('#oot-invite .inv-close');
  // Pat's band isn't in the beta yet: About the beta shows the band code to send Rich; Pat isn't asked anything.
  const harborCode = await bandCode(pat.page);
  assert.match(harborCode, /^harbor-street-band/);
  assert.equal(await (await homeMenu(pat.page, 'Beta dashboard')).count(), 0, 'only the administrator account has the dashboard');
  await pat.page.keyboard.press('Escape').catch(() => {});

  // ── Velvet Static Trio: Morgan starts it and invites Quinn. ──
  const morgan = await J.phone('morgan');
  await J.startBand(morgan, 'Morgan Vale', 'morgan@velvet.test', 'Velvet Static Trio');
  const quinnLink = await J.inviteLink(morgan.page);
  const velvetCode = await bandCode(morgan.page);

  // ── Rich adds both bands from the dashboard with the codes the leaders sent. ──
  await rich.page.reload(); await J.homeShows(rich.page, 'Beta Office Band');
  await rich.page.waitForFunction(() => window._ootBetaRun && window._ootBetaRun.admin === true, null, { timeout: 15000 });
  await (await homeMenu(rich.page, 'Beta dashboard')).click();
  await dashCard(rich.page, '.bd-card', 'No bands in the beta yet');
  for (const [code, name] of [[harborCode, 'Harbor Street Band'], [velvetCode, 'Velvet Static Trio']]) {
    await rich.page.fill('#oot-beta-dash .bd-code', code);
    await rich.page.click('#oot-beta-dash .bd-add');
    await rich.page.waitForFunction((n) => (document.querySelector('#oot-beta-dash .bd-add-msg') || {}).textContent === n + ' is in the beta.', name, { timeout: 15000 })
      .catch(async (e) => { throw new Error('Add band: ' + await rich.page.evaluate(() => (document.querySelector('#oot-beta-dash .bd-add-msg') || {}).textContent) + ' / ' + e.message); });
  }
  await rich.page.click('#oot-beta-dash .bd-x');

  // ── Pat and Morgan already have their band open: it closes by itself and shows them the beta terms. ──
  await J.waitOnb(pat.page, 'beta-terms', 20000);
  await J.waitOnb(morgan.page, 'beta-terms', 20000);

  // ── Sam, 20 days ago: joins, reads the beta terms, Join beta, opens Songs → Song suggestions, leaves without suggesting. ──
  const sam = await phoneAt('sam', 20);
  await sam.page.goto(samLink);
  await J.waitOnb(sam.page, 'invite');
  await sam.page.click('#oot-onboard .onb-go-create'); await J.waitOnb(sam.page, 'create-account');
  await J.createAccount(sam.page, 'Sam Rivers', 'sam@harbor.test'); await J.waitOnb(sam.page, 'join');
  await sam.page.click('#oot-onboard .onb-join');
  await J.waitOnb(sam.page, 'beta-terms', 20000);
  await shot(sam.page, 'bd-0-beta-terms-on-sams-phone');
  await J.betaGate(sam.page, 'join', 'Harbor Street Band');
  await J.openTab(sam.page, 'songs', '#songs-menu-btn');
  await sam.page.waitForTimeout(1500);
  await sam.page.click('#songs-menu-btn');
  await sam.page.locator('.ss-sugg').click();
  await sam.page.waitForSelector('#oot-sugg .sg-card, #oot-sugg .sg-find, #oot-sugg', { state: 'visible' });
  await sam.page.waitForTimeout(4000); // reads the list for a few seconds
  // Sam switches to another app (the page goes to the background; simulated, see header), then the phone closes it.
  await background(sam.page);
  await sam.page.waitForTimeout(2500);
  await sam.ctx.close();

  // ── Lee joins the band today but declines the beta: back to the band list; the band doesn't open. ──
  const lee = await J.phone('lee');
  await J.join(lee, leeLink, 'Lee Park', 'lee@harbor.test', null, 'decline');
  await lee.page.locator('#oot-onboard .onb-band', { hasText: 'Harbor Street Band' }).click();
  await J.waitOnb(lee.page, 'beta-terms');   // asked again; still not in
  await lee.page.click('#oot-onboard .onb-beta-decline'); await J.waitOnb(lee.page, 'choose-band');

  // ── Pat today: Join beta, books a gig, makes the flyer, saves it and opens Share. ──
  await J.betaGate(pat.page, 'join', 'Harbor Street Band');
  await J.addGig(pat.page, { months: 1, day: 14, name: 'Harbor Street Opener', venue: 'The Copper Kettle', street: '12 Dock St', city: 'Bayview', settime: '8' });
  await J.openTab(pat.page, 'cal', '#sc-cal .dc');
  // Pat looks at the Calendar for a moment: the study counts a screen once it has seen it twice, half a second
  // apart, so on a slow machine a quick tap on to a day could leave Calendar out of the path. Wait until the study
  // has it (reads the app's own tracker: page.waitForFunction).
  await pat.page.waitForFunction(() => typeof _ootBetaRun !== 'undefined' && _ootBetaRun.tracker && _ootBetaRun.tracker.current() === 'calendar', null, { timeout: 15000 });
  await J.toMonth(pat.page, 1);
  await pat.page.locator('#sc-cal .dc', { has: pat.page.locator('.dn', { hasText: /^14$/ }) }).first().click();
  await pat.page.waitForFunction(() => /Make flyer/.test((document.querySelector('#cal-drawer .r633-flyer-pill') || {}).textContent || ''), null, { timeout: 15000 });
  await pat.page.waitForTimeout(1200);
  await pat.page.click('#cal-drawer .r633-flyer-pill');
  await pat.page.waitForSelector('#oot-flyer .fly-canvas[data-design]');
  await pat.page.waitForTimeout(1500);
  await pat.page.click('#oot-flyer .fly-save');
  await waitForToast(pat.page, (t) => t.text === 'Flyer saved');
  await pat.page.waitForTimeout(1200);
  await pat.page.click('#oot-flyer .fly-share');
  await pat.page.waitForSelector('#oot-flyer-share .fsh-chat');
  await pat.page.waitForTimeout(1500);
  await pat.page.click('#oot-flyer-share .fsh-close').catch(() => {});
  await pat.page.waitForTimeout(1200);

  // ── Velvet: Morgan says yes; Quinn tried it 9 days ago (Setlists), and came back today to send a chat. ──
  await J.betaGate(morgan.page, 'join', 'Velvet Static Trio');
  const quinn = await phoneAt('quinn', 9);
  await J.join(quinn, quinnLink, 'Quinn Ash', 'quinn@velvet.test', 'Velvet Static Trio', 'join');
  await J.openTab(quinn.page, 'sets', '#sll');
  await quinn.page.waitForTimeout(3000);
  await J.openTab(quinn.page, 'home', '#home-menu-btn');
  await quinn.page.waitForTimeout(1200);
  await quinn.ctx.clock.setSystemTime(new Date());   // nine days later
  await quinn.page.reload(); await J.homeShows(quinn.page, 'Velvet Static Trio');
  await quinn.page.waitForTimeout(1200);
  await J.openBandChat(quinn.page);
  await quinn.page.fill('#cin', 'Running ten minutes late');
  await quinn.page.click('#send-btn');
  await quinn.page.waitForTimeout(2500);
  // TUTORIAL-TRACK: Quinn watches "Find everything for tonight's gig" to the end, then starts the overview and closes it part-way.
  await J.openTab(quinn.page, 'home', '#home-menu-btn');
  await (await homeMenu(quinn.page, 'Help & tutorials')).click();
  await quinn.page.click('#hlp-t-night');
  await quinn.page.click('#hlp-p-night [data-l="gig-day"]');
  await quinn.page.waitForFunction(() => { const v = document.querySelector('#oot-help video'); return v && v.readyState >= 1 && v.duration > 20; }, null, { timeout: 15000 });
  await quinn.page.evaluate(async () => {   // SHORTCUT: to the last moment of the clip
    const v = document.querySelector('#oot-help video');
    const clip = URL.createObjectURL(await (await fetch(v.currentSrc)).blob());
    await new Promise((ok, no) => { v.addEventListener('loadedmetadata', ok, { once: true }); v.addEventListener('error', () => no(v.error), { once: true }); v.src = clip; });
    v.muted = true; v.currentTime = v.duration - 0.35; await v.play();
  });
  await quinn.page.waitForSelector('#oot-help .hlp-end:not([hidden])', { timeout: 15000 });
  await quinn.page.click('#oot-help .hlp-end-list');
  await quinn.page.click('#oot-help .hlp-overview');
  await quinn.page.waitForTimeout(2500);
  await quinn.page.click('#oot-help .hlp-close'); await quinn.page.click('#oot-help .hlp-close');
  await quinn.page.waitForTimeout(2500);
  await J.openTab(quinn.page, 'home', '#home-menu-btn');
  await quinn.page.waitForTimeout(1500);

  // ── Rich's dashboard: Bands → Harbor Street Band → Sam. ──
  await rich.page.reload(); await J.homeShows(rich.page, 'Beta Office Band');
  await rich.page.waitForFunction(() => window._ootBetaRun && window._ootBetaRun.admin === true, null, { timeout: 15000 });
  await (await homeMenu(rich.page, 'Beta dashboard')).click();
  const harbor = await dashCard(rich.page, '.bd-band', 'Harbor Street Band');
  await dashCard(rich.page, '.bd-band', 'Velvet Static Trio');
  const harborText = await harbor.innerText();
  assert.match(harborText, /3 with accounts · 2 in the beta · 1 not in the beta/);
  assert.match(harborText, /Invited by name, never joined 1/);
  await shot(rich.page, 'bd-1-bands');
  await harbor.click();
  const samRow = await dashCard(rich.page, '.bd-person', 'Sam Rivers');
  const samText = await samRow.innerText();
  assert.match(samText, /Quiet 14\+ days/);
  assert.match(samText, /Last: Opened song suggestions · \w+ \d+ \(20 days ago\)/);
  assert.match(await (await dashCard(rich.page, '.bd-person', 'Lee Park')).innerText(), /Declined the beta/);
  assert.match(await (await dashCard(rich.page, '.bd-card', 'Jo Rivera')).innerText(), /Invited, never joined/);
  assert.match(await (await dashCard(rich.page, '.bd-person', 'Pat Harbor')).innerText(), /Active this week[^]*Last: Opened Share · \w+ \d+ \(today\)/);
  await shot(rich.page, 'bd-2-harbor-people');
  await samRow.click();
  const samSession = await dashCard(rich.page, '.bd-session', 'Song suggestions');
  const samText2 = await samSession.innerText();
  // OFFLINE-SHOW (Dec 25): Home now draws from the phone's copy while the band finishes opening, so it can be on screen for
  // a second or more before Sam taps Songs, and the trail then says so. His first tap still works at once (measured: the
  // tab opened 72 ms after the tap). What's checked is where he stopped.
  assert.match(samText2, /Opened the app → (Home → )?Songs → Song suggestions$/, 'where Sam stopped: the suggestions list, nothing suggested');
  const samOn = Number(/on screen (\d+) s/.exec(samText2)[1]);
  assert.ok(samOn >= 4 && samOn < 15, 'the 4 s reading the list counted; the time in the other app did not (' + samOn + ' s)');
  assert.match(await dash(rich.page).locator('.bd-cameback').innerText(), /Came back after first try\s*No/);
  await shot(rich.page, 'bd-3-sam');

  // Pat's path reads as a sentence, with time on screen apart from active time.
  await rich.page.click('#oot-beta-dash .bd-back');
  await (await dashCard(rich.page, '.bd-person', 'Pat Harbor')).click();
  const patSession = await dashCard(rich.page, '.bd-session', 'Make flyer');
  assert.match(await patSession.innerText(), /Calendar → [^]*Make flyer → Saw the poster preview → Saved a flyer → View flyer → Share flyer/);
  assert.match(await patSession.innerText(), /on screen \d+ (s|min) · active \d+ (s|min)/);

  // Quinn (the other band) came back.
  await rich.page.click('#oot-beta-dash .bd-back'); await rich.page.click('#oot-beta-dash .bd-back');
  await (await dashCard(rich.page, '.bd-band', 'Velvet Static Trio')).click();
  await (await dashCard(rich.page, '.bd-person', 'Quinn Ash')).click();
  assert.match(await dash(rich.page).locator('.bd-cameback').innerText(), /Came back after first try\s*Yes/);
  assert.match(await (await dashCard(rich.page, '.bd-session', 'Chat')).innerText(), /Sent a chat message/);
  // TUTORIAL-TRACK: which lessons Quinn started and watched to the end.
  const tut = await dash(rich.page).locator('.bd-tutorials').innerText();
  assert.match(tut, /Find everything for tonight.s gig\s+1\s+\w+ \d+\s+✓ \w+ \d+/, 'the gig-day lesson: played once, watched to the end: ' + tut);
  assert.match(tut, /Watch the overview\s+1\s+\w+ \d+\s+Not yet/, 'the overview: started, not finished');
  assert.match(await (await dashCard(rich.page, '.bd-session', 'Chat')).innerText(), /Started lesson: Find everything for tonight.s gig[^]*Watched to the end: Find everything for tonight.s gig/);
  await shot(rich.page, 'bd-4-quinn');

  // People: filters across both bands.
  await rich.page.click('#oot-beta-dash .bd-back'); await rich.page.click('#oot-beta-dash .bd-back');
  await rich.page.click('#oot-beta-dash [data-view="people"]');
  await rich.page.click('#oot-beta-dash [data-range="all"]');
  const names = async (f) => { await rich.page.click(`#oot-beta-dash [data-filter="${f}"]`); return (await dash(rich.page).locator('.bd-person, .bd-person-static').allInnerTexts()).map((t) => t.split('\n')[0].replace(/(Active|Quiet|Invited|Declined|Left|Access|Hasn|Joined|No account|Band removed).*$/, '').trim()).sort(); };
  assert.deepEqual(await names('invited'), ['Jo Rivera']);
  assert.deepEqual(await names('quiet7'), ['Sam Rivers']);
  assert.deepEqual(await names('outside'), ['Lee Park']);
  assert.deepEqual(await names('active'), ['Pat Harbor', 'Quinn Ash']);
  assert.deepEqual(await names('no-feature'), ['Morgan Vale'], 'Morgan said yes but has only been on Home');
  await shot(rich.page, 'bd-5-people-filter');

  // Features: people and tries; where they left; ranges.
  await rich.page.click('#oot-beta-dash [data-view="features"]');
  const flyer = await dashCard(rich.page, '.bd-funnel[data-wf="flyer"]', 'Make a flyer');
  assert.match(await flyer.innerText(), /Started 1 · finished 1 · left part-way 0/);
  const sug = await dashCard(rich.page, '.bd-funnel[data-wf="suggest"]', 'Suggest a song');
  assert.match(await sug.innerText(), /Started 1 · finished 0 · left part-way 1/);
  // TUTORIAL-TRACK: per lesson, who started it and who watched it to the end.
  const tutAll = await dash(rich.page).locator('.bd-tutorials').innerText();
  assert.match(tutAll, /Find everything for tonight.s gig\s+Started: Quinn Ash\s+To the end: Quinn Ash\s+1\s+1/, tutAll);
  assert.match(tutAll, /Watch the overview\s+Started: Quinn Ash\s+1\s+0/, tutAll);
  await shot(rich.page, 'bd-6-features');
  await rich.page.click('#oot-beta-dash [data-range="7d"]');
  assert.match(await (await dashCard(rich.page, '.bd-funnel[data-wf="suggest"]', 'Suggest a song')).innerText(), /Started 0/, 'Sam’s try was 20 days ago');

  // Privacy: what was stored is names and times only — nothing anyone typed (auditor's read; see header).
  const stored = [];
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const qs = await ctx.firestore().collectionGroup('log').get();
    qs.forEach((d) => stored.push(d.data()));
  });
  assert.ok(stored.length > 20, 'activity was recorded');
  for (const d of stored) {
    assert.ok(Object.keys(d).every((k) => ['k', 'n', 'sc', 'b', 'sid', 'ct', 'at', 'v', 'a'].includes(k)), JSON.stringify(d));
    const flat = JSON.stringify(d);
    for (const t of TYPED) assert.ok(!flat.includes(t), 'typed text stored: ' + t);
    if (d.k === 't') assert.ok(d.a <= d.v);
  }
  assert.ok(!stored.some((d) => d.b === 'beta-office-band' || /^beta-office/.test(d.b)), 'Rich’s own band isn’t in the beta: nothing from it');
  assert.equal(stored.filter((d) => d.n === 'chat.message_sent').length, 1, 'the message counted once, its words not at all');

  assert.deepEqual(pageErrors, [], 'uncaught page errors');
});

// BD2 (BETA-ADD-OWN, Rich Dec 12 on the live app: "once I paste and tap Add the screen resets and takes me to the
// homepage"): the beta administrator adds the band he has open. The add finishes inside the dashboard ("… is in the
// beta. Close the dashboard to join it yourself."); closing it brings his own beta screen; Join beta opens the band;
// the dashboard lists his band and him.
// Shortcuts (named): as BD1, the betaAdmins document is created in the emulator (his Firebase console step).
test('BD2 the administrator adds his own open band: the add completes, then his own Join beta', async () => {
  const lead = await J.phone('lead-admin');
  await J.startBand(lead, 'Robin Admin', 'robin.admin@example.test', 'Own Band Trio');
  const uid = await uidOf('robin.admin@example.test');
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaAdmins/' + uid).set({ note: 'console' }); });
  await lead.page.reload(); await J.homeShows(lead.page, 'Own Band Trio');
  await lead.page.waitForFunction(() => window._ootBetaRun && window._ootBetaRun.admin === true, null, { timeout: 15000 });
  const code = await bandCode(lead.page);
  await (await homeMenu(lead.page, 'Beta dashboard')).click();
  await lead.page.waitForSelector('#oot-beta-dash .bd-code');
  await lead.page.fill('#oot-beta-dash .bd-code', code);
  await lead.page.click('#oot-beta-dash .bd-add');
  await lead.page.waitForFunction(() => /^Own Band Trio is in the beta\. Close the dashboard to join it yourself\.$/.test((document.querySelector('#oot-beta-dash .bd-add-msg') || {}).textContent || ''), null, { timeout: 15000 })
    .catch(async (e) => { throw new Error('Add own band: ' + await lead.page.evaluate(() => (document.querySelector('#oot-beta-dash .bd-add-msg') || {}).textContent) + ' / ' + e.message); });
  await lead.page.waitForTimeout(2000);
  assert.equal(await lead.page.isVisible('#oot-beta-dash'), true, 'the dashboard stays open after the add (no page restart)');
  await dashCard(lead.page, '.bd-card', 'Own Band Trio');
  await shot(lead.page, 'bd-7-own-band-added');
  await lead.page.click('#oot-beta-dash .bd-x');
  await J.waitOnb(lead.page, 'beta-terms', 40000);   // CI-FLAKES: closing the dashboard restarts the page; CI runners are slower
  await J.betaGate(lead.page, 'join', 'Own Band Trio');
  await J.homeShows(lead.page, 'Own Band Trio');
  await lead.page.waitForFunction(() => window._ootBetaRun && window._ootBetaRun.admin === true, null, { timeout: 15000 });   // the page restarted: the admin check loads again
  await (await homeMenu(lead.page, 'Beta dashboard')).click();
  await dashCard(lead.page, '.bd-card', 'Own Band Trio');
  await lead.ctx.close();
});

test('BD3 the dashboard follows what happens while it stays open: a musician joins and the leader sends feedback, with no reopening (DASH-NO-LIVE-REFRESH)', async () => {
  // Morgan is the administrator here (betaAdmins written directly, the console step); Kit leads Copper Lane and invites Ash.
  const admin = await J.phone('bd3-admin');
  await J.startBand(admin, 'Morgan Desk', 'morgan.bd3@example.test', 'Desk Band');
  const auid = await uidOf('morgan.bd3@example.test');
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaAdmins/' + auid).set({ note: 'console' }); });
  const kit = await J.phone('bd3-kit');
  await J.startBand(kit, 'Kit Lane', 'kit.bd3@example.test', 'Copper Lane');
  const code = await bandCode(kit.page);
  await admin.page.reload(); await J.homeShows(admin.page, 'Desk Band');
  await admin.page.waitForFunction(() => window._ootBetaRun && window._ootBetaRun.admin === true, null, { timeout: 15000 });
  await (await homeMenu(admin.page, 'Beta dashboard')).click();
  await admin.page.waitForSelector('#oot-beta-dash .bd-code');
  await admin.page.fill('#oot-beta-dash .bd-code', code);
  await admin.page.click('#oot-beta-dash .bd-add');
  await admin.page.locator('#oot-beta-dash .bd-add-msg', { hasText: 'Copper Lane is in the beta.' }).waitFor({ timeout: 15000 });
  const card = () => dash(admin.page).locator('.bd-card', { hasText: 'Copper Lane' }).first();
  await card().waitFor();
  assert.match(await card().innerText(), /1 with accounts/);
  assert.match(await dash(admin.page).locator('.bd-fresh').innerText(), /Updated just now · Refresh/);
  // Kit joins the beta and invites Ash; Ash joins. The dashboard stays open the whole time.
  await J.betaGate(kit.page, 'join', 'Copper Lane');
  const link = await J.inviteLink(kit.page);
  const ash = await J.phone('bd3-ash');
  await J.join(ash, link, 'Ash Rowe', 'ash.bd3@example.test', 'Copper Lane', 'join');
  await admin.page.waitForFunction(() => /2 with accounts/.test(([...document.querySelectorAll('#oot-beta-dash .bd-card')].find((c) => /Copper Lane/.test(c.innerText)) || {}).innerText || ''), null, { timeout: 20000 });
  // Kit sends feedback: the Feedback tab's count appears without reopening.
  await (await homeMenu(kit.page, 'Send feedback')).click();
  await kit.page.waitForSelector('#oot-fb #oot-fb-text');
  await kit.page.fill('#oot-fb #oot-fb-text', 'Could the setlist show who sings each song?');
  await kit.page.click('#oot-fb .fb-send');
  await dash(admin.page).locator('button', { hasText: /Feedback \(1 new\)/ }).waitFor({ timeout: 20000 });
  assert.equal(await admin.page.isVisible('#oot-beta-dash'), true, 'never closed');
  // Refresh by hand works too, and closing stops the listeners (no errors after).
  await dash(admin.page).locator('.bd-refresh').click();
  await dash(admin.page).locator('.bd-fresh', { hasText: 'Updated just now' }).waitFor({ timeout: 15000 });
  await admin.page.click('#oot-beta-dash .bd-x');
  await admin.page.waitForTimeout(1500);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await admin.ctx.close(); await kit.ctx.close(); await ash.ctx.close();
});
