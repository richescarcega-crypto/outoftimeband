// Browser story TUT-P (TUT-RECUT lesson 8, Dec 12): "Suggest a song", on two phones, in template 2, paced by
// tutorial-paced.mjs. Harbor Street Band has its five people, its logo and band photo (set off camera).
// Sam: Songs ⋮ → Suggest a song → Find "neon tide tidewaters" → pick a version (length and lyrics
// page fill in) → a note → Suggest song. Pat: Songs ⋮ → Song suggestions shows Sam's recording and details → 👍 →
// Accept into Songs → the song is in Songs with its details. Ends: "Next: Add a song with its recording and lyrics."
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/propose-song/ and tutorials/.
//
// Demo data only: The Tidewaters and Neon Tide are made up, and so is every video, length and lyrics address.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube and MusicBrainz are answered by the test (context.route) with made-up recordings; nothing leaves the
//     machine; the YouTube search key is injected (addInitScript) as a build configures it;
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, fakeYouTube, flat, harborStreet, clockScript, CLOCK } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('propose-song', { v2: true });
const ART = 'The Tidewaters';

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

// ── The made-up recordings ──
const YT = [{ match: 'neon', list: [
  { id: 'Lka7ga1Feuf', yt: 'The Tidewaters - Neon Tide (Official Video)', channel: 'Tidewaters Official', len: 'PT4M31S', hue: 280, label: 'Neon Tide' },
  { id: 'z4U5fBZY8mi', yt: 'Neon Tide', channel: 'The Tidewaters - Topic', len: 'PT4M14S', hue: 200, label: 'Neon Tide' },
  { id: 'I6ZB0cqDAR2', yt: 'The Tidewaters - Neon Tide (Acoustic)', channel: 'Pier Street Sessions', len: 'PT3M52S', hue: 30, label: 'Acoustic' }] }];
const LYRICS = 'https://genius.com/The-tidewaters-neon-tide-lyrics'   // a real-looking lyrics site for the fictional song;
async function musicBrainz(ctx) {
  await ctx.route('https://musicbrainz.org/ws/2/**', (route) => {
    const u = new URL(route.request().url());
    const m = u.pathname.match(/\/ws\/2\/(recording|work)(?:\/([^/]+))?$/);
    if (m && m[1] === 'recording' && !m[2]) {
      const hit = (u.searchParams.get('query') || '').toLowerCase().includes('"neon tide"');
      return route.fulfill({ json: { recordings: hit ? [{ id: 'demo-rec-neon', score: 100, title: 'Neon Tide', length: 254000, 'artist-credit': [{ name: ART, artist: { name: ART } }], releases: [{ title: 'Low Tide Radio', status: 'Official', date: '2019-05-03', 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } }] }] : [] } });
    }
    if (m && m[1] === 'recording') return route.fulfill({ json: { id: m[2], relations: [{ type: 'performance', work: { id: 'demo-work-neon', title: 'Neon Tide' } }] } });
    route.fulfill({ json: { relations: m && m[2] === 'demo-work-neon' ? [{ type: 'lyrics', url: { resource: LYRICS } }] : [] } });
  });
}
const sheetBtn = (page, label) => page.locator('.songs-sheet-btn').filter({ has: page.locator('.songs-sheet-btn-label', { hasText: new RegExp('^' + label + '$') }) }).first();

test('TUT-P Suggest a song: Sam finds a version (length and lyrics page filled) and suggests it; on Pat\'s phone it shows with its details, Pat votes and accepts it into Songs', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTP-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  await fakeYouTube(pat.ctx, YT); await musicBrainz(pat.ctx);   // SHORTCUT: the lookups answered by the test
  const pp = pat.page;
  pp.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTP-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  await fakeYouTube(sam.ctx, YT); await musicBrainz(sam.ctx);
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, pp);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);   // rule 7 and 10: the video starts on Home, with its logo and photo
  await J.openTab(pp, 'home', '#home-menu-btn');
  await artShows(pp);   // rule 10: Pat's half starts on Home too
  if (RECORD) await sp.waitForTimeout(6500);   // the "saved" and welcome toasts have gone

  // ── Sam suggests. ──
  let g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');
  await P.show(sam, sp.locator('#tb-songs'));   // rule 18: the opening rings the button the next line taps
  await P.settle(sam);
  R.say(sam, 'tab');
  await P.quick(sam, sp.locator('#tb-songs'));
  await sp.waitForSelector('#songs-menu-btn', { state: 'visible' });
  R.say(sam, 'dots');
  await P.quick(sam, sp.locator('#songs-menu-btn'));
  await RR.menu(sam, sp.locator('#songs-action-sheet'), 'opts', ['Add new song', 'Quick paste', 'Suggest a song', 'Song suggestions', 'Share library']);
  R.say(sam, 'open');
  const sg = sp.locator('#songs-action-sheet .songs-sheet-btn.ss-suggest');
  await P.tap(sam, sg, 'Suggest a song', sg.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-sugg .sg-find');
  R.say(sam, 'find');
  await RR.type(sam, '#oot-sugg .sg-find', 'neon tide tidewaters');
  await P.tap(sam, '#oot-sugg .sg-find-go', 'Find');
  await sp.waitForFunction(() => document.querySelectorAll('#oot-sugg .sg-result').length === 3 && document.querySelectorAll('#oot-sugg .af-rlen').length === 3, null, { timeout: 10000 });
  R.say(sam, 'pick');
  await P.quick(sam, sp.locator('#oot-sugg .sg-result').nth(1));   // the studio recording, 4:14
  await sp.waitForSelector('#oot-sugg .lk-panel[data-state="done"]', { timeout: 20000 });
  assert.deepEqual(await Promise.all(['.sg-title', '.sg-artist', '.sg-dur', '.sg-lyrics'].map((c) => sp.inputValue('#oot-sugg ' + c))), ['Neon Tide', ART, '4:14', LYRICS]);
  R.say(sam, 'filled');
  // SHOW-EACH (rule 16): its length, then its lyrics page, as said.
  await R.showEach(sam, ['dur', 'lyrics'].map((f) => sp.locator(`#oot-sugg .lk-panel .lk-row[data-f="${f}"]`)));
  R.say(sam, 'note');
  await sp.locator('#oot-sugg .sg-note').scrollIntoViewIfNeeded();
  await RR.type(sam, '#oot-sugg .sg-note', 'Great closer for the second set');
  await P.settle(sam);
  R.say(sam, 'send');
  // Rich, Dec 13: before the send, what goes is ringed as it's said: the song, its playing time, the note.
  await R.showEach(sam, ['.sg-title', '.sg-dur', '.sg-note'].map((c) => sp.locator('#oot-sugg ' + c)));
  await P.tap(sam, '#oot-sugg .sg-save', 'Suggest song');
  await waitForToast(sp, (t) => /^Suggested/.test(t.text));
  await P.settle(sam);
  R.seg.end(g, sam);

  // ── Pat sees it, votes and accepts. ──
  const notice = pp.locator('#home-suggestion-notice');
  await notice.waitFor({ state: 'visible', timeout: 20000 });
  await artShows(pp);   // rule 7
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  assert.match(flat(await notice.innerText()), /1 song suggestion to review/);
  R.say(pat, 'see');
  await P.show(pat, notice);
  await P.settle(pat);
  R.say(pat, 'tabp');
  await P.quick(pat, pp.locator('#tb-songs'));
  await pp.waitForSelector('#songs-menu-dot', { state: 'visible', timeout: 10000 });
  R.say(pat, 'dot');
  await P.show(pat, pp.locator('#songs-menu-btn'));
  await P.settle(pat);
  R.say(pat, 'see1');
  await P.quick(pat, pp.locator('#songs-menu-btn'));
  const sug = pp.locator('.songs-sheet-btn.ss-sugg');
  await sug.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(flat(await sug.locator('.oot-count').innerText()), '1', 'Song suggestions carries the red 1');
  await RR.menu(pat, pp.locator('#songs-action-sheet'), 'opts2', ['Add new song', 'Quick paste', 'Suggest a song', 'Song suggestions']);
  R.say(pat, 'see2');
  await P.quick(pat, sug);   // its label carries the red 1, so it isn't matched word for word
  const row = pp.locator('#oot-sugg .sg-row', { hasText: 'Neon Tide' });
  await row.waitFor({ timeout: 15000 });
  assert.equal(flat(await row.locator('.sg-rec').innerText()), '▶ Neon Tide · The Tidewaters - Topic', 'the recording Sam chose');
  assert.equal(flat(await row.locator('.sg-details').innerText()), '4:14 for setlists (MusicBrainz) · Lyrics ↗ · video runs 4:14');
  R.say(pat, 'see3');
  // SHOW-EACH (rule 16): the recording, its length, the lyrics page, as said.
  await R.showEach(pat, [row.locator('.sg-rec'), row.locator('.sg-details .sg-d').first(), row.locator('.sg-lyr')]);
  // The album art opens the recording on YouTube (outside the app), so it is pointed at, not tapped.
  R.say(pat, 'listen');
  assert.equal(await row.locator('.sg-art.sg-listen').getAttribute('aria-label'), 'Listen to Neon Tide on YouTube');
  await P.show(pat, row.locator('.sg-art.sg-listen'));
  await P.settle(pat);
  R.say(pat, 'back');
  await P.settle(pat);
  R.say(pat, 'back2');
  await P.show(pat, row);
  await P.settle(pat);
  R.say(pat, 'votes');
  await P.show(pat, row.locator('.sg-yes'));
  await P.settle(pat);
  R.say(pat, 'vote');
  await P.quick(pat, row.locator('.sg-yes'));
  await pp.waitForFunction(() => { const b = document.querySelector('#oot-sugg .sg-row .sg-yes'); return b && b.getAttribute('aria-pressed') === 'true'; }, null, { timeout: 10000 });
  R.say(pat, 'accept');
  await P.tap(pat, row.locator('.sg-accept'), 'Accept into Songs');
  await pp.waitForSelector('#song-info-modal.on .sd-add-setlist', { timeout: 10000 });
  R.say(pat, 'added');
  await P.show(pat, pp.locator('#song-info-modal #si-dur'));
  await P.settle(pat);
  R.say(pat, 'close');
  await P.quick(pat, pp.locator('#song-info-modal .moh button[aria-label="Close song details"]'));
  const accepted = pp.locator('#library-list .song-lib-card', { hasText: 'Neon Tide' }).first();
  await accepted.waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'who');
  await P.show(pat, accepted);
  await P.settle(pat);
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-P taps]', JSON.stringify(P.taps()));

  // What it left behind: Neon Tide in Songs with Sam's recording and its details.
  let lib, det;
  for (let i = 0; i < 60; i++) {
    lib = Object.values(await listDocs(testEnv, `bands/${B}/library`)).find((x) => x.title === 'Neon Tide');
    det = lib && (await listDocs(testEnv, `bands/${B}/songdetails`))[String(lib.id)];
    if (det && det.lyrics) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.deepEqual([lib.artist, lib.dur, det.lyrics, det.yt], [ART, '4:14', LYRICS, 'https://www.youtube.com/watch?v=z4U5fBZY8mi']);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vs = RECORD ? await sp.video().path() : null, vp = RECORD ? await pp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) console.log('[TUT-P cut]', JSON.stringify(cut2(L, { sam: vs, pat: vp }, R.cues, R.segs, R.zooms)));
});
