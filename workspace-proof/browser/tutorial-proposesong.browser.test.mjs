// Browser story TUT-P (VID-5, Songs & setlists): the lesson "Propose a song", on two phones.
// Sam plays in Pat's Harbor Street Band. On Sam's phone: Songs ⋮ → Song suggestions → New suggestion → Find "neon tide
// tidewaters" → pick a version (length and lyrics page fill in) → a note → Suggest song. On Pat's phone: Songs ⋮ →
// Song suggestions shows Sam's recording and details → 👍 → Accept into Songs → the song is in Songs with its details.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/propose-song/ and tutorials/.
//
// Demo data only: The Tidewaters and Neon Tide are made up, and so is every video, length and lyrics address.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube and MusicBrainz are answered by the test (page.route) with made-up recordings; nothing leaves the machine;
//   - the YouTube search key is injected (addInitScript) as a build configures it; no BPM key (GetSongBPM deferred);
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person would text it), off camera;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut, fakeYouTube, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('propose-song');
const BAND = 'Harbor Street Band';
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
  { id: 'NeonTide001', yt: 'The Tidewaters - Neon Tide (Official Video)', channel: 'Tidewaters Official', len: 'PT4M31S', hue: 280, label: 'Neon Tide' },
  { id: 'NeonTide002', yt: 'Neon Tide', channel: 'The Tidewaters - Topic', len: 'PT4M14S', hue: 200, label: 'Neon Tide' },
  { id: 'NeonTide003', yt: 'The Tidewaters - Neon Tide (Acoustic)', channel: 'Pier Street Sessions', len: 'PT3M52S', hue: 30, label: 'Acoustic' }] }];
const LYRICS = 'https://lyrics.example.test/the-tidewaters/neon-tide';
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
const songsMenu = async (R, s, label, second) => {
  await J.openTab(s.page, 'songs', '#songs-menu-btn');
  await R.quick(s, s.page.locator('#songs-menu-btn'));
  const b = s.page.locator('.songs-sheet-btn').filter({ has: s.page.locator('.songs-sheet-btn-label', { hasText: new RegExp('^' + label + '$') }) }).first();
  await b.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(s, second);
  await R.tap(s, b, label, 0.9, b.locator('.songs-sheet-btn-label'));
};

test('TUT-P Propose a song: Sam finds a version (length and lyrics page filled) and suggests it; on Pat\'s phone it shows with its details, Pat votes and accepts it into Songs', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  // Off camera: Pat's band and Sam's invitation, through the app's own screens.
  const pat = await J.phone('TUTP-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  await fakeYouTube(pat.ctx, YT); await musicBrainz(pat.ctx);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);   // off camera: the band's logo and Home photo, through the app's pickers
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const link = await J.inviteLink(pat.page);
  const sam = await J.phone('TUTP-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();
  await fakeYouTube(sam.ctx, YT); await musicBrainz(sam.ctx);
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(pat.page, 'home', '#home-menu-btn');

  // On camera: Sam's phone.
  const sp = sam.page;
  await J.openTab(sp, 'songs', '#songs-menu-btn');   // off camera: Sam starts on Songs
  if (RECORD) await sp.waitForTimeout(800);
  const g1 = R.seg.start(sam, 'sam');
  R.say(sam, 'open');
  await songsMenu(R, sam, 'Song suggestions', 'open2');
  await sp.waitForSelector('#oot-sugg .sg-new');
  await R.settle();
  R.say(sam, 'new');
  await R.tap(sam, '#oot-sugg .sg-new', 'New suggestion', 0.8);
  await sp.waitForSelector('#oot-sugg .sg-find');
  await R.settle();
  R.say(sam, 'find');
  await R.type(sam, '#oot-sugg .sg-find', 'neon tide tidewaters');
  await R.tap(sam, '#oot-sugg .sg-find-go', 'Find', 0.9);
  await sp.waitForFunction(() => document.querySelectorAll('#oot-sugg .sg-result').length === 3 && document.querySelectorAll('#oot-sugg .af-rlen').length === 3, null, { timeout: 10000 });
  await R.settle();
  R.say(sam, 'pick');
  await R.tap(sam, sp.locator('#oot-sugg .sg-result').nth(1), null, 0.35);   // the studio recording, 4:14
  await sp.waitForSelector('#oot-sugg .lk-panel[data-state="done"]', { timeout: 20000 });
  assert.deepEqual(await Promise.all(['.sg-title', '.sg-artist', '.sg-dur', '.sg-lyrics'].map((c) => sp.inputValue('#oot-sugg ' + c))), ['Neon Tide', ART, '4:14', LYRICS]);
  await R.settle();
  R.say(sam, 'pick2');
  await R.show(sam, sp.locator('#oot-sugg .lk-panel'), 0.95);
  await R.settle();
  R.say(sam, 'send');
  await sp.locator('#oot-sugg .sg-note').scrollIntoViewIfNeeded();
  await R.spot(sam, sp.locator('#oot-sugg .sg-note'));
  await R.type(sam, '#oot-sugg .sg-note', 'Great closer for the second set');
  await R.unspot(sam);
  await R.tap(sam, '#oot-sugg .sg-save', 'Suggest song', 0.95);
  await waitForToast(sp, (t) => /^Suggested/.test(t.text));
  await R.settle();
  R.seg.end(g1, sam);

  // On camera: Pat's phone.
  const pp = pat.page;
  await J.openTab(pp, 'songs', '#songs-menu-btn');   // off camera: Pat is on Songs
  const g2 = R.seg.start(pat, 'pat');
  R.say(pat, 'see');
  await R.quick(pat, pp.locator('#songs-menu-btn'));
  await pp.locator('.songs-sheet-btn.ss-sugg').waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'see2');
  await R.quick(pat, pp.locator('.songs-sheet-btn.ss-sugg'));
  const row = pp.locator('#oot-sugg .sg-row', { hasText: 'Neon Tide' });
  await row.waitFor({ timeout: 15000 });
  assert.equal(flat(await row.locator('.sg-rec').innerText()), '▶ Neon Tide · The Tidewaters - Topic', 'the recording Sam chose');
  assert.equal(flat(await row.locator('.sg-details').innerText()), '4:14 for setlists (MusicBrainz) · Lyrics ↗ · video runs 4:14');
  await R.settle();
  R.say(pat, 'see3');
  await R.show(pat, row, 0.95);
  await R.settle();
  // Listen opens the recording on YouTube (outside the app), so it is pointed at, not tapped.
  R.say(pat, 'listen');
  await R.sameLabel(pat, row.locator('.sg-listen'), 'Listen');
  await R.show(pat, row.locator('.sg-listen'), 0.95);
  await R.settle();
  R.say(pat, 'vote');
  await R.tap(pat, row.locator('.sg-yes'), null, 0.8);
  await pp.waitForFunction(() => { const b = document.querySelector('#oot-sugg .sg-row .sg-yes'); return b && b.getAttribute('aria-pressed') === 'true'; }, null, { timeout: 10000 });
  await R.settle();
  R.say(pat, 'accept');
  await R.tap(pat, row.locator('.sg-accept'), 'Accept into Songs', 0.55);
  await pp.waitForSelector('#song-info-modal.on .sd-add-setlist', { timeout: 10000 });
  await R.show(pat, pp.locator('#song-info-modal #si-bpm'), 0.95);
  await R.settle();
  // The closing tip, on Songs with the accepted song in it (closing the song closes Song suggestions too).
  R.say(pat, 'acceptx');
  await R.quick(pat, pp.locator('#song-info-modal .moh button[aria-label="Close song details"]'));
  const accepted = pp.locator('#library-list .song-lib-card', { hasText: 'Neon Tide' }).first();
  await accepted.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  await R.closing(pat, 'who', accepted);
  R.seg.end(g2, pat);
  R.allQuotedChecked();

  // What it left behind: Neon Tide in Songs with Sam's recording and its details.
  let lib, det;
  for (let i = 0; i < 60; i++) {
    lib = Object.values(await listDocs(testEnv, `bands/${B}/library`)).find((x) => x.title === 'Neon Tide');
    det = lib && (await listDocs(testEnv, `bands/${B}/songdetails`))[String(lib.id)];
    if (det && det.lyrics) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.deepEqual([lib.artist, lib.dur, det.lyrics, det.yt], [ART, '4:14', LYRICS, 'https://www.youtube.com/watch?v=NeonTide002']);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');

  const vs = RECORD ? await sp.video().path() : null, vp = RECORD ? await pp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { sam: vs, pat: vp }, R.cues, R.segs);
});
