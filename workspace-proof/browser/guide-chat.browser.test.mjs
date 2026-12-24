// Browser story GD-CHAT ("Show me" Band chat and direct messages): Pat starts Harbor Street Band and invites Sam. Pat opens Home ⋮ →
// Help & tutorials → Talk to the band → Show me beside "Band chat and direct messages". The walkthrough: Chat → Band
// Chat → type the text, then send → it ends on the text that was sent. Sam's phone shows the text in Band Chat.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account and band are made through the app's own sign-up in the emulator; the invitation link is handed from
//     Pat's phone to Sam's by the test (a person would text it);
//   - the voice clips are counted from the browser's requests (the test can't listen);
//   - page.evaluate only reads (card and ring positions, colours); with OOT_GD_SHOTS it also flips light mode for a shot.
// OOT_GD_SHOTS=<dir> saves every step at 390×844 into <dir>/chat/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { CTX, guideSteps, openShowMe, onStep, shot, goControls, cardNotRed, listenVoice, guideEnded } from './guide-walk.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';
const MSG = 'Load-in is 5:30 on Friday. Bring the long cables!';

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

test('GD-CHAT Show me: Pat texts the band in Band Chat, step by step; Sam sees the text on his phone', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GDC-pat', [], null, CTX), p = pat.page;
  const voice = listenVoice(p);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const link = await J.inviteLink(p);
  const sam = await J.phone('GDC-sam', [], null, CTX), sp = sam.page;
  await J.join(sam, link, 'Sam Rivers', 'sam@example.test', BAND);

  const G = guideSteps('chat'), S = G.steps.map((x) => x.text);
  assert.ok(G.steps.length >= 4 && G.steps.length <= 9);
  assert.ok(await openShowMe(J, p, 'talk', 'chat'), 'Help has Show me for the chat lesson');
  assert.equal((await p.innerText('#oot-guide .gd-step')).trim().toUpperCase(), 'BAND CHAT AND DIRECT MESSAGES · STEP 1 OF 4');
  await onStep(p, 'chat', 1, S[0]);
  await p.click('#tb-chat');
  await onStep(p, 'chat', 2, S[1]);
  await p.click('#chat-threads .chat-band-row .chat-thread-open');
  await onStep(p, 'chat', 3, S[2], { light: true });
  await p.click('#cin');
  await p.keyboard.type(MSG);
  assert.equal(await p.getAttribute('#oot-guide', 'data-step'), '3', 'it waits while the text is typed');
  const reds = await goControls(p, 'GD-CHAT', ['#send-btn']);
  await p.click('#send-btn');
  await onStep(p, 'chat', 4, S[3]);
  const ring = await p.evaluate(() => { const m = document.querySelector('#cmsgs > [id^="msg-"]:last-child'); return m ? m.innerText : ''; });
  assert.ok(ring.includes(MSG), 'it ends on the text that was sent');
  assert.equal((await p.innerText('#oot-guide .gd-go')).trim(), 'Finish');
  await cardNotRed(p);
  await p.click('#oot-guide .gd-go');
  await guideEnded(p);
  assert.deepEqual([...new Set(voice)], [1, 2, 3, 4].map((n) => 'chat/' + n), voice.join(' '));

  // Sam's own phone: the text is in Band Chat.
  await J.openBandChat(sp);
  await sp.waitForFunction((t) => (document.getElementById('cmsgs') || {}).innerText.includes(t), MSG, { timeout: 20000 });
  await shot(sp, 'chat', 'sam-sees-it');
  if (reds.length) console.log('[GD-CHAT] the send button is red-ish: ' + JSON.stringify(reds));
});
