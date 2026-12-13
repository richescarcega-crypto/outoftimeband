// Browser tests HOME-PHOTO-FLASH (Dec 13): a musician who joins a band that has a band photo and a logo never sees
// "Your band photo will appear here once the bandleader adds one." (or a bare, logo-less Home) while the photo is still
// loading; and a band with no photo still says so once it has loaded.
// Local emulators, fictional bands; everything through the screens unless named.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed between phones by the test (a person texts it);
//   - the logo and band photo are handed to the app's pickers (setInputFiles), off camera;
//   - an init script watches the page (a MutationObserver) for the false message and the empty states, and the
//     test reads what it saw with page.evaluate. Nothing in the app is changed by it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { bandArt } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';
const FALSE_NOTE = 'once the bandleader adds one';

// Records every moment the Home photo slot or logo slot shows an "empty" state, and the false note's text.
const WATCH = `(() => {
  window.__homeSeen = { note: 0, photoEmpty: 0, logoEmpty: 0, states: [] };
  const look = () => {
    const ph = document.getElementById('oot-home-photo'), lg = document.getElementById('oot-home-logo');
    const ps = ph && ph.getAttribute('data-state'), ls = lg && lg.getAttribute('data-state');
    const key = (ps || '-') + '/' + (ls || '-');
    const st = window.__homeSeen.states; if (st[st.length - 1] !== key) st.push(key);
    if (ph && ph.textContent.includes(${JSON.stringify(FALSE_NOTE)})) window.__homeSeen.note++;
    if (ps === 'empty') window.__homeSeen.photoEmpty++;
    if (ls === 'empty' || (lg && ls === 'none' && document.querySelector('#sc-home .hero:not(.oot-logo-loading):not(.oot-has-logo)'))) window.__homeSeen.logoEmpty++;
  };
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
})();`;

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

test('HOME-PHOTO-FLASH-1 a musician joining a band with a photo and logo never sees "will appear here" or an empty Home', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HPF-pat');
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);
  const link = await J.inviteLink(pat.page);
  const sam = await J.phone('HPF-sam', [], WATCH);
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  const sp = sam.page;
  await sp.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  await sp.waitForSelector('#oot-band-logo', { timeout: 20000 });
  const seen = await sp.evaluate(() => window.__homeSeen);   // SHORTCUT: reads what the watcher saw
  assert.equal(seen.note, 0, 'the "will appear here once the bandleader adds one" note never shows: ' + JSON.stringify(seen.states));
  assert.equal(seen.photoEmpty, 0, 'the photo slot is never empty while the photo loads: ' + JSON.stringify(seen.states));
  assert.equal(seen.logoEmpty, 0, 'Home never shows a bare, logo-less hero while the logo loads: ' + JSON.stringify(seen.states));
  assert.equal(await sp.getAttribute('#oot-home-photo', 'data-state'), 'photo');
  assert.equal(await sp.getAttribute('#oot-home-logo', 'data-state'), 'logo');
  await sam.ctx.close(); await pat.ctx.close();
});

test('HOME-PHOTO-FLASH-2 a band with no photo still tells its musicians, once it has loaded', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HPF2-pat');
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const link = await J.inviteLink(pat.page);
  const sam = await J.phone('HPF2-sam', [], WATCH);
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  const sp = sam.page;
  const slot = sp.locator('#oot-home-photo[data-state="empty"] .oot-home-photo-empty');
  await slot.waitFor({ state: 'visible', timeout: 20000 });
  assert.match(await slot.innerText(), /Your band photo will appear here once the bandleader adds one\./);
  assert.equal(await sp.getAttribute('#oot-home-logo', 'data-state'), 'none', 'no logo: the band name stays on Home');
  assert.equal(await sp.locator('#sc-home .hero.oot-logo-loading').count(), 0, 'the hero is no longer in its loading state');
  await sam.ctx.close(); await pat.ctx.close();
});
