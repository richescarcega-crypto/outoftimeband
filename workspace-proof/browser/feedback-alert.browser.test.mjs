// Browser story FBA1 (requests 325 and 326): a musician taps the GigLine logo at the top of Home ⋮, which opens Send
// feedback, and sends an idea. The GigLine team's phone gets an alert with the musician's words (the musician's own
// phone gets nothing), and tapping it opens that report in the Beta dashboard's Feedback inbox, even though the team
// member isn't in the musician's band.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; two phones emulated with Playwright;
//   - the beta administrator document is created directly in the emulator, standing in for the team creating
//     betaAdmins/{uid} in the Firebase console (no app account can);
//   - the team's account uid is handed to the alert sender's settings by the test, standing in for the
//     STAGING_FEEDBACK_ALERT_UIDS GitHub variable the staging deploy passes to the worker;
//   - the phone-alert sender is the real staging/push-worker code on localhost (push-sender.mjs) reading the local
//     emulator as the sender; OneSignal is stood in (the test reads the alerts it would send), and the app is pointed at
//     it by an injected window.OOT_BAND_PUSH; "tapping the alert" is opening the exact link the alert carries.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { startPushSender } from './push-sender.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const WORDS = 'Could the Calendar color-code rehearsals and gigs?';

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

async function uidOf(email) {
  const r = await fetch(`http://${AUTH.host}:${AUTH.port}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true }) });
  return (await r.json()).localId;
}

test('FBA1 the GigLine logo in Home ⋮ opens Send feedback; a sent report alerts the team\'s phone (not the sender\'s) and the alert opens it in the Feedback inbox', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const sender = await startPushSender({ origin: server.origin });
  try {
    // The team: an ordinary account in its own band, made beta administrator in the console (shortcut).
    const team = await J.phone('FBA-team', [], null, CTX);
    const pat = await J.phone('FBA-pat', [], null, CTX);
    for (const p of [team, pat]) await p.ctx.addInitScript((url) => { window.OOT_BAND_PUSH = { url }; }, sender.url);
    await J.startBand(team, 'Taylor Team', 'taylor.team@example.test', 'GigLine Office Band');
    const teamUid = await uidOf('taylor.team@example.test');
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaAdmins/' + teamUid).set({ note: 'console' }); });
    sender.env.FEEDBACK_ALERT_UIDS = teamUid;   // SHORTCUT: the STAGING_FEEDBACK_ALERT_UIDS variable
    await J.startBand(pat, 'Pat Harbor', 'pat.harbor@example.test', 'Harbor Street Band');
    const pp = pat.page;

    // Pat: Home ⋮ → tap the GigLine logo → Send feedback.
    await J.openTab(pp, 'home', '#home-menu-btn');
    await pp.click('#home-menu-btn');
    await pp.click('#home-action-sheet .hm-glrow-btn');
    await pp.waitForSelector('#oot-fb', { state: 'visible' });
    assert.equal(await pp.locator('#home-menu-popup').count(), 0, 'the menu closed');
    await pp.click('#oot-fb .fb-cat[data-cat="idea"]');
    await pp.fill('#oot-fb .fb-text', WORDS);
    await pp.click('#oot-fb .fb-send');
    await pp.waitForSelector('#oot-fb .fb-done', { timeout: 20000 });
    await pp.click('#oot-fb .fb-ok');

    // One alert, to the team's account only, with Pat's words.
    const t0 = Date.now();
    while (!sender.alerts.length && Date.now() - t0 < 15000) await new Promise((r) => setTimeout(r, 200));
    assert.equal(sender.alerts.length, 1, 'one alert: ' + JSON.stringify(sender.got.map((g) => [g.body.kind, g.reply])));
    const a = sender.alerts[0];
    assert.deepEqual(a.to, [teamUid]);
    assert.equal(a.title, 'GigLine feedback · An idea');
    assert.equal(a.message, 'Pat (Harbor Street Band): ' + WORDS);
    assert.match(a.url, /\?open=feedback&fb=fb[a-z0-9]+$/);
    const id = new URL(a.url).searchParams.get('fb');

    // The team taps it: the Beta dashboard opens on the Feedback inbox at Pat's report.
    const link = new URL(a.url), u = new URL(J.appUrl());
    for (const [k, v] of link.searchParams) u.searchParams.set(k, v);
    await team.page.goto(u.href);
    await team.page.waitForSelector('#oot-beta-dash .bd-fb.bd-fb-focus', { timeout: 30000 }).catch(async (e) => {
      throw new Error('the alert did not open the report: ' + u.href + ' ' + JSON.stringify(await team.page.evaluate(() => ({ url: location.href, admin: window._ootBetaRun && window._ootBetaRun.admin, checked: window._ootBetaRun && window._ootBetaRun.adminChecked, dash: !!document.getElementById('oot-beta-dash'), dashText: (document.getElementById('oot-beta-dash') || {}).innerText, launch: window.__ootLaunchSearch }))) + ' ' + e.message);
    });
    const focus = team.page.locator('#oot-beta-dash .bd-fb.bd-fb-focus');
    assert.equal(await focus.getAttribute('data-id'), id);
    assert.ok((await focus.innerText()).includes(WORDS), 'the focused report is Pat\'s');
    assert.ok(!/no longer in that band/i.test(await team.page.innerText('body')), 'no "not in that band" message');
    assert.ok(!/open=feedback/.test(team.page.url()), 'the link is cleared, so a reload doesn\'t repeat it');
  } finally { await sender.close(); }
});
