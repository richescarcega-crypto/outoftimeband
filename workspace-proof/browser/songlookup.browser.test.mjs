// Browser story LOOK1 (CHECKLIST LOOK-1): one song lookup for Add New Song, Suggest a Song and the Songs library.
//
// Rich leads Sandline Revue (a fictional band) on a 390 px phone; Sam plays in it.
//   1. Add New Song → Find "walk like an egyptian bangles": three versions, each with its runtime and ▶ to preview. Rich
//      picks the official video (3:31). Title, artist, the length for setlists (3:24, the studio recording), BPM 103 and a
//      verified lyrics page fill in, each saying where it came from; "Video runs 3:31" is shown apart. Rich plays it at
//      112, so he types 112 before saving: his tempo is saved, the rest with their sources, the video runtime apart.
//   2. Sam suggests Manic Monday with the same lookup, corrects the length to their arrangement (3:10) and sends it with
//      no BPM typed by hand. On Rich's phone the suggestion shows the chosen recording and its details; Accept puts
//      them in Songs (Sam's 3:10, BPM, lyrics page, the recording as Practice) with no search and nothing retyped.
//   3. Songs ⋮ → Find missing details: three songs with blanks, from their saved recordings (no YouTube search). Clear
//      matches for blanks come ticked and are filled together; a value that differs from the band's stays theirs; two
//      studio versions are flagged to choose; a song nobody lists is flagged not found.
//   4. One song → Find missing details: Rich chooses the version, Fill, Save.
//
// Demo data only: every provider answer is a made-up stand-in in that provider's format (fixtures/lookup and the tables
// below); video ids, lengths, BPMs and lyrics addresses are demo values, not looked up. Screenshots are the phone preview.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube, MusicBrainz and GetSongBPM are answered by the test (page.route); no request leaves the machine;
//   - the YouTube and GetSongBPM keys are injected (addInitScript) as a build configures them; the MusicBrainz
//     one-request-a-second pace is the app's own;
//   - ▶ preview isn't followed to YouTube; screenshots hide the toast through page.evaluate;
//   - the band-start approval is off (composeBrowserRules default; proved in R24/UPG6).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs, seed } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Sandline Revue';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_LOOK_OUT || path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'song-lookup');
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'lookup');
const fx = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n + '.json'), 'utf8'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const shot = async (page, name) => {
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });   // shortcut (named above)
  await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') });
};

// ── The demo providers ──
const bangles = [{ name: 'The Bangles', artist: { name: 'The Bangles' } }];
const rel = (title, type, date) => ({ title, status: 'Official', date, 'release-group': { 'primary-type': type, 'secondary-types': [] } });
const rec = (id, title, ms, releases, extra) => Object.assign({ id, score: 100, title, length: ms, 'artist-credit': bangles, releases }, extra || {});
const MB_SEARCH = {
  'Walk Like an Egyptian': fx('mb-search'),
  'Manic Monday': { recordings: [rec('demo-rec-monday', 'Manic Monday', 184000, [rel('Different Light', 'Album', '1986-03-03')])] },
  'Hazy Shade of Winter': { recordings: [rec('demo-rec-hazy', 'Hazy Shade of Winter', 149000, [rel('Less Than Zero', 'Album', '1987-11-06')])] },
  'Eternal Flame': { recordings: [rec('demo-rec-flame', 'Eternal Flame', 238000, [rel('Everything', 'Album', '1988-10-18')])] },
  'Hero Takes a Fall': { recordings: [rec('demo-rec-hero-a', 'Hero Takes a Fall', 170000, [rel('All Over the Place', 'Album', '1984-05-01')]), rec('demo-rec-hero-s', 'Hero Takes a Fall', 224000, [rel('Hero Takes a Fall', 'Single', '1984-04-01')])] }
};
const MB_REC = { 'demo-rec-album': fx('mb-recording'), 'demo-rec-monday': { relations: [{ work: { id: 'demo-work-monday' } }] }, 'demo-rec-hazy': { relations: [{ work: { id: 'demo-work-hazy' } }] }, 'demo-rec-flame': { relations: [{ work: { id: 'demo-work-flame' } }] }, 'demo-rec-hero-a': { relations: [] }, 'demo-rec-hero-s': { relations: [] } };
const MB_WORK = { 'demo-work-egypt': fx('mb-work'), 'demo-work-monday': { relations: [{ type: 'lyrics', url: { resource: 'https://lyrics.example.test/the-bangles/manic-monday' } }] }, 'demo-work-hazy': { relations: [{ type: 'lyrics', url: { resource: 'https://lyrics.example.test/the-bangles/hazy-shade-of-winter' } }] }, 'demo-work-flame': { relations: [{ type: 'lyrics', url: { resource: 'https://lyrics.example.test/the-bangles/eternal-flame' } }] } };
const BPMS = { 'Walk Like an Egyptian': fx('bpm'), 'Manic Monday': { search: [{ title: 'Manic Monday', tempo: '128', uri: 'https://getsongbpm.com/song/manic-monday/demo2', artist: { name: 'The Bangles' } }] }, 'Hazy Shade of Winter': { search: [{ title: 'Hazy Shade of Winter', tempo: '132', uri: 'https://getsongbpm.com/song/hazy-shade-of-winter/demo4', artist: { name: 'The Bangles' } }] }, 'Eternal Flame': { search: [{ title: 'Eternal Flame', tempo: '79', uri: 'https://getsongbpm.com/song/eternal-flame/demo3', artist: { name: 'The Bangles' } }] } };
const ytItem = (id, title, channel) => ({ id: { videoId: id }, snippet: { title, channelTitle: channel, thumbnails: { medium: { url: 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' } } } });
const YT_SEARCH = { egyptian: fx('yt-search'), manic: { items: [ytItem('demoMonday1', 'The Bangles - Manic Monday (Official Video)', 'DemoBanglesVEVO'), ytItem('demoMonday2', 'Manic Monday', 'The Bangles - Topic'), ytItem('demoMonday3', 'Manic Monday (Live)', 'Demo Concert Archive')] } };
const YT_LEN = Object.assign(Object.fromEntries(fx('yt-videos').items.map((i) => [i.id, i.contentDetails.duration])), { demoMonday1: 'PT3M12S', demoMonday2: 'PT3M4S', demoMonday3: 'PT3M40S', demoFlame01: 'PT3M59S' });

const seen = { search: 0, audio: 0, videos: 0, mb: 0, bpm: 0 };
async function standIns(ctx) {
  await ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'demo-yt-key-0000000000'; window.OOT_BPM_KEY = 'demo-bpm-key-00000000'; });   // shortcut (named above)
  await ctx.route('https://www.googleapis.com/youtube/v3/**', (route) => {
    const u = new URL(route.request().url());
    // The official-audio search (LOOK-ORIGINAL), asked only when MusicBrainz has no single answer: none found here.
    if (u.pathname.endsWith('/search') && / official audio$/i.test(u.searchParams.get('q') || '')) { seen.audio++; return route.fulfill({ json: { items: [] } }); }
    if (u.pathname.endsWith('/search')) {
      seen.search++;
      assert.equal(u.searchParams.get('maxResults'), '3', 'three versions asked for');
      const q = (u.searchParams.get('q') || '').toLowerCase();
      return route.fulfill({ json: q.includes('manic') ? YT_SEARCH.manic : q.includes('egyptian') ? YT_SEARCH.egyptian : { items: [] } });
    }
    seen.videos++;
    const ids = (u.searchParams.get('id') || '').split(',');
    route.fulfill({ json: { items: ids.filter((id) => YT_LEN[id]).map((id) => ({ id, contentDetails: { duration: YT_LEN[id] } })) } });
  });
  await ctx.route('https://www.youtube.com/oembed**', (route) => route.fulfill({ json: { title: 'The Bangles - Eternal Flame (Official Video)', author_name: 'DemoBanglesVEVO' } }));
  await ctx.route('https://i.ytimg.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#3a2a55"/><circle cx="160" cy="90" r="34" fill="#fff" fill-opacity=".85"/><path d="M150 72l30 18-30 18z" fill="#3a2a55"/></svg>' }));
  await ctx.route('https://musicbrainz.org/ws/2/**', (route) => {
    seen.mb++;
    const u = new URL(route.request().url());
    const m = u.pathname.match(/\/ws\/2\/(recording|work)(?:\/([^/]+))?$/);
    if (m[1] === 'recording' && !m[2]) {
      const q = u.searchParams.get('query') || '';
      const k = Object.keys(MB_SEARCH).find((t) => q.toLowerCase().includes('"' + t.toLowerCase() + '"'));
      return route.fulfill({ json: k ? MB_SEARCH[k] : { recordings: [] } });
    }
    route.fulfill({ json: (m[1] === 'recording' ? MB_REC : MB_WORK)[m[2]] || { relations: [] } });
  });
  await ctx.route('https://api.getsong.co/**', (route) => {
    seen.bpm++;
    const look = new URL(route.request().url()).searchParams.get('lookup') || '';
    const k = Object.keys(BPMS).find((t) => look.toLowerCase().includes('song:' + t.toLowerCase()));
    route.fulfill({ json: k ? BPMS[k] : { search: { error: 'no result' } } });
  });
}
async function songsMenu(page, label) {
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: label }).first().click();
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', title); await page.waitForTimeout(400);
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().locator('.song-card-title').click();
  await page.waitForSelector('#song-info-modal.on .sd-add-setlist');
}
const closeSong = (page) => page.click('#song-info-modal button[aria-label="Close song details"]');
const rowText = async (page, scope, f) => flat(await page.locator(scope + ' .lk-row[data-f="' + f + '"]').innerText());
const song = async (B, title) => {
  // The phone writes Songs and the song's details as two writes: wait for both.
  for (let i = 0; ; i++) {
    const lib = Object.values(await listDocs(testEnv, `bands/${B}/library`)).find((s) => s.title === title);
    const det = lib ? ((await listDocs(testEnv, `bands/${B}/songdetails`))[String(lib.id)] || null) : null;
    if ((lib && det) || i >= 40) return { lib, det: det || {} };
    await new Promise((r) => setTimeout(r, 250));
  }
};

test('LOOK1 one song lookup: Add New Song (three versions, sources, video runtime apart, the band\'s tempo kept), Suggest a Song carried into Songs, Find missing details for many and for one', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LOOK-rich', [], null, PHONE);
  await standIns(rich.ctx);
  await J.startBand(rich, 'Rich Rivera', 'rich.look@example.test', BAND);
  const rp = rich.page;
  rp.on('dialog', (d) => d.dismiss().catch(() => {}));
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];

  // ── 1. Add New Song: three versions → the official video → details with their sources. ──
  await songsMenu(rp, 'Add New Song');
  await rp.waitForSelector('#song-info-modal.on #si-find .af-q');
  await rp.fill('#si-find .af-q', 'walk like an egyptian bangles');
  await rp.click('#si-find .af-go');
  await rp.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 3);
  await rp.waitForFunction(() => Array.from(document.querySelectorAll('#si-find .af-rlen')).every((s) => /^\d+:\d\d$/.test(s.textContent)), null, { timeout: 8000 });
  const versions = await rp.locator('#si-find .af-result').allInnerTexts();
  assert.deepEqual(versions.map(flat), ['The Bangles - Walk Like an Egyptian (Official Video) DemoBanglesVEVO 3:31', 'Walk Like an Egyptian The Bangles - Topic 3:24', 'The Bangles - Walk Like an Egyptian (Live 1986) Demo Concert Archive 4:02']);
  assert.equal(await rp.locator('#si-find .af-rlisten').count(), 3, 'each version has ▶ to preview it');
  await shot(rp, 'look-1-three-versions');
  await rp.locator('#si-find .af-result').first().click();
  await rp.waitForSelector('#si-find .lk-panel[data-state="done"]', { timeout: 20000 });
  assert.equal(await rp.inputValue('#si-title-edit'), 'Walk Like an Egyptian');
  assert.equal(await rp.inputValue('#si-artist-edit'), 'The Bangles');
  assert.equal(await rp.inputValue('#si-dur'), '3:24', 'the length for setlists is the studio recording\'s');
  assert.equal(await rp.inputValue('#si-bpm'), '103');
  assert.equal(await rp.inputValue('#si-lyrics'), 'https://genius.com/The-bangles-walk-like-an-egyptian-lyrics');
  assert.match(flat(await rp.innerText('#si-find .lk-runtime')), /^▶ Video runs 3:31 on YouTube · kept apart from the length for setlists/);
  assert.match(await rowText(rp, '#si-find', 'dur'), /^Length for setlists 3:24 Filled · from MusicBrainz$/);
  assert.match(await rowText(rp, '#si-find', 'bpm'), /^BPM 103 Filled · from GetSongBPM$/);
  assert.match(await rowText(rp, '#si-find', 'lyrics'), /^Lyrics page genius\.com ↗ Filled · from MusicBrainz$/);
  assert.equal(await rp.getAttribute('#si-find .lk-row[data-f="dur"] .lk-src', 'href'), 'https://musicbrainz.org/recording/demo-rec-album', 'the source opens the exact record');
  assert.match(flat(await rp.innerText('#si-dur-note')), /^Video runs 3:31 · the length for setlists is the studio recording's 3:24/);
  assert.match(flat(await rp.innerText('#si-find .lk-credit')), /Tempo data from GetSongBPM\. Song facts from MusicBrainz\./, 'GetSongBPM\'s required credit link');
  await shot(rp, 'look-2-details-with-sources');
  // Out of Time plays it faster: Rich's own tempo.
  await rp.fill('#si-bpm', '112');
  await rp.click('#si-save-btn');
  await waitForToast(rp, (t) => t.text === 'Walk Like An Egyptian added · 3:24');
  let S1 = await song(B, 'Walk Like An Egyptian');   // Songs capitalises each word of a title (as always)
  assert.deepEqual([S1.lib.artist, S1.lib.dur, S1.lib.bpm], ['The Bangles', '3:24', 112]);
  assert.deepEqual([S1.det.yt, S1.det.lyrics, S1.det.ytLen], ['https://www.youtube.com/watch?v=demoEgypt01', 'https://genius.com/The-bangles-walk-like-an-egyptian-lyrics', '3:31']);
  assert.deepEqual(S1.det.sources, { title: 'MusicBrainz', artist: 'MusicBrainz', dur: 'MusicBrainz', lyrics: 'MusicBrainz' }, 'Rich\'s 112 is his own, so it carries no source');

  // ── 2. Sam suggests Manic Monday with the same lookup and corrects the length; Rich sees it and accepts. ──
  const link = await J.inviteLink(rp);
  const sam = await J.phone('LOOK-sam', [], null, PHONE);
  await standIns(sam.ctx);
  await J.join(sam, link, 'Sam Okafor', 'sam.look@example.test', BAND);
  const sp = sam.page;
  await songsMenu(sp, 'Song suggestions');
  await sp.click('#oot-sugg .sg-new');
  await sp.fill('#oot-sugg .sg-find', 'manic monday bangles');
  await sp.click('#oot-sugg .sg-find-go');
  await sp.waitForFunction(() => document.querySelectorAll('#oot-sugg .sg-result').length === 3 && document.querySelectorAll('#oot-sugg .af-rlen').length === 3, null, { timeout: 8000 });
  assert.equal(await sp.locator('#oot-sugg .sg-rlisten').count(), 3, '▶ on each version');
  await sp.locator('#oot-sugg .sg-result').nth(1).click();   // the Topic upload, 3:04
  await sp.waitForSelector('#oot-sugg .lk-panel[data-state="done"]', { timeout: 20000 });
  assert.deepEqual(await Promise.all(['.sg-title', '.sg-artist', '.sg-dur', '.sg-bpm', '.sg-lyrics'].map((c) => sp.inputValue('#oot-sugg ' + c))),
    ['Manic Monday', 'The Bangles', '3:04', '128', 'https://lyrics.example.test/the-bangles/manic-monday'], 'filled before sending');
  await shot(sp, 'look-3-suggest-filled');
  await sp.fill('#oot-sugg .sg-dur', '3:10');   // their arrangement runs a little longer
  await sp.fill('#oot-sugg .sg-note', 'Our ending runs a bit long');
  await sp.click('#oot-sugg .sg-save');
  await waitForToast(sp, (t) => /^Suggested/.test(t.text));
  // Rich reviews: the same recording and its details, nothing to look up.
  const before = { ...seen };
  await songsMenu(rp, 'Song suggestions');
  const row = rp.locator('#oot-sugg .sg-row', { hasText: 'Manic Monday' });
  await row.waitFor();
  assert.equal(flat(await row.locator('.sg-rec').innerText()), '▶ Manic Monday · The Bangles - Topic', 'the recording Sam chose');
  assert.equal(flat(await row.locator('.sg-details').innerText()), '3:10 for setlists · 128 BPM (GetSongBPM) · Lyrics ↗ · video runs 3:04', 'Sam\'s 3:10 (no source: it\'s theirs), the found BPM and lyrics, the video apart');
  await shot(rp, 'look-4-review-suggestion');
  await row.locator('.sg-accept').click();
  await rp.waitForSelector('#song-info-modal.on .sd-add-setlist', { timeout: 10000 });
  const S2 = await song(B, 'Manic Monday');
  assert.deepEqual([S2.lib.artist, S2.lib.dur, S2.lib.bpm], ['The Bangles', '3:10', 128]);
  assert.deepEqual([S2.det.yt, S2.det.practice, S2.det.lyrics, S2.det.ytLen, S2.det.dur, S2.det.bpm], ['https://www.youtube.com/watch?v=demoMonday2', 'https://www.youtube.com/watch?v=demoMonday2', 'https://lyrics.example.test/the-bangles/manic-monday', '3:04', '3:10', 128]);
  assert.deepEqual(S2.det.sources, { title: 'MusicBrainz', artist: 'MusicBrainz', bpm: 'GetSongBPM', lyrics: 'MusicBrainz' });
  assert.match(flat(await rp.innerText('#song-info-modal .sd-facts')), /BPM 128 .*LENGTH 3:10/, 'Song details show them at once');
  assert.deepEqual([seen.search - before.search, seen.mb - before.mb, seen.bpm - before.bpm], [0, 0, 0], 'nobody searched again');
  await closeSong(rp);

  // The accepted song is immediately visible in Songs, its minutes/seconds are on the title line, and search has
  // explicit Search and Cancel controls (Cancel restores the full list and dismisses the keyboard/search state).
  const acceptedRow = rp.locator('#library-list .song-lib-card', { hasText: 'Manic Monday' }).first();
  await acceptedRow.waitFor();
  assert.equal(flat(await acceptedRow.locator('.song-card-title-row').innerText()), 'Manic Monday 3:10');
  assert.equal(await rp.innerText('#song-search-go'), 'Search');
  await rp.fill('#song-search', 'manic');
  assert.equal(await rp.locator('#song-search-cancel').isVisible(), true);
  await rp.click('#song-search-go');
  assert.equal(await rp.locator('#library-list .song-lib-card').count(), 1);
  await rp.click('#song-search-cancel');
  assert.equal(await rp.inputValue('#song-search'), '');
  assert.ok(await rp.locator('#library-list .song-lib-card').count() >= 2, 'Cancel ends the search and restores Songs');

  // A provider finding nothing must not contradict values already saved on the song.
  const savedMondaySearch = MB_SEARCH['Manic Monday'];
  const savedMondayBpm = BPMS['Manic Monday'];
  MB_SEARCH['Manic Monday'] = { recordings: [] };
  BPMS['Manic Monday'] = { search: { error: 'no result' } };
  await openSong(rp, 'Manic Monday');
  await rp.fill('#si-yt', '');
  await rp.click('#song-info-modal .sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]', { timeout: 20000 });
  assert.match(await rowText(rp, '#si-lkone', 'dur'), /Length for setlists 3:10 Already saved · the lookup did not find a different value, so this is kept/);
  assert.match(await rowText(rp, '#si-lkone', 'bpm'), /BPM 128 Already saved · the lookup did not find a different value, so this is kept/);
  await closeSong(rp);
  MB_SEARCH['Manic Monday'] = savedMondaySearch;
  BPMS['Manic Monday'] = savedMondayBpm;

  // A title-and-artist-only suggestion is still accepted immediately, then its blank length, BPM and lyrics are
  // completed automatically. Existing suggestion values above were not searched again; only blanks are eligible.
  const oldSamSheet = sp.locator('#oot-sugg .sg-close'); if(await oldSamSheet.count()) await oldSamSheet.click();
  await songsMenu(sp, 'Song suggestions');
  await sp.click('#oot-sugg .sg-new');
  await sp.fill('#oot-sugg .sg-title', 'Hazy Shade of Winter');
  await sp.fill('#oot-sugg .sg-artist', 'The Bangles');
  await sp.click('#oot-sugg .sg-save');
  await waitForToast(sp, (t) => /^Suggested/.test(t.text));
  const beforeBlankAccept = { ...seen };
  await songsMenu(rp, 'Song suggestions');
  const hazySuggestion = rp.locator('#oot-sugg .sg-row', { hasText: 'Hazy Shade of Winter' });
  await hazySuggestion.waitFor();
  await hazySuggestion.locator('.sg-accept').click();
  await rp.waitForSelector('#song-info-modal.on .sd-add-setlist');
  const SHazy = await song(B, 'Hazy Shade of Winter');
  assert.deepEqual([SHazy.lib.dur, SHazy.lib.bpm, SHazy.det.lyrics], ['2:29', 132, 'https://lyrics.example.test/the-bangles/hazy-shade-of-winter']);
  assert.deepEqual(SHazy.det.sources, { dur: 'MusicBrainz', bpm: 'GetSongBPM', lyrics: 'MusicBrainz' });
  await rp.waitForFunction(() => document.getElementById('si-dur').value === '2:29' && document.getElementById('si-bpm').value === '132' && /hazy-shade-of-winter/.test(document.getElementById('si-lyrics').value), null, { timeout: 10000 });
  assert.equal(seen.search - beforeBlankAccept.search, 0, 'accepting did not search YouTube');
  assert.ok(seen.mb > beforeBlankAccept.mb && seen.bpm > beforeBlankAccept.bpm, 'accepting looked up the blank song facts');
  await closeSong(rp);
  await rp.fill('#song-search', '');
  const hazySongRow = rp.locator('#library-list .song-lib-card', { hasText: 'Hazy Shade of Winter' }).first();
  await hazySongRow.waitFor();
  assert.equal(flat(await hazySongRow.locator('.song-card-title-row').innerText()), 'Hazy Shade of Winter 2:29');

  // ── 3. Three songs with blanks; Songs ⋮ → Find missing details. ──
  await songsMenu(rp, 'Add New Song');
  await rp.fill('#si-title-edit', 'Eternal Flame'); await rp.fill('#si-artist-edit', 'The Bangles');
  await rp.fill('#si-yt', 'https://www.youtube.com/watch?v=demoFlame01');
  await rp.waitForFunction(() => document.getElementById('si-dur').value === '3:59', null, { timeout: 8000 });
  await rp.click('#si-save-btn');
  await waitForToast(rp, (t) => t.text === 'Eternal Flame added · 3:59');
  await songsMenu(rp, 'Add New Song');
  await rp.fill('#si-title-edit', 'Hero Takes a Fall'); await rp.fill('#si-artist-edit', 'The Bangles');
  await rp.click('#si-save-btn');
  await waitForToast(rp, (t) => t.text === 'Hero Takes A Fall added');
  await songsMenu(rp, 'Add New Song');
  await rp.fill('#si-title-edit', 'Paper Moon Waltz');
  await rp.click('#si-save-btn');
  await waitForToast(rp, (t) => t.text === 'Paper Moon Waltz added');
  const searches = seen.search;
  await J.openTab(rp, 'songs', '#songs-menu-btn');
  await rp.click('#songs-menu-btn');
  assert.match(flat(await rp.locator('.songs-sheet-btn.ss-findmissing').innerText()), /Find missing details 3 songs have a blank/);
  await rp.click('.songs-sheet-btn.ss-findmissing');
  await rp.waitForSelector('#oot-bulk .bk-go');
  assert.match(flat(await rp.innerText('#oot-bulk .bk-intro')), /^3 songs have blanks .*Starts from each song's saved recording; 2 without one are looked up by title and artist\. YouTube isn't searched\. Only blanks are filled\. What the band already has is kept\. Nothing changes until you tap Fill\./);
  await shot(rp, 'look-5-bulk-start');
  await rp.click('#oot-bulk .bk-go');
  await rp.waitForSelector('#oot-bulk .bk-fill', { timeout: 60000 });
  assert.equal(seen.search, searches, 'no YouTube search in bulk');
  const card = (t) => rp.locator('#oot-bulk .bk-song', { hasText: t });
  assert.equal(await card('Eternal Flame').getAttribute('data-flag'), 'clear');
  assert.equal(await card('Hero Takes A Fall').getAttribute('data-flag'), 'choose');
  assert.equal(await card('Paper Moon Waltz').getAttribute('data-flag'), 'none');
  assert.deepEqual(await card('Eternal Flame').locator('.lk-row').evaluateAll((els) => els.map((e) => e.dataset.f + ':' + e.dataset.act + ':' + !!(e.querySelector('input:checked')))),
    ['dur:replace?:false', 'bpm:fill:true', 'lyrics:fill:true'], 'blanks ticked; the band\'s 3:59 kept unless ticked');
  assert.match(flat(await card('Eternal Flame').locator('.lk-row[data-f="dur"]').innerText()), /Yours: 3:59 \(kept\) MusicBrainz has 3:58 for the recording Replace with 3:58/);
  assert.match(flat(await card('Hero Takes A Fall').innerText()), /More than one studio version — which one does the band play\? 2:50 · All Over the Place \(album, 1984\) 3:44 · Hero Takes a Fall \(single, 1984\).*Not found: BPM \(Left blank until the version is chosen\), Lyrics page/);
  assert.match(flat(await card('Paper Moon Waltz').innerText()), /Not found: .*Length for setlists/);
  assert.equal(flat(await rp.innerText('#oot-bulk .bk-fill')), 'Fill 2 ticked details');
  await shot(rp, 'look-6-bulk-review');
  await rp.click('#oot-bulk .bk-fill');
  await waitForToast(rp, (t) => t.text === 'Filled 2 details in 1 song');
  await rp.waitForFunction(() => !document.getElementById('oot-bulk'));
  let S3 = await song(B, 'Eternal Flame');
  for (let i = 0; i < 20 && !S3.det.lyrics; i++) { await rp.waitForTimeout(250); S3 = await song(B, 'Eternal Flame'); }
  assert.deepEqual([S3.lib.dur, S3.lib.bpm, S3.det.bpm, S3.det.lyrics, S3.det.ytLen], ['3:59', 79, 79, 'https://lyrics.example.test/the-bangles/eternal-flame', '3:59']);
  assert.equal(S3.det.sources.bpm, 'GetSongBPM'); assert.equal(S3.det.sources.lyrics, 'MusicBrainz');

  // ── 4. One song: Find missing details → choose the version → Fill → Save. ──
  await openSong(rp, 'Hero Takes A Fall');
  await rp.click('#song-info-modal .sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]', { timeout: 20000 });
  assert.equal(flat(await rp.innerText('#si-lkone .lk-fill')), 'Nothing ticked');
  await rp.locator('#si-lkone .lk-opt', { hasText: '3:44' }).click();
  await shot(rp, 'look-7-one-song-choose');
  await rp.click('#si-lkone .lk-fill');
  assert.equal(await rp.inputValue('#si-dur'), '3:44');
  await rp.click('#si-save-btn');
  let S4 = await song(B, 'Hero Takes A Fall');
  for (let i = 0; i < 60 && (S4.lib?.dur !== '3:44' || !S4.det?.sources); i++) { await rp.waitForTimeout(250); S4 = await song(B, 'Hero Takes A Fall'); }
  assert.equal(S4.lib?.dur, '3:44'); assert.equal(S4.det?.sources?.dur, 'MusicBrainz');

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ story: 'LOOK1', demoData: true, requests: seen, screenshots: fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).sort() }, null, 1) + '\n');
  await rich.ctx.close(); await sam.ctx.close();
});

test('LOOK2 one tap scans beyond 25 songs despite an active search, with exact totals and safe bulk saving', { timeout: 100000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LOOK2-rich', [], null, PHONE);
  await standIns(rich.ctx);
  const searches = seen.search;
  await J.startBand(rich, 'Rich Rivera', 'rich.look2@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const root = 'bands/' + B;
  const songDoc = (id, title, extra = {}) => ({ id, title, artist: 'The Bangles', ...extra });
  // Seed fictional library rows to reach the old cap without 25 identical UI setup steps.
  await seed(testEnv, [
    ...Array.from({ length: 25 }, (_, i) => [root + '/library/blank-' + i, songDoc('blank-' + i, 'Batch Song ' + (i + 1))]),
    [root + '/library/last', songDoc('last', 'Walk Like an Egyptian')],
    [root + '/library/timed', songDoc('timed', 'Festival Medley', { dur: '61:02', bpm: 120, lyrics: 'https://lyrics.example.test/medley' })]
  ]);
  const p = rich.page;
  await J.openTab(p, 'songs', '#song-search');
  await p.waitForFunction(() => document.getElementById('lib-count').textContent === '27 songs · 61:02 known · 26 untimed');
  await p.fill('#song-search', 'Festival Medley');
  assert.equal(await p.innerText('#lib-count'), '1 song · 61:02');
  await p.click('#songs-find-missing');
  await p.waitForSelector('#oot-bulk .bk-fill:not([disabled])', { timeout: 65000 });
  assert.match(await p.innerText('#oot-bulk .bk-prog'), /^Checked 26 of 26 songs\./);
  assert.equal(seen.search, searches, 'the whole-library scan does not search YouTube');
  const last = p.locator('#oot-bulk .bk-song', { hasText: 'Walk Like an Egyptian' });
  assert.equal(await last.locator('[data-f="dur"] .bk-tick').isChecked(), true, 'the last song was checked');
  // A separate test write stands in for a bandmate saving a duration before Rich presses Fill.
  await seed(testEnv, [[root + '/songdetails/last', { dur: '4:51' }]]);
  await p.click('#oot-bulk .bk-fill');
  await waitForToast(p, (t) => /1 skipped because the song changed/.test(t.text));
  const updated = await song(B, 'Walk Like an Egyptian');
  assert.equal(updated.det.dur, '4:51');
  assert.ok(updated.lib.bpm > 0 && updated.det.lyrics, 'the other matched blanks still save');
  await p.click('#song-search-cancel');
  await p.waitForFunction(() => document.getElementById('lib-count').textContent === '27 songs · 65:53 known · 25 untimed');
  await rich.ctx.close();
});

// LYR1 (LYR-FIND, Rich Dec 6): "Find lyrics" in Song details opened a web search, and a page opened in the browser can't
// hand its address back, so Lyrics stayed blank. Now, for a song with a blank Lyrics link, it looks for a page linked to
// this song (MusicBrainz; Genius through Wikidata): one page fills Lyrics (Save keeps it), several are offered with Use
// this link, none offers a web search and says how to paste a link. Sam (a musician) opens the saved page from his phone.
// Shortcuts (as above): MusicBrainz, Wikidata and the lyrics sites are local stand-ins in their formats; the invitation
// link is handed between phones; what was saved is read from the emulator as well as on screen.
test('LYR1 Find lyrics on an existing song: one linked page fills Lyrics, several offer Use this link, none offers a web search; saved, reopened, and opened on a bandmate\'s phone', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  MB_WORK['demo-work-monday'].relations.push({ type: 'wikidata', url: { resource: 'https://www.wikidata.org/wiki/Q999002' } });
  const WIKI = { Q999002: { claims: { P6218: [{ mainsnak: { datavalue: { value: 'The-bangles-manic-monday-lyrics' } } }] } } };
  const lyricsHosts = async (ctx) => {
    await ctx.route('https://www.wikidata.org/w/api.php**', (route) => { const q = new URL(route.request().url()).searchParams.get('ids'); route.fulfill({ json: { entities: { [q]: WIKI[q] || {} } } }); });
    await ctx.route(/^https:\/\/(lyrics\.example\.test|genius\.com)\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>lyrics (stand-in)</title>' }));
  };
  const rich = await J.phone('LYR-rich', [], null, PHONE), sam = await J.phone('LYR-sam', [], null, PHONE);
  await standIns(rich.ctx); await lyricsHosts(rich.ctx); await standIns(sam.ctx); await lyricsHosts(sam.ctx);
  await J.startBand(rich, 'Rich Rivera', 'rich.lyr@example.test', BAND);
  const rp = rich.page; rp.on('dialog', (d) => d.dismiss().catch(() => {}));
  await J.join(sam, await J.inviteLink(rp), 'Sam Okafor', 'sam.lyr@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  // Three songs typed in, no lyrics link.
  for (const [t, a] of [['Eternal Flame', 'The Bangles'], ['Manic Monday', 'The Bangles'], ['Paper Moon Waltz', '']]) {
    await songsMenu(rp, 'Add New Song');
    await rp.fill('#si-title-edit', t); if (a) await rp.fill('#si-artist-edit', a);
    await rp.click('#si-save-btn');
    await waitForToast(rp, (x) => x.text.startsWith(t + ' added'));
  }
  const lyricsOf = async (title) => { for (let i = 0; i < 40; i++) { const s = await song(B, title); if (s.det.lyrics) return s.det.lyrics; await rp.waitForTimeout(250); } return ''; };

  // One linked page: Find lyrics fills Lyrics; Save keeps it; reopened, Lyrics opens it.
  await openSong(rp, 'Eternal Flame');
  assert.equal(flat(await rp.innerText('#song-info-modal .sd-lyrics')), '♪ Find lyrics');
  const popups = []; rich.ctx.on('page', (p) => popups.push(p));
  await rp.click('#song-info-modal .sd-lyrics');
  await rp.waitForFunction(() => document.getElementById('si-lyrics').value === 'https://lyrics.example.test/the-bangles/eternal-flame', null, { timeout: 15000 });
  assert.equal(popups.length, 0, 'no web search opened');
  assert.match(flat(await rp.innerText('#si-lyrfind')), /lyrics\.example\.test Linked to this song in MusicBrainz · filled in Lyrics below · tap Save to keep it/);
  await rp.click('#si-save-btn');
  assert.equal(await lyricsOf('Eternal Flame'), 'https://lyrics.example.test/the-bangles/eternal-flame', 'saved');
  await rp.waitForTimeout(800);
  if (await rp.locator('#song-info-modal.on').count()) await closeSong(rp);
  await openSong(rp, 'Eternal Flame');
  assert.equal(flat(await rp.innerText('#song-info-modal .sd-lyrics')), '♪ Lyrics', 'reopened: the link is there');
  assert.equal(await rp.inputValue('#si-lyrics'), 'https://lyrics.example.test/the-bangles/eternal-flame');
  await closeSong(rp);

  // Several linked pages: Use this link beside the right one.
  await openSong(rp, 'Manic Monday');
  await rp.click('#song-info-modal .sd-lyrics');
  await rp.waitForSelector('#si-lyrfind .lyr-use', { timeout: 15000 });
  assert.match(flat(await rp.innerText('#si-lyrfind')), /2 lyrics pages are linked to this song\. Tap Use this link beside the right one\./);
  assert.equal(await rp.inputValue('#si-lyrics'), '', 'nothing filled until one is chosen');
  await rp.locator('#si-lyrfind .lk-lyr-opt', { hasText: 'genius.com' }).locator('.lyr-use').click();
  assert.equal(await rp.inputValue('#si-lyrics'), 'https://genius.com/The-bangles-manic-monday-lyrics');
  await rp.click('#si-save-btn');
  assert.equal(await lyricsOf('Manic Monday'), 'https://genius.com/The-bangles-manic-monday-lyrics');
  await rp.waitForTimeout(800);
  if (await rp.locator('#song-info-modal.on').count()) await closeSong(rp);

  // None: said so, with a web search and how to paste a link; nothing filled.
  await openSong(rp, 'Paper Moon Waltz');
  await rp.click('#song-info-modal .sd-lyrics');
  await rp.waitForSelector('#si-lyrfind .lyr-web', { timeout: 15000 });
  assert.match(flat(await rp.innerText('#si-lyrfind')), /No lyrics page is linked to this song.*Search the web for lyrics Found the page yourself\? Copy its address from the browser, come back and paste it into Lyrics below, then Save\./);
  assert.equal(await rp.inputValue('#si-lyrics'), '');
  await closeSong(rp);

  // A manually saved link survives a lookup, and its saved recording supplies the
  // row image even when Apple's artwork search (a local stand-in) has no cover.
  await rich.ctx.route('https://itunes.apple.com/**', route => route.fulfill({ json: { results: [] } }));
  await openSong(rp, 'Paper Moon Waltz');
  await rp.fill('#si-yt', 'https://www.youtube.com/watch?v=demoFlame01');
  await rp.click('#si-save-btn');
  const thumb = rp.locator('#library-list .song-lib-card', { hasText: 'Paper Moon Waltz' }).locator('.song-video-thumb');
  await thumb.waitFor({ state: 'visible' });
  await rp.waitForFunction(() => document.querySelector('#library-list .song-video-thumb')?.naturalWidth > 0);
  const coverBefore = await thumb.getAttribute('src');
  assert.match(coverBefore, /demoFlame01/);
  await openSong(rp, 'Paper Moon Waltz');
  await rp.fill('#si-lyrics', 'https://lyrics.example.test/paper-moon-waltz');
  await rp.click('#si-save-btn');
  await thumb.waitFor({ state: 'visible' });
  assert.equal(await thumb.getAttribute('src'), coverBefore);
  await openSong(rp, 'Paper Moon Waltz');
  await rp.click('#song-info-modal .sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]');
  assert.equal(await rp.locator('#si-lkone [data-f="lyrics"] .lk-v').innerText(), 'Already linked');
  assert.equal(await rp.inputValue('#si-lyrics'), 'https://lyrics.example.test/paper-moon-waltz');
  await closeSong(rp);

  // Sam's phone: Eternal Flame's Lyrics opens the saved page.
  const sp = sam.page;
  await openSong(sp, 'Eternal Flame');
  assert.equal(flat(await sp.innerText('#song-info-modal .sd-lyrics')), '♪ Lyrics');
  const [pop] = await Promise.all([sam.ctx.waitForEvent('page', { timeout: 8000 }), sp.click('#song-info-modal .sd-lyrics')]);
  await pop.waitForLoadState('domcontentloaded').catch(() => {});
  assert.equal(pop.url(), 'https://lyrics.example.test/the-bangles/eternal-flame');
  await pop.close();
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  await rich.ctx.close(); await sam.ctx.close();
});
