// Browser story GD-SET ("Show me" Build a setlist): Pat starts Harbor Street Band, invites Sam, and adds three songs
// with their lengths through Songs ⋮ → Add new song. Then Help → Songs & setlists → Show me beside "Build a timed
// setlist": Setlists ⋮ → Add setlist → a name → Create setlist → Add songs → three songs in playing order → Add selected
// songs → it ends on the setlist showing 3 songs and the total time. Sam's Setlists tab shows the same total.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account and band are made through the app's own sign-up in the emulator; the invitation link is handed from
//     Pat's phone to Sam's by the test (a person would text it);
//   - the three songs and their lengths are typed in by the test through the app's own Add new song, before the lesson;
//   - the voice clips are counted from the browser's requests; page.evaluate only reads positions and colours.
// OOT_GD_SHOTS=<dir> saves every step at 390×844 into <dir>/build-setlist/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { CTX, guideSteps, openShowMe, onStep, shot, goControls, cardNotRed, listenVoice } from './guide-walk.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';
const SET = 'Friday at the Pier';
const SONGS = [['Harbor Lights', '4:12'], ['Neon Tide', '4:14'], ['Last Ferry Home', '4:05']];
const TOTAL = '12:31';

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

async function addSong(page, title, len) {
  await page.click('#songs-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', 'The Tidewaters');
  await page.fill('#si-dur', len);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}

test('GD-SET Show me: Pat builds a setlist step by step and it ends on the setlist with its total time; Sam sees it', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GDS-pat', [], null, CTX), p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const voice = listenVoice(p);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const link = await J.inviteLink(p);
  const sam = await J.phone('GDS-sam', [], null, CTX), sp = sam.page;
  await J.join(sam, link, 'Sam Rivers', 'sam@example.test', BAND);
  await J.openTab(p, 'songs', '#songs-menu-btn');
  for (const [t, l] of SONGS) await addSong(p, t, l);
  await p.waitForFunction((t) => (document.getElementById('lib-count') || {}).textContent.includes(t), TOTAL, { timeout: 15000 });

  const G = guideSteps('build-setlist'), S = G.steps.map((x) => x.text);
  assert.ok(await openShowMe(J, p, 'songs', 'build-setlist'), 'Help has Show me for Build a timed setlist');
  assert.equal((await p.innerText('#oot-guide .gd-step')).trim().toUpperCase(), 'BUILD A SETLIST · STEP 1 OF 8');
  await onStep(p, 'build-setlist', 1, S[0]);
  assert.ok(await p.locator('#sc-sets.on').count(), 'it went to Setlists, as a person would');
  await p.click('#setlists-menu-btn');
  await onStep(p, 'build-setlist', 2, S[1]);
  await p.locator('#setlists-action-sheet .songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await onStep(p, 'build-setlist', 3, S[2], { light: true });
  await p.fill('#r636-setlist-name', SET);
  await p.click('#oot-guide .gd-go');   // Next
  await onStep(p, 'build-setlist', 4, S[3]);
  const reds = await goControls(p, 'GD-SET', ['#r636-create-save']);
  await p.click('#r636-create-save');
  await onStep(p, 'build-setlist', 5, S[4]);
  await p.click('#r639-empty-add-songs');
  await onStep(p, 'build-setlist', 6, S[5]);
  for (const [t] of SONGS) await p.locator('#picker-list > div', { hasText: t }).first().click();
  await p.click('#oot-guide .gd-go');   // Next
  await onStep(p, 'build-setlist', 7, S[6]);
  reds.push(...await goControls(p, 'GD-SET', ['#song-picker button[onclick="addPickedSongs()"]']));
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await onStep(p, 'build-setlist', 8, S[7]);
  const hero = (await p.innerText('#eh .setlist-edit-hero-r886')).replace(/\s+/g, ' ');
  assert.match(hero, new RegExp(SET + '.*3 songs · ⏱ ' + TOTAL, 'i'), 'it ends on the setlist with its total time: ' + hero);
  await cardNotRed(p);
  await p.click('#oot-guide .gd-go');
  await p.waitForSelector('#oot-guide', { state: 'detached' });
  assert.deepEqual([...new Set(voice)], [1, 2, 3, 4, 5, 6, 7, 8].map((n) => 'build-setlist/' + n), voice.join(' '));

  // Sam's own phone: the setlist, with its total.
  await J.openTab(sp, 'sets', '#sll');
  await sp.waitForFunction(([n, t]) => { const c = Array.from(document.querySelectorAll('#sll .slc')).find((x) => x.innerText.includes(n)); return c && c.innerText.includes('3 songs · ' + t); }, [SET, TOTAL], { timeout: 20000 });
  await shot(sp, 'build-setlist', 'sam-sees-it');
  assert.deepEqual(reds, [], 'Create setlist and Add selected songs are not red');
});
