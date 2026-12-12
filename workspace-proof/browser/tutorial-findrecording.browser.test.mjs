// Browser story TUT-F (VID-4b): the lesson "Find the right recording and lyrics", as a bandleader does it.
// Pat leads Harbor Street Band. On Pat's phone: Songs ⋮ → Add new song → Find "saltwater shuffle tidewaters" → three
// versions with their running times → the official video → title, artist, length for setlists and lyrics page fill
// in with their sources, the video's own running time kept apart → Pat types the band's tempo → Save. Then Songs ⋮ →
// Find missing details for two older songs → Check 2 songs → Fill 3 ticked details → open Saltwater Shuffle: Lyrics.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/find-recording/ and tutorials/.
//
// Demo data only: The Tidewaters and their songs are made up, and so is every video, length and lyrics address.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube and MusicBrainz are answered by the test (page.route) with made-up recordings; nothing leaves the machine;
//   - the YouTube search key is injected (addInitScript) as a build configures it; no BPM key (GetSongBPM deferred);
//   - the two older songs are added off camera through Add new song, as a band would have added them;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - Lyrics isn't followed to the lyrics site: the line points at it;
//   - footage only: tap rings and the gold outline (tutorial-kit.mjs).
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
const L = lesson('find-recording');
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
const YT = [
  { match: 'saltwater', list: [
    { id: 'SaltShuf001', yt: 'The Tidewaters - Saltwater Shuffle (Official Video)', channel: 'Tidewaters Official', len: 'PT3M41S', hue: 195, label: 'Saltwater Shuffle' },
    { id: 'SaltShuf002', yt: 'Saltwater Shuffle', channel: 'The Tidewaters - Topic', len: 'PT3M29S', hue: 160, label: 'Saltwater Shuffle' },
    { id: 'SaltShuf003', yt: 'The Tidewaters - Saltwater Shuffle (Live at the Pier)', channel: 'Pier Street Sessions', len: 'PT4M18S', hue: 25, label: 'Live at the Pier' }] },
  { match: 'ferry', list: [{ id: 'LastFerr001', yt: 'The Tidewaters - Last Ferry Home (Official Audio)', channel: 'Tidewaters Official', len: 'PT4M05S', hue: 250, label: 'Last Ferry Home' }] }
];
const credit = [{ name: ART, artist: { name: ART } }];
const album = (title, date) => [{ title, status: 'Official', date, 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } }];
const MB_SEARCH = {
  'Saltwater Shuffle': [{ id: 'demo-rec-salt', score: 100, title: 'Saltwater Shuffle', length: 209000, 'artist-credit': credit, releases: album('Low Tide Radio', '2019-05-03') }],
  'Neon Tide': [{ id: 'demo-rec-neon', score: 100, title: 'Neon Tide', length: 254000, 'artist-credit': credit, releases: album('Low Tide Radio', '2019-05-03') }],
  'Last Ferry Home': [{ id: 'demo-rec-ferry', score: 100, title: 'Last Ferry Home', length: 238000, 'artist-credit': credit, releases: album('Harbor Nights', '2021-09-17') }]
};
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const MB_REC = Object.fromEntries(Object.entries(MB_SEARCH).map(([t, [r]]) => [r.id, { id: r.id, relations: [{ type: 'performance', work: { id: 'demo-work-' + slug(t), title: t } }] }]));
const MB_WORK = Object.fromEntries(Object.keys(MB_SEARCH).map((t) => ['demo-work-' + slug(t), { relations: [{ type: 'lyrics', url: { resource: 'https://lyrics.example.test/the-tidewaters/' + slug(t) } }] }]));
async function musicBrainz(ctx) {
  await ctx.route('https://musicbrainz.org/ws/2/**', (route) => {
    const u = new URL(route.request().url());
    const m = u.pathname.match(/\/ws\/2\/(recording|work)(?:\/([^/]+))?$/);
    if (m && m[1] === 'recording' && !m[2]) {
      const q = (u.searchParams.get('query') || '').toLowerCase();
      const k = Object.keys(MB_SEARCH).find((t) => q.includes('"' + t.toLowerCase() + '"'));
      return route.fulfill({ json: { recordings: k ? MB_SEARCH[k] : [] } });
    }
    route.fulfill({ json: (m && (m[1] === 'recording' ? MB_REC : MB_WORK)[m[2]]) || { relations: [] } });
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
const lib = async (B, title) => {
  for (let i = 0; ; i++) {
    const row = Object.values(await listDocs(testEnv, `bands/${B}/library`)).find((x) => x.title === title);
    const det = row ? (await listDocs(testEnv, `bands/${B}/songdetails`))[String(row.id)] : null;
    if ((row && det) || i >= 60) return { row, det: det || {} };
    await new Promise((r) => setTimeout(r, 250));
  }
};

test('TUT-F Find the right recording and lyrics: Pat finds three versions, picks one, the blanks fill with their sources, saves the band\'s tempo, then fills an older song\'s blanks and opens Lyrics', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const pat = await J.phone('TUTF-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  await fakeYouTube(pat.ctx, YT); await musicBrainz(pat.ctx);
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));

  // Off camera: Pat's band, and two songs the band added before the lookup existed.
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);   // off camera: the band's logo and Home photo, through the app's pickers
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  for (const [t, yt] of [['Neon Tide', ''], ['Last Ferry Home', 'https://www.youtube.com/watch?v=LastFerr001']]) {
    await J.openTab(p, 'songs', '#songs-menu-btn'); await p.click('#songs-menu-btn');
    await p.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
    await p.waitForSelector('#song-info-modal.on #si-title-edit');
    await p.fill('#si-title-edit', t); await p.fill('#si-artist-edit', ART);
    if (yt) { await p.fill('#si-yt', yt); await p.waitForFunction(() => document.getElementById('si-dur').value === '4:05', null, { timeout: 8000 }); }
    await p.click('#si-save-btn');
    await waitForToast(p, (x) => x.text.startsWith(t + ' added'));
  }
  await J.closeOverlays(p);
  await J.openTab(p, 'songs', '#songs-menu-btn');   // off camera: Pat starts on Songs

  // On camera.
  if (RECORD) await p.waitForTimeout(800);
  const g = R.seg.start(pat, 'pat');
  R.say(pat, 'intro');
  await songsMenu(R, pat, 'Add new song', 'intro2');
  await p.waitForSelector('#song-info-modal.on #si-find .af-q');
  await R.settle();
  R.say(pat, 'find');
  await R.type(pat, '#si-find .af-q', 'saltwater shuffle tidewaters');
  await R.tap(pat, '#si-find .af-go', 'Find', 0.9);
  await p.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 3 && Array.from(document.querySelectorAll('#si-find .af-rlen')).every((s) => /^\d+:\d\d$/.test(s.textContent)), null, { timeout: 10000 });
  assert.deepEqual((await p.locator('#si-find .af-result').allInnerTexts()).map(flat), [
    'The Tidewaters - Saltwater Shuffle (Official Video) Tidewaters Official 3:41',
    'Saltwater Shuffle The Tidewaters - Topic 3:29',
    'The Tidewaters - Saltwater Shuffle (Live at the Pier) Pier Street Sessions 4:18']);
  await R.settle();
  R.say(pat, 'versions');
  await R.show(pat, p.locator('#si-find .af-rlisten').first(), 0.45);
  await R.settle();
  R.say(pat, 'pick');
  await R.tap(pat, p.locator('#si-find .af-result').first(), null, 0.95);
  await p.waitForSelector('#si-find .lk-panel[data-state="done"]', { timeout: 20000 });
  await R.settle();
  R.say(pat, 'details');
  assert.deepEqual(await Promise.all(['#si-title-edit', '#si-artist-edit', '#si-dur', '#si-lyrics'].map((s) => p.inputValue(s))),
    ['Saltwater Shuffle', ART, '3:29', 'https://lyrics.example.test/the-tidewaters/saltwater-shuffle']);
  assert.match(flat(await p.innerText('#si-find .lk-row[data-f="dur"]')), /^Length ✓ Added 3:29 from MusicBrainz · for setlists ▶ Video runs 3:41 on YouTube/);
  await R.show(pat, p.locator('#si-find .lk-panel'), 0.9);
  await R.settle();
  R.say(pat, 'runtime');
  assert.match(flat(await p.innerText('#si-find .lk-runtime')), /^▶ Video runs 3:41 on YouTube · not used as the setlist length/);
  await R.show(pat, p.locator('#si-find .lk-runtime'), 0.45);
  await R.show(pat, p.locator('#si-dur'), 0.95);
  await R.settle();
  R.say(pat, 'bpm');
  await p.locator('#si-bpm').scrollIntoViewIfNeeded();
  await R.spot(pat, p.locator('#si-bpm'));
  await R.type(pat, '#si-bpm', '118');
  await R.unspot(pat);
  await R.tap(pat, '#si-save-btn', 'Save', 0.95);
  await waitForToast(p, (x) => x.text === 'Saltwater Shuffle added · 3:29');
  await R.settle();
  const S1 = await lib(B, 'Saltwater Shuffle');
  assert.deepEqual([S1.row.artist, S1.row.dur, S1.row.bpm, S1.det.lyrics, S1.det.ytLen, S1.det.yt], [ART, '3:29', 118, 'https://lyrics.example.test/the-tidewaters/saltwater-shuffle', '3:41', 'https://www.youtube.com/watch?v=SaltShuf001']);
  // LOOK-4 (approved by Rich, 2026-12-06): the version picked is also the practice reference, since that was blank.
  assert.equal(S1.det.practice, 'https://www.youtube.com/watch?v=SaltShuf001');

  R.say(pat, 'older');
  await songsMenu(R, pat, 'Find missing details', 'older2');
  await p.waitForSelector('#oot-bulk .bk-go');
  await R.settle();
  R.say(pat, 'check');
  await R.tap(pat, '#oot-bulk .bk-go', 'Check 2 songs', 0.9);
  await p.waitForSelector('#oot-bulk .bk-fill', { timeout: 60000 });
  await R.settle();
  R.say(pat, 'review');
  await R.show(pat, p.locator('#oot-bulk .bk-song').first(), 0.5);
  await R.tap(pat, '#oot-bulk .bk-fill', 'Fill 3 ticked details', 0.95);
  await waitForToast(p, (x) => x.text === 'Filled 3 details in 2 songs');
  await p.waitForSelector('#oot-still .sm-close', { state: 'visible' });   // STILL-MISSING opens after Fill
  await R.settle();
  R.say(pat, 'still');
  await R.quick(pat, p.locator('#oot-still .sm-close'));
  await R.settle();
  const S2 = await lib(B, 'Neon Tide'), S3 = await lib(B, 'Last Ferry Home');
  assert.deepEqual([S2.row.dur, S2.det.lyrics], ['4:14', 'https://lyrics.example.test/the-tidewaters/neon-tide']);
  assert.deepEqual([S3.row.dur, S3.det.lyrics], ['4:05', 'https://lyrics.example.test/the-tidewaters/last-ferry-home'], 'the band\'s own 4:05 stays');

  R.say(pat, 'lyrics');
  await J.openTab(p, 'songs', '#song-search');
  await R.quick(pat, p.locator('#library-list .song-lib-card', { hasText: 'Saltwater Shuffle' }).first().locator('.song-card-title'));
  await p.waitForSelector('#song-info-modal.on .sd-lyrics');
  await R.settle();
  R.say(pat, 'lyrics2');
  await R.sameLabel(pat, '#song-info-modal .sd-lyrics', 'Lyrics');
  assert.equal(flat(await p.innerText('#song-info-modal .sd-practice')), '▶ Practice recording', 'LOOK-4: not "No practice recording yet"');
  await R.show(pat, p.locator('#song-info-modal .sd-lyrics'), 0.95);
  await R.settle();
  await R.closing(pat, 'problem', p.locator('#song-info-modal #si-bpm'));
  R.seg.end(g, pat);
  R.allQuotedChecked();

  // Off camera, LOOK-4: a practice reference already in the form (here typed; the same for a saved or uploaded one)
  // is kept when a version is picked; the picked version still becomes the YouTube link.
  await p.click('#song-info-modal [aria-label="Close song details"]');
  await p.waitForSelector('#song-info-modal.on', { state: 'detached' }).catch(() => {});
  await J.closeOverlays(p);
  await J.openTab(p, 'songs', '#songs-menu-btn'); await p.click('#songs-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await p.waitForSelector('#song-info-modal.on #si-find .af-q');
  await p.fill('#si-practice', 'https://drive.example.test/rehearsal-take-2.m4a');
  await p.fill('#si-find .af-q', 'saltwater shuffle tidewaters');
  await p.click('#si-find .af-go');
  await p.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 3, null, { timeout: 10000 });
  await p.locator('#si-find .af-result').nth(2).click();
  await p.waitForFunction(() => /SaltShuf/.test(document.getElementById('si-yt').value), null, { timeout: 10000 });
  assert.equal(await p.inputValue('#si-practice'), 'https://drive.example.test/rehearsal-take-2.m4a', 'the band\'s own reference stays');
  await p.fill('#si-title-edit', 'Saltwater Shuffle (Live)');
  await p.click('#si-save-btn');
  await waitForToast(p, (x) => x.text.startsWith('Saltwater Shuffle (Live) added'));
  const S4 = await lib(B, 'Saltwater Shuffle (Live)');
  assert.equal(S4.det.practice, 'https://drive.example.test/rehearsal-take-2.m4a');
  assert.match(S4.det.yt, /SaltShuf/);

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  const v = RECORD ? await p.video().path() : null;
  await pat.ctx.close();
  if (RECORD) cut(L, { pat: v }, R.cues, R.segs);
});
