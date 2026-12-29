// Browser story GD-FB ("Show me": Send feedback). Send feedback is in the menus of bands in the beta, so: Pat Rivera
// starts Harbor Street Band and sends its band code to Rich (Home ⋮ → About the beta); Rich adds it on his Beta dashboard;
// Pat reads the beta terms on their phone and joins. Then Pat opens Home ⋮ → Help & tutorials → Your first steps → "Send
// feedback" and follows it: Home ⋮ → Send feedback → I have an idea → their words → Send → My feedback. It ends on their
// report in My feedback.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - SEEDING: the beta administrator document is created directly in the emulator, standing in for Rich creating
//     betaAdmins/{his uid} in the Firebase console (no app account can);
//   - local emulators; every account is made through the app's own sign-up screens (no injected sign-in or config);
//     the band code is copied from Pat's phone by the test (Pat would text it to Rich); Rich's uid is read from the Auth
//     emulator's sign-in endpoint;
//   - read-only page.evaluate probes in guide-lessons-kit.mjs (card and ring positions, the ringed control's colours);
//   - the voice clips are counted from the browser's requests.
// OOT_GD_SHOTS=<dir> saves every step at 390×844.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys, homeMenuItem, PW } from './journeys.mjs';
import { guideSteps, PHONE, SHOTS, openFromHelp, onStep, listenForVoice, assertVoice, finish, bothShots, guideEnded } from './guide-lessons-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);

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
const ID = 'feedback';
const WORDS = 'A setlist countdown on Home on gig day would help us start on time.';

async function tapHomeItem(page, label) {
  for (let i = 0; i < 30; i++) {
    await J.openTab(page, 'home', '#home-menu-btn');
    await page.click('#home-menu-btn');
    const item = await homeMenuItem(page, label);
    if (await item.count()) { await item.first().click(); return; }
    await J.closeSheet(page); await page.waitForTimeout(500);
  }
  throw new Error('Home ⋮ never showed ' + label);
}
async function uidOf(email) {
  const r = await fetch(`http://${AUTH.host}:${AUTH.port}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true }) });
  return (await r.json()).localId;
}

test('GD-FB Show me: Send feedback, from Help to the report in My feedback', { timeout: 360000 }, async () => {
  await testEnv.clearFirestore(); await clearAuthUsers();
  const S = guideSteps(ID).steps.map((x) => x.text);
  assert.ok(S.length >= 4 && S.length <= 9);
  const rich = await J.phone('GD-FB-rich', [], null, PHONE);
  await J.startBand(rich, 'Rich B', 'rich.gdfb@example.test', 'Beta Office Band');
  const richUid = await uidOf('rich.gdfb@example.test');
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaAdmins/' + richUid).set({ note: 'console' }); });   // SEEDING (named above)

  const pat = await J.phone('GD-FB-pat', [], null, PHONE);
  const p = pat.page;
  const voice = listenForVoice(p);
  await J.startBand(pat, 'Pat Rivera', 'pat.gdfb@example.test', 'Harbor Street Band');
  await tapHomeItem(p, 'About the beta');
  await p.waitForSelector('#oot-beta-notice .bn-code');
  const code = (await p.innerText('#oot-beta-notice .bn-code')).trim();
  await p.click('#oot-beta-notice .bn-close, #oot-beta-notice .bn-keep');

  await rich.page.reload(); await J.homeShows(rich.page, 'Beta Office Band');
  await tapHomeItem(rich.page, 'Beta dashboard');
  await rich.page.waitForSelector('#oot-beta-dash .bd-code');
  await rich.page.fill('#oot-beta-dash .bd-code', code);
  await rich.page.click('#oot-beta-dash .bd-add');
  await rich.page.locator('#oot-beta-dash .bd-add-msg', { hasText: 'Harbor Street Band is in the beta.' }).waitFor({ timeout: 15000 });
  await J.betaGate(p, 'join', 'Harbor Street Band');   // Pat's band closes itself when it joins the beta; Pat reads the terms

  await openFromHelp(J, p, 'account', ID);
  await onStep(p, ID, 1, S[0]);
  // Send feedback shows once the beta status has loaded (a person who doesn't see it closes and reopens the menu).
  for (let i = 0; i < 20; i++) {
    await p.click('#home-menu-btn');
    if (await p.locator('#home-menu-popup .oot-fb-entry').count()) break;
    await J.closeSheet(p); await p.waitForTimeout(500);
  }
  await onStep(p, ID, 2, S[1]);
  await p.click('#home-menu-popup .oot-fb-entry');
  await onStep(p, ID, 3, S[2]);
  await p.click('#oot-fb .fb-cat[data-cat="idea"]');
  // Card 4 types an example into the box (a demonstration), then clears it and moves on by itself.
  await onStep(p, ID, 4, S[3]);
  assert.match(await p.innerText('#oot-guide .gd-turn'), /Watch the example/);
  await p.waitForFunction(() => /^The calendar didn’t show Saturday’s rehearsal after I voted for it\.$/.test(document.querySelector('#oot-fb .fb-text').value), null, { timeout: 15000 });
  await onStep(p, ID, 5, S[4]);
  assert.equal(await p.inputValue('#oot-fb .fb-text'), '', 'the example is cleared before the member types: it can never be sent');
  assert.match(await p.innerText('#oot-guide .gd-turn'), /Your turn/);
  await p.click('#oot-guide .gd-go');   // Next step, with nothing typed
  await onStep(p, ID, 6, S[5]);
  // Send with an empty box says why, and offers both ways on (the bandleader, Dec 14).
  await p.click('#oot-fb .fb-send');
  const ask = p.locator('#oot-fb .fb-ask');
  await ask.waitFor();
  assert.match((await ask.innerText()).replace(/\s+/g, ' '), /There’s nothing to send yet\. Tell us in a few words what happened or what you’d like, then tap Send\./);
  assert.deepEqual((await ask.locator('button').allInnerTexts()).map((t) => t.trim()), ['Write my feedback', 'Cancel feedback']);
  // The walkthrough answers too: the message is ringed (so the card can't cover it) and the card says what to do.
  await p.waitForFunction(() => /^The box is empty, so nothing was sent\. Tap Write my feedback and add a few words, or Cancel feedback to stop\.$/.test(document.querySelector('#oot-guide .gd-text').textContent), null, { timeout: 5000 });
  await p.waitForTimeout(400);   // the ring slides to it (0.18 s)
  const geo = await p.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.top, b.bottom]; }; return { ask: r('#oot-fb .fb-ask'), card: r('#oot-guide .gd-card'), ring: r('#oot-guide .gd-ring'), vh: innerHeight }; });
  assert.ok(geo.ask[0] >= 0 && geo.ask[1] <= geo.vh, 'the message is on screen: ' + JSON.stringify(geo));
  assert.ok(geo.card[1] <= geo.ask[0] + 1 || geo.card[0] >= geo.ask[1] - 1, 'the card does not cover the message: ' + JSON.stringify(geo));
  assert.ok(Math.abs(geo.ring[0] - (geo.ask[0] - 6)) <= 2, 'the message is ringed: ' + JSON.stringify(geo));
  if (SHOTS) await bothShots(p, ID + '-empty');
  // Write my feedback: back to the typing step, where the box can be tapped and typed in like a person would.
  await ask.locator('.fb-write').click();
  await ask.waitFor({ state: 'detached' });
  await onStep(p, ID, 5, S[4]);
  await p.click('#oot-fb .fb-text');
  await p.keyboard.type(WORDS);
  await p.click('#oot-guide .gd-go');   // Next step
  await onStep(p, ID, 6, S[5]);
  await p.click('#oot-fb .fb-send');
  await onStep(p, ID, 7, S[6]);
  await p.click('#oot-fb .fb-tab-mine');
  await onStep(p, ID, 8, S[7]);
  assert.match(await p.innerText('#oot-fb .fb-item'), new RegExp(WORDS.slice(0, 30)), 'it ends on the report they sent');
  await finish(p);
  assertVoice(voice, ID, S.length);
  // Cancel feedback after an empty Send closes the form, and the walkthrough ends with it instead of waiting.
  await p.click('#oot-fb .fb-x');
  await p.waitForSelector('#oot-fb', { state: 'hidden' });
  await openFromHelp(J, p, 'account', ID);
  await onStep(p, ID, 1, S[0]);
  await p.click('#home-menu-btn');
  await onStep(p, ID, 2, S[1]);
  await p.click('#home-menu-popup .oot-fb-entry');
  await onStep(p, ID, 3, S[2]);
  await p.click('#oot-fb .fb-cat[data-cat="other"]');
  await onStep(p, ID, 5, S[4]);
  await p.click('#oot-guide .gd-go');
  await onStep(p, ID, 6, S[5]);
  await p.click('#oot-fb .fb-send');
  await p.locator('#oot-fb .fb-ask .fb-discard').click();
  await guideEnded(p);
  assert.equal(await p.locator('#oot-fb .fb-text').count(), 0, 'the form is closed');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await rich.ctx.close(); await pat.ctx.close();
});
