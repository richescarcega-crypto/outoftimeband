// Browser story GD1 ("Show me" walkthroughs, Dec 12): Pat opens Home ⋮ → Help & tutorials → Songs & setlists and taps
// Show me beside "Suggest a song". Help closes and the walkthrough runs on Pat's own screen: everything dims except the
// one control to use, which has a gold ring, and a card says what to do in one line while the voice says it. Pat does
// the real thing, tap by tap; each step moves on once the screen shows it is done. It ends on the result (the
// suggestion in Song suggestions), with Finish. 🔊 mutes the voice (remembered); ✕ Exit leaves at any step and keeps
// what was done. The card never covers the control it points to, and nothing on it is red.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account and band are made through the app's own sign-up in the emulator;
//   - YouTube and MusicBrainz answer from made-up recordings (tutorial-kit's stand-ins), with a test search key;
//   - the voice clips are counted from the browser's requests (a phone plays them; the test can't listen).
// OOT_GD_SHOTS=<dir> saves every step at 390×844, and step 3 in light mode.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { fakeYouTube } from './tutorial-kit.mjs';
import { passIntro, guideEnded } from './guide-lessons-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const G = require('../../js/oot-guide.js');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_GD_SHOTS || '';
const ART = 'The Tidewaters';
const YT = [{ match: 'neon', list: [
  { id: 'NeonTide001', yt: 'The Tidewaters - Neon Tide (Official Video)', channel: 'Tidewaters Official', len: 'PT4M31S' },
  { id: 'NeonTide002', yt: 'Neon Tide', channel: 'The Tidewaters - Topic', len: 'PT4M14S' },
  { id: 'NeonTide003', yt: 'The Tidewaters - Neon Tide (Acoustic)', channel: 'Pier Street Sessions', len: 'PT3M52S' }] }];
async function musicBrainz(ctx) {
  await ctx.route('https://musicbrainz.org/ws/2/**', (route) => {
    const u = new URL(route.request().url());
    const m = u.pathname.match(/\/ws\/2\/(recording|work)(?:\/([^/]+))?$/);
    if (m && m[1] === 'recording' && !m[2]) {
      const hit = (u.searchParams.get('query') || '').toLowerCase().includes('"neon tide"');
      return route.fulfill({ json: { recordings: hit ? [{ id: 'demo-rec-neon', score: 100, title: 'Neon Tide', length: 254000, 'artist-credit': [{ name: ART, artist: { name: ART } }], releases: [{ title: 'Low Tide Radio', status: 'Official', date: '2019-05-03', 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } }] }] : [] } });
    }
    route.fulfill({ json: { relations: [] } });
  });
}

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

const card = (p) => p.locator('#oot-guide .gd-card');
const cardText = async (p) => (await p.locator('#oot-guide .gd-text').innerText()).trim();
const stepOf = (p) => p.getAttribute('#oot-guide', 'data-step');
/** The card is on screen, clear of the highlighted control, and shows `text`. */
async function onStep(p, n, text) {
  await p.waitForFunction((k) => (document.getElementById('oot-guide') || {}).getAttribute && document.getElementById('oot-guide').getAttribute('data-step') === String(k), n, { timeout: 15000 });
  assert.equal(await cardText(p), text);
  await p.waitForTimeout(400);   // the ring follows the control (0.25 s checks)
  const geo = await p.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    return { ring: getComputedStyle(document.querySelector('#oot-guide .gd-ring')).display !== 'none' ? r('#oot-guide .gd-ring') : null, card: r('#oot-guide .gd-card'), vh: innerHeight };
  });
  assert.ok(geo.card[1] >= 0 && geo.card[3] <= geo.vh, 'the card is on screen');
  if (geo.ring) assert.ok(geo.card[3] <= geo.ring[1] + 1 || geo.card[1] >= geo.ring[3] - 1, 'the card does not cover the control: ' + JSON.stringify(geo));
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, 'gd-' + n + '.png') }); }
}

test('GD1 Show me: Suggest a song as a walkthrough on Pat\'s own screen, a voice for each step, ending on the suggestion', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('GD1', [], null, CTX);
  const p = s.page;
  await fakeYouTube(s.ctx, YT); await musicBrainz(s.ctx);
  const voice = [];
  p.on('request', (r) => { const m = /\/tutorials\/guide\/([a-z-]+)\/(\d+)\.mp3/.exec(r.url()); if (m) voice.push(m[1] + '/' + m[2]); });
  await J.startBand(s, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(p, 'home', '#home-menu-btn');

  // Help → Songs → Show me beside Suggest a song.
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await p.waitForSelector('#oot-help .hlp-overview');
  if ((await p.getAttribute('#hlp-t-songs', 'aria-expanded')) !== 'true') await p.click('#hlp-t-songs');
  const show = p.locator('#hlp-p-songs .hlp-gtile[data-g="propose-song"]');
  assert.equal((await show.innerText()).replace(/\s+/g, ' ').trim(), '☝ SHOW ME');   // HELP-ROW-ONE-TAP: the ☝ SHOW ME tile beside the video's poster
  assert.deepEqual(await p.locator('#hlp-p-songs .hlp-gtile').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-g'))), ['fill-details', 'propose-song'], 'only lessons with a walkthrough and a video have Show me in Songs (Build a timed setlist moved to Setlists, request 307)');
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await show.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, 'gd-0-help.png') }); }
  await show.click();
  await p.waitForSelector('#oot-help', { state: 'detached' });
  await passIntro(p);   // the opening card on Home (Start), then "Tap Songs at the bottom", tapped

  const S = G.GUIDES['propose-song'].steps.map((x) => x.text);
  assert.equal((await p.innerText('#oot-guide .gd-step')).trim().toUpperCase(), 'SUGGEST A SONG · STEP 1 OF 7');
  await onStep(p, 1, S[0]);
  assert.ok(await p.locator('#sc-songs.on').count(), 'the member went to Songs');
  await p.click('#songs-menu-btn');
  await onStep(p, 2, S[1]);
  await p.click('.ss-suggest');
  await onStep(p, 3, S[2]);
  if (SHOTS) { await p.evaluate(() => document.body.classList.add('light')); await p.waitForTimeout(150); await p.screenshot({ path: path.join(SHOTS, 'gd-3-light.png') }); await p.evaluate(() => document.body.classList.remove('light')); }
  await p.fill('#oot-sugg .sg-find', 'neon tide tidewaters');
  await p.click('#oot-sugg .sg-find-go');
  await onStep(p, 4, S[3]);
  await p.locator('#oot-sugg .sg-result').nth(1).click();
  await onStep(p, 5, S[4]);
  assert.equal(await p.inputValue('#oot-sugg .sg-title'), 'Neon Tide');
  await p.fill('#oot-sugg .sg-note', 'Great closer for the second set');
  await p.click('#oot-guide .gd-go');   // Next (the note is optional)
  await onStep(p, 6, S[5]);
  // 🔊 turns the voice off, remembered; on again.
  assert.equal(await p.getAttribute('#oot-guide .gd-snd', 'aria-label'), 'Turn the voice off');
  await p.click('#oot-guide .gd-snd');
  assert.equal(await p.getAttribute('#oot-guide .gd-snd', 'aria-label'), 'Turn the voice on');
  await p.click('#oot-guide .gd-snd');
  await p.click('#oot-sugg .sg-save');
  await waitForToast(p, (t) => /^Suggested/.test(t.text));
  await onStep(p, 7, S[6]);
  assert.match(await p.innerText('#oot-sugg'), /Neon Tide/, 'it ends on the suggestion itself');
  assert.equal((await p.innerText('#oot-guide .gd-go')).trim(), 'Finish');
  await p.click('#oot-guide .gd-go');
  await guideEnded(p);

  // A voice clip for every step (step 6 twice: off and on again).
  assert.deepEqual([...new Set(voice)], [1, 2, 3, 4, 5, 6, 7].map((n) => 'propose-song/' + n), voice.join(' '));
  // ✕ Exit at any step (reopened from Help): it closes, the suggestion made above stays.
  await J.closeOverlays(p);
  if (await p.locator('#oot-sugg .sg-close').count()) await p.click('#oot-sugg .sg-close');
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await p.waitForSelector('#oot-help .hlp-overview');
  if ((await p.getAttribute('#hlp-t-songs', 'aria-expanded')) !== 'true') await p.click('#hlp-t-songs');
  await p.click('#hlp-p-songs .hlp-gtile[data-g="propose-song"]');
  await passIntro(p);
  await onStep(p, 1, S[0]);
  // Nothing on the card is red (red is only for delete or danger).
  const reds = await p.evaluate(() => [...document.querySelectorAll('#oot-guide, #oot-guide *')].flatMap((e) => { const cs = getComputedStyle(e); return [cs.color, cs.backgroundColor, cs.borderTopColor]; })
    .map((c) => (c.match(/\d+(\.\d+)?/g) || []).map(Number)).filter(([r, g, b, a]) => (a === undefined || a > 0.1) && r > 170 && g < 90 && b < 90));
  assert.deepEqual(reds, [], 'no red on the walkthrough');
  await p.click('#oot-guide .gd-x');
  await guideEnded(p);
  assert.equal(await p.locator('#oot-sugg').count() + await p.locator('#oot-help').count(), 0, 'nothing left open');
});
