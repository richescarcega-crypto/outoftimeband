// Browser story LOOK1 (CHECKLIST LOOK-1): one song lookup for Add new song, Suggest a Song and the Songs library.
//
// Rich leads Sandline Revue (a fictional band) on a 390 px phone; Sam plays in it.
//   1. Add new song → Find "walk like an egyptian bangles": three versions, each with its runtime and ▶ to preview. Rich
//      picks the official video (3:31). Title, artist, the length (3:24, the studio recording), BPM 103 and a
//      verified lyrics page fill in, each saying where it came from; "Video runs 3:31" is shown apart. Rich plays it at
//      112, so he types 112 before saving: his tempo is saved, the rest with their sources, the video runtime apart.
//   2. Sam suggests Manic Monday with the same lookup, corrects the length to their arrangement (3:10) and sends it with
//      no BPM typed by hand. On Rich's phone the suggestion shows the chosen recording and its details; Accept puts
//      them in Songs (Sam's 3:10, BPM, lyrics page, the recording as Practice) with no search and nothing retyped.
//   3. Songs ⋮ → Find missing details: three songs with blanks, from their saved recordings (no YouTube search). Clear
//      matches for blanks are saved as each song is checked (BULK-SAVE-AS-YOU-GO); a value that differs from the band's
//      stays theirs; two studio versions are flagged to choose; a song nobody lists is flagged not found.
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
import { configureHarness, pageErrors, waitForToast, toasts } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { songMenu } from './journeys.mjs';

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
  'Eternal Flame': { recordings: [rec('demo-rec-flame', 'Eternal Flame', 230000, [rel('Everything', 'Album', '1988-10-18')])] },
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
      return route.fulfill({ json: q.includes('manic') ? YT_SEARCH.manic : q.includes('egyptian') ? YT_SEARCH.egyptian : q.includes('basement demo') ? { items: [ytItem('demoNobody1', 'Harbor Nobody - Basement Demo Tape', 'Harbor Nobody')] } : { items: [] } });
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
  await page.waitForSelector('#song-info-modal.on button[aria-label="Close song details"]');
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

test('LOOK1 one song lookup: Add new song (three versions, sources, video runtime apart, the band\'s tempo kept), Suggest a Song carried into Songs, Find missing details for many and for one', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LOOK-rich', [], null, PHONE);
  await standIns(rich.ctx);
  await J.startBand(rich, 'Rich Rivera', 'rich.look@example.test', BAND);
  const rp = rich.page;
  rp.on('dialog', (d) => d.dismiss().catch(() => {}));
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];

  // ── 1. Add new song: three versions → the official video → details with their sources. ──
  await songsMenu(rp, 'Add new song');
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
  assert.equal(await rp.inputValue('#si-dur'), '3:24', 'the length is the studio recording\'s');
  assert.equal(await rp.inputValue('#si-bpm'), '103');
  assert.equal(await rp.inputValue('#si-lyrics'), 'https://genius.com/The-bangles-walk-like-an-egyptian-lyrics');
  assert.match(flat(await rp.innerText('#si-find .lk-runtime')), /^▶ Video runs 3:31 on YouTube · not used as the length \(videos can add intros\)$/);
  // FOUND-REPORT: a card per field (Length, BPM, Lyrics first), the status chip beside the field's name.
  assert.match(await rowText(rp, '#si-find', 'dur'), /^Length ✓ Added 3:24 from MusicBrainz ▶ Video runs 3:31 on YouTube/);
  assert.match(await rowText(rp, '#si-find', 'bpm'), /^BPM ✓ Added 103 from GetSongBPM · the record's tempo; your band's own wins$/);
  assert.match(await rowText(rp, '#si-find', 'lyrics'), /^Lyrics ✓ Added genius\.com ↗ from MusicBrainz$/);
  assert.deepEqual(await rp.locator('#si-find .lk-row').evaluateAll((els) => els.map((e) => e.dataset.f)), ['dur', 'bpm', 'lyrics', 'title', 'artist']);
  assert.equal(await rp.getAttribute('#si-find .lk-row[data-f="dur"] .lk-src', 'href'), 'https://musicbrainz.org/recording/demo-rec-album', 'the source opens the exact record');
  assert.match(flat(await rp.innerText('#si-dur-note')), /^Video runs 3:31 · the length is the studio recording's 3:24/);
  assert.equal(flat(await rp.innerText('#si-find .lk-credit')), 'Found with MusicBrainz, YouTube and GetSongBPM.', 'each source credited (GetSongBPM\'s credit link is required)');
  assert.match(flat(await rp.innerText('#si-find .lk-head')), /^Found it 🙂 filled in below · nothing is saved until you tap Save$/, 'Add Song: nothing to save yet, and it says so');
  await shot(rp, 'look-2-details-with-sources');
  // Out of Time plays it faster: Rich's own tempo.
  await rp.fill('#si-bpm', '112');
  await rp.click('#si-save-btn');
  await waitForToast(rp, (t) => t.text === 'Walk Like an Egyptian added · 3:24');
  let S1 = await song(B, 'Walk Like an Egyptian');   // title case keeps small words as found (CAPS-APOS)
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
  assert.equal(flat(await row.locator('.sg-details').innerText()), 'Length 3:10 · 128 BPM (GetSongBPM) · Lyrics ↗ · video runs 3:04', 'Sam\'s 3:10 (no source: it\'s theirs), the found BPM and lyrics, the video apart');
  await shot(rp, 'look-4-review-suggestion');
  await row.locator('.sg-accept').click();
  await rp.waitForSelector('#song-info-modal.on button[aria-label="Close song details"]', { timeout: 10000 });
  const S2 = await song(B, 'Manic Monday');
  assert.deepEqual([S2.lib.artist, S2.lib.dur, S2.lib.bpm], ['The Bangles', '3:10', 128]);
  assert.deepEqual([S2.det.yt, S2.det.practice || '', S2.det.lyrics, S2.det.ytLen, S2.det.dur, S2.det.bpm], ['https://www.youtube.com/watch?v=demoMonday2', '', 'https://lyrics.example.test/the-bangles/manic-monday', '3:04', '3:10', 128]);
  assert.deepEqual(S2.det.sources, { title: 'MusicBrainz', artist: 'MusicBrainz', bpm: 'GetSongBPM', lyrics: 'MusicBrainz' });
  assert.deepEqual([await rp.inputValue('#si-bpm'), await rp.inputValue('#si-dur')], ['128', '3:10'], 'Song details show them at once');   // SONG-EDITOR-ONE: the values show once, in the fields (no read-only summary above them).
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
  // Every detail is filled, so the song's own Find missing details is hidden (STILL-MISSING); emptying a field shows it.
  await songMenu(rp);
  assert.equal(await rp.locator('.song-menu .sd-findmissing').count(), 0, 'nothing blank: no Find missing details');
  await rp.click('.song-menu .songs-sheet-x');
  await rp.fill('#si-yt', '');
  await rp.fill('#si-lyrics', '');
  await songMenu(rp, '.sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]', { timeout: 20000 });
  assert.match(await rowText(rp, '#si-lkone', 'dur'), /^Length – Not found Yours 3:10 No studio recording of this song found in MusicBrainz · yours is kept$/);
  assert.match(await rowText(rp, '#si-lkone', 'bpm'), /^BPM – Not found Yours 128 .* · yours is kept$/);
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
  await rp.waitForSelector('#song-info-modal.on button[aria-label="Close song details"]');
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
  await songsMenu(rp, 'Add new song');
  await rp.fill('#si-title-edit', 'Eternal Flame'); await rp.fill('#si-artist-edit', 'The Bangles');
  await rp.fill('#si-yt', 'https://www.youtube.com/watch?v=demoFlame01');
  await rp.waitForFunction(() => document.getElementById('si-dur').value === '3:59', null, { timeout: 8000 });
  await rp.click('#si-save-btn');
  await waitForToast(rp, (t) => t.text === 'Eternal Flame added · 3:59');
  await songsMenu(rp, 'Add new song');
  await rp.fill('#si-title-edit', 'Hero Takes a Fall'); await rp.fill('#si-artist-edit', 'The Bangles');
  await rp.click('#si-save-btn');
  await waitForToast(rp, (t) => t.text === 'Hero Takes a Fall added');
  await songsMenu(rp, 'Add new song');
  await rp.fill('#si-title-edit', 'Paper Moon Waltz');
  await rp.click('#si-save-btn');
  await waitForToast(rp, (t) => t.text === 'Paper Moon Waltz added');
  const searches = seen.search;
  await J.openTab(rp, 'songs', '#songs-menu-btn');
  await rp.click('#songs-menu-btn');
  assert.match(flat(await rp.locator('.songs-sheet-btn.ss-findmissing').innerText()), /Find missing details 3 songs have a blank/);
  await rp.click('.songs-sheet-btn.ss-findmissing');
  await rp.waitForSelector('#oot-bulk .bk-go');
  assert.match(flat(await rp.innerText('#oot-bulk .bk-intro')), /^3 songs have blanks .*Starts from each song's saved recording; 2 without one are looked up by title and artist\. YouTube isn't searched\. Only blanks are filled\. What the band already has is kept\. Each clear match is saved as soon as its song is checked, so if the check stops, what it found is kept\./);
  await shot(rp, 'look-5-bulk-start');
  await rp.click('#oot-bulk .bk-go');
  await rp.waitForSelector('#oot-bulk .bk-still', { timeout: 60000 });
  assert.equal(seen.search, searches, 'no YouTube search in bulk');
  assert.match(flat(await rp.innerText('#oot-bulk .bk-prog')), /^Checked 3 of 3 songs\. Saved 2 details in 1 song\. Nothing more selected\.$/);
  const card = (t) => rp.locator('#oot-bulk .bk-song', { hasText: t });
  assert.equal(await card('Eternal Flame').getAttribute('data-flag'), 'review', 'its blanks are saved; only the band\'s own 3:59 is left to decide');
  assert.equal(await card('Hero Takes a Fall').getAttribute('data-flag'), 'choose');
  assert.equal(await card('Paper Moon Waltz').getAttribute('data-flag'), 'none');
  assert.deepEqual(await card('Eternal Flame').locator('.lk-row').evaluateAll((els) => els.map((e) => e.dataset.f + ':' + e.dataset.act + ':' + !!(e.querySelector('input:checked')))),
    ['dur:replace?:false', 'bpm:saved:false', 'lyrics:saved:false'], 'blanks saved as it checked; the band\'s 3:59 kept unless ticked');
  assert.match(flat(await card('Eternal Flame').locator('.lk-row[data-f="bpm"]').innerText()), /✓ Saved/);
  assert.match(flat(await card('Eternal Flame').locator('.lk-row[data-f="dur"]').innerText()), /Yours: 3:59 \(kept\) MusicBrainz has 3:50 for the recording Replace with 3:50/);
  assert.match(flat(await card('Hero Takes a Fall').innerText()), /More than one studio version — which one does the band play\? 2:50 · All Over the Place \(album, 1984\) 3:44 · Hero Takes a Fall \(single, 1984\).*Not found: BPM \(Left blank until the version is chosen\), Lyrics page/);
  assert.match(flat(await card('Paper Moon Waltz').innerText()), /Not found: .*Length/);
  assert.equal(flat(await rp.innerText('#oot-bulk .bk-fill')), 'Nothing selected', 'Fill is only for what needs a choice');
  await shot(rp, 'look-6-bulk-review');
  await rp.click('#oot-bulk .bk-still');
  await rp.waitForFunction(() => !document.getElementById('oot-bulk'));
  // STILL-MISSING: what's left opens in its place.
  await rp.waitForSelector('#oot-still .sm-head');
  assert.equal(flat(await rp.innerText('#oot-still .sm-head')), 'Filled 2 details in 1 song · 2 songs have details left to add.');
  // FILL-TOAST (Dec 13): the headline says what was filled, so no toast says it again on top of it.
  await rp.waitForTimeout(800);
  assert.deepEqual((await toasts(rp)).filter((t) => /^Filled \d+ details? in \d+ songs?/.test(t.text)), [], 'no "Filled" toast over the Still missing headline');
  await rp.click('#oot-still .sm-close');
  let S3 = await song(B, 'Eternal Flame');
  for (let i = 0; i < 20 && !S3.det.lyrics; i++) { await rp.waitForTimeout(250); S3 = await song(B, 'Eternal Flame'); }
  assert.deepEqual([S3.lib.dur, S3.lib.bpm, S3.det.bpm, S3.det.lyrics, S3.det.ytLen], ['3:59', 79, 79, 'https://lyrics.example.test/the-bangles/eternal-flame', '3:59']);
  assert.equal(S3.det.sources.bpm, 'GetSongBPM'); assert.equal(S3.det.sources.lyrics, 'MusicBrainz');

  // ── 4. One song: Find missing details → choose the version → "Save 1 ticked detail" saves it (LOOK-ONESAVE). ──
  await openSong(rp, 'Hero Takes a Fall');
  await songMenu(rp, '.sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]', { timeout: 20000 });
  assert.match(flat(await rp.innerText('#si-lkone .lk-head')), /^Found it 🙂 Check what to add, then save$/);
  assert.equal(flat(await rp.innerText('#si-lkone .lk-fill')), 'Nothing to add');
  assert.match(await rowText(rp, '#si-lkone', 'dur'), /^Length \? Pick one More than one version — which one does the band play\?/);
  await rp.locator('#si-lkone .lk-opt', { hasText: '3:44' }).click();
  assert.equal(flat(await rp.innerText('#si-lkone .lk-fill')), 'Save 1 detail to the song');
  await shot(rp, 'look-7-one-song-choose');
  await rp.click('#si-lkone .lk-fill');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="saved"]', { timeout: 15000 });
  assert.equal(flat(await rp.innerText('#si-lkone .lk-saved')), '✓ Saved: length added');
  await waitForToast(rp, (t) => t.text === 'Saved to Hero Takes a Fall: length added');
  assert.equal(await rp.inputValue('#si-dur'), '3:44');
  assert.equal(await rp.inputValue('#si-dur'), '3:44', 'Song details show it at once, no Save at the top needed');
  let S4 = await song(B, 'Hero Takes a Fall');
  for (let i = 0; i < 60 && (S4.lib?.dur !== '3:44' || !S4.det?.sources); i++) { await rp.waitForTimeout(250); S4 = await song(B, 'Hero Takes a Fall'); }
  assert.equal(S4.lib?.dur, '3:44'); assert.equal(S4.det?.sources?.dur, 'MusicBrainz');
  await closeSong(rp);
  // Sam's phone shows the saved length (his Song suggestions sheet from earlier closed first).
  if (await sp.locator('#oot-sugg .sg-close').count()) await sp.click('#oot-sugg .sg-close');
  await openSong(sp, 'Hero Takes a Fall');
  await sp.waitForFunction(() => document.getElementById('si-dur')?.value === '3:44', null, { timeout: 10000 });
  await closeSong(sp);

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
  await p.waitForFunction(() => document.getElementById('lib-count').textContent.replace(/\s+/g, ' ') === '27 songs · 61:02 playing time · 26 need details');
  await p.fill('#song-search', 'Festival Medley');
  assert.equal(flat(await p.innerText('#lib-count')), '1 song · 61:02 playing time');
  await p.click('#songs-find-missing');
  // A separate test write stands in for a bandmate saving a duration while the check is still on the first songs.
  await p.waitForFunction(() => /^Checking [1-9] of 26/.test(document.querySelector('#oot-bulk .bk-prog')?.textContent || ''), null, { timeout: 30000 });
  await seed(testEnv, [[root + '/songdetails/last', { dur: '4:51' }]]);
  await p.waitForSelector('#oot-bulk .bk-still', { timeout: 65000 });
  assert.match(await p.innerText('#oot-bulk .bk-prog'), /^Checked 26 of 26 songs\./);
  assert.equal(seen.search, searches, 'the whole-library scan does not search YouTube');
  await p.click('#oot-bulk .bk-still');
  await p.waitForSelector('#oot-still .sm-head');   // STILL-MISSING, its headline saying what was filled
  assert.deepEqual((await toasts(p)).filter((t) => /^Filled \d+ details? in \d+ songs?/.test(t.text)), [], 'no "Filled" toast over the headline');
  await p.click('#oot-still .sm-close');
  const updated = await song(B, 'Walk Like an Egyptian');
  assert.equal(updated.det.dur, '4:51');
  assert.ok(updated.lib.bpm > 0 && updated.det.lyrics, 'the other matched blanks still save');
  await p.click('#song-search-cancel');
  await p.waitForFunction(() => document.getElementById('lib-count').textContent.replace(/\s+/g, ' ') === '27 songs · 65:53 playing time · 25 need details');
  await rich.ctx.close();
});

// LOOK4 (FILL-TOAST, Dec 13): when Fill ends without the Still missing sheet (it opens only for a member who can still
// fill: a role changed while the lookup ran), the toast still says what was filled.
// Shortcuts: the song is seeded; the providers are answered as above; the sheet not opening is forced through
// page.evaluate (OOT_SONG_FIXES.openStillMissing returns false), standing in for that role change.
test('LOOK4 Fill without the Still missing sheet still toasts what was filled', { timeout: 100000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LOOK4-rich', [], null, PHONE);
  await standIns(rich.ctx);
  await J.startBand(rich, 'Rich Rivera', 'rich.look4@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await seed(testEnv, [['bands/' + B + '/library/last', { id: 'last', title: 'Walk Like an Egyptian', artist: 'The Bangles' }]]);
  const p = rich.page;
  await J.openTab(p, 'songs', '#song-search');
  await p.waitForSelector('#songs-find-missing:not([hidden])', { timeout: 15000 });
  await p.click('#songs-find-missing');
  await p.waitForSelector('#oot-bulk .bk-still', { timeout: 65000 });
  await p.evaluate(() => { OOT_SONG_FIXES.openStillMissing = () => false; });   // shortcut (named above)
  await p.click('#oot-bulk .bk-still');
  await waitForToast(p, (t) => /^Filled \d+ details? in 1 song$/.test(t.text), 15000);
  assert.equal(await p.locator('#oot-still').count(), 0, 'no Still missing sheet');
  await rich.ctx.close();
});

// LOOK5 (BULK-SAVE-AS-YOU-GO, request 327: the band's 85-song check reached about 76, the app closed, and nothing was
// kept). Rich starts Find missing details on six songs and the app reloads partway through (standing in for the phone
// closing it, sleep, or an update). The songs already checked keep what was found; the Songs tab's button then checks
// only the rest, and finishes the job.
// Shortcuts: the songs are seeded; the providers are answered as above; the reload is Playwright's (a person's would
// be the phone closing the app).
test('LOOK5 a check cut short keeps what it found, and the next one picks up where it stopped', { timeout: 200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LOOK5-rich', [], null, PHONE);
  await standIns(rich.ctx);
  await J.startBand(rich, 'Rich Rivera', 'rich.look5@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const ids = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6'];
  await seed(testEnv, ids.map((id) => ['bands/' + B + '/library/' + id, { id, title: 'Walk Like an Egyptian', artist: 'The Bangles' }]));
  const withLength = async () => { const d = await listDocs(testEnv, 'bands/' + B + '/songdetails'); return ids.filter((id) => d[id] && d[id].dur); };
  const p = rich.page;
  await J.openTab(p, 'songs', '#song-search');
  await p.waitForSelector('#songs-find-missing:not([hidden])', { timeout: 15000 });
  // The six songs reach the phone in more than one go (with the band's data kept on the phone since 40381bd), so
  // Rich taps once all six are on his list and the button counts them.
  await p.waitForFunction(() => document.getElementById('songs-find-missing')?.textContent === 'Find missing details (6)', null, { timeout: 15000 });
  await p.click('#songs-find-missing');
  await p.waitForFunction(() => /^Checking 4 of 6 .*saved so far/.test(document.querySelector('#oot-bulk .bk-prog')?.textContent || ''), null, { timeout: 60000 });
  await p.reload();   // the app closes mid-check
  const kept = await withLength();
  assert.ok(kept.length >= 3 && kept.length < 6, 'the songs checked before it closed keep their length: ' + kept.join(','));
  await J.openTab(p, 'songs', '#song-search');
  await p.waitForSelector('#songs-find-missing:not([hidden])', { timeout: 15000 });
  // OFFLINE-SHOW (40381bd) keeps the band's data on the phone, so the reopened app first shows that copy: a song whose
  // save reached the band just as the app closed can still count as missing for a moment. Rich taps once his phone has
  // caught up, when the button's count is the songs still without a length.
  let left = 6 - kept.length;
  let shown = '';
  for (const until = Date.now() + 20000; Date.now() < until;) {
    left = 6 - (await withLength()).length; shown = await p.textContent('#songs-find-missing');
    if (shown === 'Find missing details (' + left + ')') break;
    await p.waitForTimeout(250);
  }
  assert.equal(shown, 'Find missing details (' + left + ')', 'the button counts the songs still without a length');
  await p.click('#songs-find-missing');
  await p.waitForSelector('#oot-bulk .bk-still', { timeout: 60000 });
  assert.match(flat(await p.innerText('#oot-bulk .bk-prog')), new RegExp('^Checked ' + left + ' of ' + left + ' songs?\\. Saved'), 'only the songs not checked yet');
  assert.equal((await withLength()).length, 6, 'every song has its length');
  await p.click('#oot-bulk .bk-still');
  await rich.ctx.close();
});

// LOOK6 (request 329: the band's check sat on "Checking 54 of 87 · My Sharona…" all night). One song's lookups never
// get an answer (a weak signal, or the phone asleep mid-request). The check gives that song up, says it couldn't check
// it, and carries on, so the songs after it are still checked and saved.
// Shortcuts: the songs are seeded; the providers are answered as above, and for "Stuck Song" never answered at all.
test('LOOK6 a song whose lookup never answers is skipped, and the check carries on to the end', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LOOK6-rich', [], null, PHONE);
  await standIns(rich.ctx);
  const held = [];
  await rich.ctx.route(/^https:\/\/(musicbrainz\.org|www\.googleapis\.com\/youtube|api\.getsong\.co)\//, (route) => {
    if (decodeURIComponent(route.request().url()).toLowerCase().replace(/\+/g, ' ').includes('stuck song')) { held.push(route); return; }   // no answer, ever
    return route.fallback();
  });
  await J.startBand(rich, 'Rich Rivera', 'rich.look6@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await seed(testEnv, [
    ['bands/' + B + '/library/a1', { id: 'a1', title: 'Walk Like an Egyptian', artist: 'The Bangles' }],
    ['bands/' + B + '/library/a2', { id: 'a2', title: 'Stuck Song', artist: 'The Nobodies' }],
    ['bands/' + B + '/library/a3', { id: 'a3', title: 'Walk Like an Egyptian', artist: 'The Bangles' }],
  ]);
  const p = rich.page;
  await J.openTab(p, 'songs', '#song-search');
  await p.waitForSelector('#songs-find-missing:not([hidden])', { timeout: 15000 });
  await p.waitForFunction(() => document.getElementById('songs-find-missing')?.textContent === 'Find missing details (3)', null, { timeout: 15000 });   // all three on the list (as LOOK5)
  await p.click('#songs-find-missing');
  await p.waitForFunction(() => /Stuck Song/.test(document.querySelector('#oot-bulk .bk-prog')?.textContent || ''), null, { timeout: 60000 });
  await p.waitForSelector('#oot-bulk .bk-still, #oot-bulk .bk-fill', { timeout: 100000 });   // no retry for a song that never answered
  assert.ok(held.length >= 1, 'the stuck song asked and got no answer');
  assert.match(flat(await p.innerText('#oot-bulk .bk-prog')), /^Checked 3 of 3 songs\./, 'every song was gone through');
  const d = await listDocs(testEnv, 'bands/' + B + '/songdetails');
  assert.ok(d.a1 && d.a1.dur && d.a3 && d.a3.dur, 'the songs either side of the stuck one were checked and saved');
  await rich.ctx.close();
});

// LOOK7 (request 332: "I press the stop button but that doesn't appear to have any effect"). Stop waited for the song
// being checked (up to a minute) and showed nothing. Now it stops at once, says "Stopped." with what was saved, and the
// Songs tab's button checks the rest later.
// Shortcuts: the songs are seeded; the providers are answered as above, and for "Stuck Song" never answered at all.
test('LOOK7 Stop stops at once and says so', { timeout: 200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LOOK7-rich', [], null, PHONE);
  await standIns(rich.ctx);
  await rich.ctx.route(/^https:\/\/(musicbrainz\.org|www\.googleapis\.com\/youtube|api\.getsong\.co)\//, (route) => {
    if (decodeURIComponent(route.request().url()).toLowerCase().replace(/\+/g, ' ').includes('stuck song')) return;   // no answer
    return route.fallback();
  });
  await J.startBand(rich, 'Rich Rivera', 'rich.look7@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await seed(testEnv, [
    ['bands/' + B + '/library/a1', { id: 'a1', title: 'Walk Like an Egyptian', artist: 'The Bangles' }],
    ['bands/' + B + '/library/a2', { id: 'a2', title: 'Walk Like an Egyptian', artist: 'The Bangles' }],
    ['bands/' + B + '/library/a3', { id: 'a3', title: 'Zz Stuck Song', artist: 'The Nobodies' }],
  ]);
  const p = rich.page;
  await J.openTab(p, 'songs', '#song-search');
  await p.waitForSelector('#songs-find-missing:not([hidden])', { timeout: 15000 });
  await p.waitForFunction(() => /Zz Stuck Song/.test(document.getElementById('sc-songs').innerText), null, { timeout: 15000 });   // all three songs have reached this phone
  await p.click('#songs-find-missing');
  // Four songs are checked at once (FIND-REDESIGN): the two others finish and the line names the one still waited on.
  await p.waitForFunction(() => /Checking 3 of 3 · Zz Stuck Song/.test(document.querySelector('#oot-bulk .bk-prog')?.textContent || ''), null, { timeout: 60000 });
  const t0 = Date.now();
  await p.click('#oot-bulk .bk-stop');
  await p.waitForSelector('#oot-bulk .bk-stopped', { timeout: 3000 });
  assert.ok(Date.now() - t0 < 3000, 'stopped at once');
  assert.match(flat(await p.innerText('#oot-bulk .bk-prog')), /^Stopped\. Checked 2 of 3 songs\. Saved \d+ details? in 2 songs\./);
  assert.match(flat(await p.innerText('body')), /Stopped\. \d+ details? saved\./, 'a toast says so');
  assert.equal(await p.locator('#oot-bulk .bk-stop').count(), 0, 'no Stop button once stopped');
  await p.click('#oot-bulk .bk-close');
  await rich.ctx.close();
});

// LOOK8 (request 331: 18 of the band's 88 songs came back "MusicBrainz busy" and stayed "Not looked up yet"). A song
// the song database is too busy for is tried again at the end of the check, after a pause, and its details are saved.
// Shortcuts: the songs are seeded; the providers are answered as above, and MusicBrainz answers "busy" (503) for
// "Walk Like an Egyptian" its first four times.
test('LOOK8 a song the song database was too busy for is tried again after a pause and saved', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LOOK8-rich', [], null, PHONE);
  await standIns(rich.ctx);
  let busy = 4;
  await rich.ctx.route('https://musicbrainz.org/ws/2/**', (route) => {
    if (busy > 0 && /egyptian/i.test(decodeURIComponent(route.request().url()))) { busy--; return route.fulfill({ status: 503, body: 'busy' }); }
    return route.fallback();
  });
  await J.startBand(rich, 'Rich Rivera', 'rich.look8@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await seed(testEnv, [['bands/' + B + '/library/a1', { id: 'a1', title: 'Walk Like an Egyptian', artist: 'The Bangles' }]]);
  const p = rich.page;
  await J.openTab(p, 'songs', '#song-search');
  await p.waitForSelector('#songs-find-missing:not([hidden])', { timeout: 15000 });
  await p.click('#songs-find-missing');
  await p.waitForSelector('#oot-bulk .bk-wait', { timeout: 60000 });
  assert.match(flat(await p.innerText('#oot-bulk .bk-wait')), /^The song database is busy\. Trying 1 song again in \d+ s\./);
  await p.waitForSelector('#oot-bulk .bk-still, #oot-bulk .bk-fill', { timeout: 120000 });
  assert.equal(await p.locator('#oot-bulk .bk-busy').count(), 0, 'nothing left unchecked');
  const d = await listDocs(testEnv, 'bands/' + B + '/songdetails');
  assert.ok(d.a1 && d.a1.dur, 'its length was found on the second try and saved');
  await rich.ctx.close();
});

// LOOK9 (BPM-FAST, request 334: "stop, save and rewrite the code that makes it go faster"). A song with its artist,
// length and lyrics page, missing only its tempo, asks only for the tempo: MusicBrainz isn't asked at all.
// Shortcuts: the song is seeded; the providers are answered as above.
test('LOOK9 a song missing only its tempo is checked without MusicBrainz, and its BPM is saved', { timeout: 120000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('LOOK9-rich', [], null, PHONE);
  await standIns(rich.ctx);
  await J.startBand(rich, 'Rich Rivera', 'rich.look9@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await seed(testEnv, [
    ['bands/' + B + '/library/q1', { id: 'q1', title: 'Walk Like an Egyptian', artist: 'The Bangles', dur: '3:23' }],
    ['bands/' + B + '/songdetails/q1', { dur: '3:23', lyrics: 'https://lyrics.example.test/walk-like-an-egyptian' }],
  ]);
  const p = rich.page;
  await J.openTab(p, 'songs', '#song-search');
  await p.waitForSelector('#songs-find-missing:not([hidden])', { timeout: 15000 });
  const mbBefore = seen.mb, bpmBefore = seen.bpm;
  await p.click('#songs-find-missing');
  await p.waitForSelector('#oot-bulk .bk-still, #oot-bulk .bk-fill', { timeout: 30000 });
  assert.equal(seen.mb, mbBefore, 'MusicBrainz not asked');
  assert.ok(seen.bpm > bpmBefore, 'the tempo was asked');
  assert.match(flat(await p.innerText('#oot-bulk .bk-prog')), /^Checked 1 of 1 song\. Saved 1 detail in 1 song\./);
  const d = await listDocs(testEnv, 'bands/' + B + '/songdetails');
  assert.ok(d.q1 && +d.q1.bpm > 0, 'BPM saved');
  await rich.ctx.close();
});

// LOOK10 (FIND-REDESIGN step 1, request 336-337: "This ran overnight … it's not done"). A fictional band with 88 songs,
// each missing its length, BPM and lyrics page, taps Find missing details once. The band's helper answers each song in
// one call (four songs at a time); MusicBrainz is asked only for the two originals the helper doesn't know. It finishes
// in well under two minutes with an honest finish line, and a bandmate's phone shows the saved lengths.
// Shortcuts: the 88 songs are seeded; the helper's address is set in the page (OOT_LYRICS_URL) and the helper and
// providers are local stand-ins that answer after 300 ms; what was saved is also read from the emulator.
test('LOOK10 88 songs in one tap: four at a time, one helper call each, finished in under two minutes with an honest finish line', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const HELPER = 'https://lyrics-helper.example.test';
  const names = Array.from({ length: 88 }, (_, i) => 'Harbor Song ' + String(i + 1).padStart(2, '0'));
  const kind = (n) => (n <= 80 ? 'clear' : n <= 83 ? 'two-lengths' : n <= 86 ? 'no-tempo' : 'original');
  const asked = { song: 0, mbBefore: 0 }; let inFlight = 0, most = 0;
  const helper = async (ctx) => {
    await ctx.addInitScript((u) => { window.OOT_LYRICS_URL = u; }, HELPER);   // shortcut (named above)
    await ctx.route(HELPER + '/**', async (route) => {
      const u = new URL(route.request().url()), t = u.searchParams.get('title') || '';
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (!/^Bearer \S+/.test(route.request().headers().authorization || '')) return route.fulfill({ status: 401, headers: cors, json: { ok: false, error: 'sign-in' } });
      if (u.pathname !== '/song') return route.fulfill({ headers: cors, json: u.pathname === '/bpm' ? { ok: true, source: 'deezer', ver: 2, found: false, why: 'no-match' } : { ok: true, found: false } });
      asked.song++; inFlight++; most = Math.max(most, inFlight);
      await new Promise((r) => setTimeout(r, 300));
      inFlight--;
      const n = +t.slice(-2), k = kind(n), slug = 'Harbor-nobody-harbor-song-' + String(n).padStart(2, '0') + '-lyrics';
      const base = { ok: true, source: 'deezer', ver: 3, found: true, match: { title: t, artist: 'Harbor Nobody', url: 'https://www.deezer.com/track/' + (900000 + n) }, artist: { state: 'same', value: 'Harbor Nobody' },
        dur: { state: 'found', value: 180 + n }, bpm: { state: 'found', value: 90 + n }, lyrics: { state: 'found', url: 'https://genius.com/' + slug } };
      const body = k === 'original' ? { ok: true, source: 'deezer', ver: 3, found: false, why: 'no-match', lyrics: { state: 'none', why: 'no-match' } }
        : k === 'two-lengths' ? Object.assign(base, { dur: { state: 'review', value: 200, others: [262] } })
        : k === 'no-tempo' ? Object.assign(base, { bpm: { state: 'none', why: 'no-tempo' } }) : base;
      route.fulfill({ headers: cors, json: body });
    });
  };
  const rich = await J.phone('LOOK10-rich', [], null, PHONE), sam = await J.phone('LOOK10-sam', [], null, PHONE);
  for (const p of [rich, sam]) { await standIns(p.ctx); await helper(p.ctx); }
  await J.startBand(rich, 'Rich Rivera', 'rich.look10@example.test', BAND);
  const rp = rich.page; rp.on('dialog', (d) => d.dismiss().catch(() => {}));
  await J.join(sam, await J.inviteLink(rp), 'Sam Okafor', 'sam.look10@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await seed(testEnv, names.map((t, i) => ['bands/' + B + '/library/h' + (i + 1), { id: 'h' + (i + 1), title: t, artist: 'Harbor Nobody' }]));   // shortcut (named above)
  await J.openTab(rp, 'songs', '#song-search');
  await rp.waitForFunction(() => /\(88\)/.test((document.getElementById('songs-find-missing') || {}).textContent || ''), null, { timeout: 20000 });
  const mbBefore = seen.mb, t0 = Date.now();
  await rp.click('#songs-find-missing');
  await rp.waitForSelector('#oot-bulk .bk-still, #oot-bulk .bk-fill', { timeout: 120000 });
  const took = (Date.now() - t0) / 1000;
  assert.ok(took < 120, 'finished in ' + took.toFixed(1) + ' s');
  assert.equal(asked.song, 88, 'one helper call per song');
  assert.equal(most, 4, 'four songs at a time');
  assert.equal(seen.mb - mbBefore, 0, 'FIND-NO-LOOP: no MusicBrainz at all, even for the two originals');
  assert.match(flat(await rp.innerText('#oot-bulk .bk-prog')), /^Checked 88 of 88 songs\. Saved 252 details in 86 songs\./);
  assert.equal(flat(await rp.innerText('#oot-bulk .bk-sum')), '80 complete 3 need a look 5 not listed anywhere');
  assert.doesNotMatch(flat(await rp.innerText('#oot-bulk')), /MusicBrainz/, 'LK-NOT-ASKED: a service that was not asked is not credited');
  console.log('# LOOK10 88 songs checked in ' + took.toFixed(1) + ' s');
  const d = await listDocs(testEnv, 'bands/' + B + '/songdetails');
  assert.equal(d.h1.dur, '3:01'); assert.equal(+d.h1.bpm, 91); assert.equal(d.h1.lyrics, 'https://genius.com/Harbor-nobody-harbor-song-01-lyrics');
  assert.ok(!(d.h82 && d.h82.dur), 'two lengths: a choice, not filled');
  // Sam, a bandmate, sees the saved lengths on his own phone.
  await J.openTab(sam.page, 'songs', '#song-search');
  await sam.page.fill('#song-search', 'Harbor Song 01');
  await sam.page.waitForFunction(() => /3:01/.test(document.body.innerText), null, { timeout: 15000 });
  await rich.ctx.close(); await sam.ctx.close();
});

// LOOK11 (LK-NOT-ASKED, Dec 30): the live app's lookup asks the band's helper first and never MusicBrainz, yet Add new song
// could show "Title: Not found in MusicBrainz". With the helper answering, every card names the service really used, and
// no card speaks for one that wasn't asked. Shortcuts: YouTube and the helper are local stand-ins; the helper's address is
// set as the live build sets it.
test('LOOK11 Add new song with the helper: length, tempo and lyrics page filled in, and nothing says MusicBrainz', { timeout: 180000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const HELPER = 'https://lyrics-helper.example.test';
  const rich = await J.phone('LOOK11-rich', [], null, PHONE);
  await standIns(rich.ctx);
  await rich.ctx.addInitScript((u) => { window.OOT_LYRICS_URL = u; }, HELPER);
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' };
  await rich.ctx.route(HELPER + '/**', (route) => route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ headers: cors, json: { ok: true, source: 'deezer', ver: 3, found: true, match: { title: 'Walk Like an Egyptian', artist: 'The Bangles', url: 'https://www.deezer.com/track/900001' }, artist: { state: 'same', value: 'The Bangles' },
      dur: { state: 'found', value: 204 }, bpm: { state: 'found', value: 103 }, lyrics: { state: 'found', url: 'https://genius.com/The-bangles-walk-like-an-egyptian-lyrics' } } }));
  await J.startBand(rich, 'Rich Rivera', 'rich.look11@example.test', BAND);
  const rp = rich.page, mb = seen.mb;
  await songsMenu(rp, 'Add new song');
  await rp.fill('#si-find .af-q', 'walk like an egyptian bangles'); await rp.click('#si-find .af-go');
  await rp.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 3);
  await rp.locator('#si-find .af-result').first().click();
  await rp.waitForSelector('#si-find .lk-panel[data-state="done"]', { timeout: 20000 });
  assert.deepEqual([await rp.inputValue('#si-dur'), await rp.inputValue('#si-bpm'), await rp.inputValue('#si-lyrics')], ['3:24', '103', 'https://genius.com/The-bangles-walk-like-an-egyptian-lyrics']);
  const panel = flat(await rp.innerText('#si-find .lk-panel')); console.log('# LOOK11 ' + panel);
  assert.equal(seen.mb, mb, 'MusicBrainz was not asked');
  assert.doesNotMatch(panel, /MusicBrainz/);
  assert.deepEqual(await rp.locator('#si-find .lk-row').evaluateAll((els) => els.map((e) => e.dataset.f)), ['dur', 'bpm', 'lyrics']);
  await shot(rp, 'look-11-helper');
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
    await songsMenu(rp, 'Add new song');
    await rp.fill('#si-title-edit', t); if (a) await rp.fill('#si-artist-edit', a);
    await rp.click('#si-save-btn');
    await waitForToast(rp, (x) => x.text.startsWith(t + ' added'));
  }
  const lyricsOf = async (title) => { for (let i = 0; i < 40; i++) { const s = await song(B, title); if (s.det.lyrics) return s.det.lyrics; await rp.waitForTimeout(250); } return ''; };

  // One linked page: "Save this lyrics link" saves it at once (LOOK-ONESAVE); reopened, Lyrics opens it.
  await openSong(rp, 'Eternal Flame');
  assert.equal(await rp.getAttribute('#song-info-modal .sd-lyrics', 'aria-label'), 'Find a lyrics page');
  const popups = []; rich.ctx.on('page', (p) => popups.push(p));
  await rp.click('#song-info-modal .sd-lyrics');
  await rp.waitForSelector('#si-lyrfind .lyr-save', { timeout: 15000 });
  assert.equal(popups.length, 0, 'no web search opened');
  assert.equal(flat(await rp.innerText('#si-lyrfind .lk-row')), 'Lyrics page lyrics.example.test ↗ from MusicBrainz');
  assert.equal(flat(await rp.innerText('#si-lyrfind .lyr-save')), 'Save this lyrics link');
  await rp.click('#si-lyrfind .lyr-save');
  await rp.waitForSelector('#si-lyrfind[data-state="saved"]', { timeout: 15000 });
  assert.equal(flat(await rp.innerText('#si-lyrfind .lk-saved')), '✓ Saved: lyrics page added');
  await waitForToast(rp, (t) => t.text === 'Saved to Eternal Flame: lyrics page added');
  assert.equal(await rp.getAttribute('#song-info-modal .sd-lyrics', 'aria-label'), 'Open the lyrics page', 'the button opens the page now');
  assert.equal(await rp.inputValue('#si-lyrics'), 'https://lyrics.example.test/the-bangles/eternal-flame');
  assert.equal(await lyricsOf('Eternal Flame'), 'https://lyrics.example.test/the-bangles/eternal-flame', 'saved without Save at the top');
  await rp.waitForTimeout(800);
  if (await rp.locator('#song-info-modal.on').count()) await closeSong(rp);
  await openSong(rp, 'Eternal Flame');
  assert.equal(await rp.getAttribute('#song-info-modal .sd-lyrics', 'aria-label'), 'Open the lyrics page', 'reopened: the link is there');
  assert.equal(await rp.inputValue('#si-lyrics'), 'https://lyrics.example.test/the-bangles/eternal-flame');
  await closeSong(rp);

  // Several linked pages: Use and save beside the right one.
  await openSong(rp, 'Manic Monday');
  await rp.click('#song-info-modal .sd-lyrics');
  await rp.waitForSelector('#si-lyrfind .lyr-use', { timeout: 15000 });
  assert.match(flat(await rp.innerText('#si-lyrfind')), /2 lyrics pages are linked to this song\. Tap Use and save beside the right one\./);
  assert.match(flat(await rp.innerText('#si-lyrfind')), /genius\.com\/The-bangles-manic-monday-lyrics · from Wikidata Use and save/);
  assert.equal(await rp.inputValue('#si-lyrics'), '', 'nothing filled until one is chosen');
  await rp.locator('#si-lyrfind .lk-lyr-opt', { hasText: 'genius.com' }).locator('.lyr-use').click();
  await rp.waitForSelector('#si-lyrfind[data-state="saved"]', { timeout: 15000 });
  assert.equal(await rp.inputValue('#si-lyrics'), 'https://genius.com/The-bangles-manic-monday-lyrics');
  assert.equal(await lyricsOf('Manic Monday'), 'https://genius.com/The-bangles-manic-monday-lyrics');
  await rp.waitForTimeout(800);
  if (await rp.locator('#song-info-modal.on').count()) await closeSong(rp);

  // None: said so, with a web search and how to paste a link; nothing filled.
  await openSong(rp, 'Paper Moon Waltz');
  await rp.click('#song-info-modal .sd-lyrics');
  await rp.waitForSelector('#si-lyrfind .lyr-web', { timeout: 15000 });
  assert.match(flat(await rp.innerText('#si-lyrfind')), /^Lyrics for Paper Moon Waltz No lyrics page found for this song on MusicBrainz\. Search the web for lyrics Found the page yourself\? Copy its address from the browser, come back and paste it into Lyrics link above, then Save\./);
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
  await songMenu(rp, '.sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]');
  assert.equal(await rowText(rp, '#si-lkone', 'lyrics'), 'Lyrics = Already set lyrics.example.test ↗ already linked, so not looked up again');
  assert.equal(await rp.inputValue('#si-lyrics'), 'https://lyrics.example.test/paper-moon-waltz');
  await closeSong(rp);

  // Sam's phone: Eternal Flame's Lyrics opens the saved page.
  const sp = sam.page;
  await openSong(sp, 'Eternal Flame');
  assert.equal(await sp.getAttribute('#song-info-modal .sd-lyrics', 'aria-label'), 'Open the lyrics page');
  const [pop] = await Promise.all([sam.ctx.waitForEvent('page', { timeout: 8000 }), sp.click('#song-info-modal .sd-lyrics')]);
  await pop.waitForLoadState('domcontentloaded').catch(() => {});
  assert.equal(pop.url(), 'https://lyrics.example.test/the-bangles/eternal-flame');
  await pop.close();
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  await rich.ctx.close(); await sam.ctx.close();
});

// LOOK3 — Rich's Dec 8 check of the live app on his Galaxy (CHECKLIST "Rich's Dec 8 live-app check"):
//   CAPS-APOS      he types "don't stop believin'" into Add Song: nothing changes while he types (voice dictation), and on
//                  leaving the field it reads "Don't Stop Believin'" (it used to save "Don'T Stop Believin'"). Sam sees it so.
//   LOOK-APOS      "aint talkin bout love" by Van Halen: MusicBrainz knows it only as "Ain't Talkin' 'Bout Love"; Find
//                  missing details finds it, and offers the record's spelling of the title (not ticked).
//   BPM-DEEZER     the tempo comes from Deezer through the band's lyrics helper ("Tempo of the recording (Deezer); your
//                  band's own tempo wins"); a tempo Rich typed is never replaced unless he ticks Replace.
//   LOOK-ONESAVE   "Save 4 ticked details" saves at once and says what was saved; a key he typed but didn't save is
//                  pointed out ("Your other edits aren't saved yet"), then kept by Save at the top.
//   LYR-GENIUS-BTN ♪ Find lyrics on a song MusicBrainz can't place finds the Genius page (it used to say "No studio
//                  recording of this song found in MusicBrainz"), and "Save this lyrics link" saves it.
//   LOOK-ONEPANEL  the lyrics panel and the details panel never show together.
// Shortcuts a musician can't take: MusicBrainz, YouTube and the band's lyrics helper are answered by the test in their real
// formats (the helper's answers are the worker's: its Deezer and Genius calls are proved in staging/lyrics-worker tests);
// the helper's address and the YouTube key are injected as a build sets them; the band starts fresh through the app (no
// seeded songs); what was saved is also read from the emulator.
test('LOOK3 Rich\'s Dec 8 check: apostrophes in titles, tempo from Deezer, Save N ticked details saves at once, Find lyrics finds Genius, one panel at a time', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const HELPER = 'https://lyrics-helper.example.test';
  MB_SEARCH["Ain't Talkin' 'Bout Love"] = { recordings: [{ id: 'demo-rec-vh', score: 100, title: "Ain't Talkin' 'Bout Love", length: 229000, 'artist-credit': [{ name: 'Van Halen', artist: { name: 'Van Halen' } }], releases: [rel('Van Halen', 'Album', '1978-02-10')] }] };
  MB_REC['demo-rec-vh'] = { relations: [{ work: { id: 'demo-work-vh' } }] };
  const TEMPO = { "ain't talkin' 'bout love|van halen": { found: true, bpm: 140, title: "Ain't Talkin' 'Bout Love", artist: 'Van Halen', url: 'https://www.deezer.com/track/3135557' },
    "don't stop believin'|journey": { found: true, bpm: 119, title: "Don't Stop Believin'", artist: 'Journey', url: 'https://www.deezer.com/track/3180040' } };
  const GENIUS_PAGES = { "ain't talkin' 'bout love": 'https://genius.com/Van-halen-aint-talkin-bout-love-lyrics', "don't stop believin'": 'https://genius.com/Journey-dont-stop-believin-lyrics' };
  const helperSeen = [];
  const helper = async (ctx) => {
    await ctx.addInitScript((u) => { window.OOT_LYRICS_URL = u; }, HELPER);   // shortcut (named above)
    await ctx.route(HELPER + '/**', (route) => {
      const u = new URL(route.request().url()), t = (u.searchParams.get('title') || '').toLowerCase(), a = (u.searchParams.get('artist') || '').toLowerCase();
      helperSeen.push(u.pathname + ' ' + t);
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (!/^Bearer \S+/.test(route.request().headers().authorization || '')) return route.fulfill({ status: 401, headers: cors, json: { ok: false, error: 'sign-in' } });
      if (u.pathname === '/bpm') return route.fulfill({ headers: cors, json: Object.assign({ ok: true, source: 'deezer', ver: 2 }, TEMPO[t + '|' + a] || { found: false, why: 'no-match' }) });
      const g = GENIUS_PAGES[t];
      route.fulfill({ headers: cors, json: g ? { ok: true, found: true, url: g, title: t, artist: a } : { ok: true, found: false } });
    });
  };
  const rich = await J.phone('LOOK3-rich', [], null, PHONE), sam = await J.phone('LOOK3-sam', [], null, PHONE);
  for (const p of [rich, sam]) { await standIns(p.ctx); await helper(p.ctx); }
  await J.startBand(rich, 'Rich Rivera', 'rich.look3@example.test', BAND);
  const rp = rich.page; rp.on('dialog', (d) => d.dismiss().catch(() => {}));
  await J.join(sam, await J.inviteLink(rp), 'Sam Okafor', 'sam.look3@example.test', BAND);
  const sp = sam.page;
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];

  // ── CAPS-APOS: typed on the phone's keyboard, as Rich does. ──
  await songsMenu(rp, 'Add new song');
  await rp.click('#si-title-edit');
  await rp.keyboard.type("don't stop believin'", { delay: 15 });
  await rp.waitForTimeout(1200);
  assert.equal(await rp.inputValue('#si-title-edit'), "don't stop believin'", 'not rewritten while he is still in the field (voice dictation)');
  await rp.click('#si-artist-edit');
  assert.equal(await rp.inputValue('#si-title-edit'), "Don't Stop Believin'", 'on leaving the field: no capital T after the apostrophe');
  await rp.keyboard.type('journey');
  await rp.click('#si-bpm');
  assert.equal(await rp.inputValue('#si-artist-edit'), 'Journey');
  await rp.keyboard.type('118');   // the band plays it a touch slower than the record
  await rp.click('#si-save-btn');
  await waitForToast(rp, (t) => t.text === "Don't Stop Believin' added");
  await songsMenu(rp, 'Add new song');
  await rp.click('#si-title-edit'); await rp.keyboard.type('aint talkin bout love');
  await rp.click('#si-artist-edit'); await rp.keyboard.type('van halen');
  await rp.click('#si-save-btn');
  await waitForToast(rp, (t) => t.text === 'Aint Talkin Bout Love added');

  // ── LOOK-APOS + BPM-DEEZER + LOOK-ONESAVE: Find missing details on the song typed without apostrophes. ──
  await openSong(rp, 'Aint Talkin Bout Love');
  await rp.fill('#si-key', 'E');   // typed, not saved yet
  await songMenu(rp, '.sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]', { timeout: 30000 });
  assert.match(await rowText(rp, '#si-lkone', 'title'), /^Title ≠ Different Yours Aint Talkin Bout Love Found Ain't Talkin' 'Bout Love from MusicBrainz · yours is kept Replace with Ain't Talkin' 'Bout Love$/);
  assert.equal(await rp.locator('#si-lkone .lk-row[data-f="title"] input').isChecked(), false, 'the record\'s spelling is offered, not ticked');
  assert.match(await rowText(rp, '#si-lkone', 'dur'), /^Length \+ Found 3:49 from MusicBrainz Add it$/);
  assert.match(await rowText(rp, '#si-lkone', 'bpm'), /^BPM \+ Found 140 from Deezer · the record's tempo; your band's own wins Add it$/);
  assert.equal(await rp.getAttribute('#si-lkone .lk-row[data-f="bpm"] .lk-src', 'href'), 'https://www.deezer.com/track/3135557', 'the credit opens the track on Deezer');
  assert.match(await rowText(rp, '#si-lkone', 'lyrics'), /^Lyrics \+ Found genius\.com ↗ from Genius Add it$/, 'MusicBrainz links no page: Genius through the helper');
  assert.equal(flat(await rp.innerText('#si-lkone .lk-credit')), 'Found with MusicBrainz, Deezer and Genius.');
  assert.equal(flat(await rp.innerText('#si-lkone .lk-fill')), 'Save 3 details to the song');
  await rp.locator('#si-lkone .lk-row[data-f="title"] input').check();
  assert.equal(flat(await rp.innerText('#si-lkone .lk-fill')), 'Save 4 details to the song');
  await shot(rp, 'look-8-found-online-ticked');
  await rp.click('#si-lkone .lk-fill');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="saved"]', { timeout: 15000 });
  assert.equal(flat(await rp.innerText('#si-lkone .lk-saved')), "✓ Saved: title updated, length added, BPM added, lyrics page added Your other edits aren't saved yet: tap Save at the top to keep them.");
  await waitForToast(rp, (t) => t.text === "Saved to Ain't Talkin' 'Bout Love: title updated, length added, BPM added, lyrics page added");
  assert.deepEqual([await rp.inputValue('#si-bpm'), await rp.inputValue('#si-dur')], ['140', '3:49']);
  assert.equal(await rp.getAttribute('#song-info-modal .sd-lyrics', 'aria-label'), 'Open the lyrics page');
  assert.match(await rowText(rp, '#si-lkone', 'bpm'), /^BPM ✓ Saved 140 from Deezer · the record's tempo; your band's own wins$/);
  await shot(rp, 'look-9-saved-at-once');
  let VH = await song(B, "Ain't Talkin' 'Bout Love");
  for (let i = 0; i < 40 && !VH.det.lyrics; i++) { await rp.waitForTimeout(250); VH = await song(B, "Ain't Talkin' 'Bout Love"); }
  assert.deepEqual([VH.lib.dur, VH.lib.bpm, VH.det.dur, VH.det.bpm, VH.det.lyrics], ['3:49', 140, '3:49', 140, 'https://genius.com/Van-halen-aint-talkin-bout-love-lyrics']);
  assert.deepEqual(VH.det.sources, { title: 'MusicBrainz', dur: 'MusicBrainz', bpm: 'Deezer', lyrics: 'Genius' });
  assert.ok(!VH.lib.key && !VH.det.key, 'the key he typed is not saved by the panel…');
  await rp.click('#si-save-btn');   // …Save at the top keeps it
  for (let i = 0; i < 40 && VH.det.key !== 'E'; i++) { await rp.waitForTimeout(250); VH = await song(B, "Ain't Talkin' 'Bout Love"); }
  assert.equal(VH.det.key, 'E');
  assert.equal(VH.lib.title, "Ain't Talkin' 'Bout Love");

  // ── LYR-GENIUS-BTN + LOOK-ONEPANEL on Don't Stop Believin' (no MusicBrainz recording here). ──
  await openSong(rp, "Don't Stop Believin'");
  await songMenu(rp, '.sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]', { timeout: 30000 });
  // FIND-POLISH: the band's 118 and Deezer's 119 are the same feel (within 2 BPM), so nothing is offered to replace it.
  assert.match(await rowText(rp, '#si-lkone', 'bpm'), /^BPM = Already set 118 matches Deezer$/, 'the band\'s tempo wins');
  assert.equal(await rp.locator('#si-lkone .lk-row[data-f="bpm"] input').count(), 0);
  await rp.click('#song-info-modal .sd-lyrics');   // ♪ Find lyrics
  await rp.waitForSelector('#si-lyrfind .lyr-save', { timeout: 15000 });
  assert.equal(await rp.locator('#si-lkone').count(), 0, 'one panel at a time: the details panel closed');
  assert.equal(flat(await rp.innerText('#si-lyrfind')), "Lyrics for Don't Stop Believin' · Journey Lyrics page genius.com ↗ from Genius Save this lyrics link Found with MusicBrainz and Genius.");
  await shot(rp, 'look-10-find-lyrics-genius');
  await songMenu(rp, '.sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel');
  assert.equal(await rp.locator('#si-lyrfind').count(), 0, 'and the other way round');
  await rp.click('#song-info-modal .sd-lyrics');
  await rp.waitForSelector('#si-lyrfind .lyr-save', { timeout: 15000 });
  await rp.click('#si-lyrfind .lyr-save');
  await rp.waitForSelector('#si-lyrfind[data-state="saved"]', { timeout: 15000 });
  assert.equal(flat(await rp.innerText('#si-lyrfind .lk-saved')), '✓ Saved: lyrics page added');
  let DS = await song(B, "Don't Stop Believin'");
  for (let i = 0; i < 40 && !DS.det.lyrics; i++) { await rp.waitForTimeout(250); DS = await song(B, "Don't Stop Believin'"); }
  assert.deepEqual([DS.lib.title, DS.lib.artist, DS.lib.bpm, DS.det.lyrics, DS.det.sources.lyrics], ["Don't Stop Believin'", 'Journey', 118, 'https://genius.com/Journey-dont-stop-believin-lyrics', 'Genius']);
  await closeSong(rp);
  assert.ok(helperSeen.some((x) => x.startsWith('/bpm ')), 'the tempo was asked of the helper, never of Deezer from the phone');

  // ── What Sam sees on his phone. ──
  await J.openTab(sp, 'songs', '#song-search');
  await sp.waitForFunction(() => /Ain't Talkin' 'Bout Love/.test(document.getElementById('library-list').innerText) && /Don't Stop Believin'/.test(document.getElementById('library-list').innerText), null, { timeout: 15000 });
  assert.doesNotMatch(await sp.innerText('#library-list'), /Don'T|Aint Talkin/);
  await openSong(sp, "Ain't Talkin' 'Bout Love");
  assert.deepEqual([await sp.inputValue('#si-key'), await sp.inputValue('#si-bpm'), await sp.inputValue('#si-dur')], ['E', '140', '3:49']);
  assert.equal(await sp.getAttribute('#song-info-modal .sd-lyrics', 'aria-label'), 'Open the lyrics page');
  await shot(sp, 'look-11-bandmate-sees');
  await closeSong(sp);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  await rich.ctx.close(); await sam.ctx.close();
});

test('FOUND-FLASH found is a green "Found it 🙂"; nothing found is a red "Didn\'t find this song 🙁" with Search again and Type it in yourself; light mode too', { timeout: 200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('FF-rich', [], null, PHONE);
  await standIns(rich.ctx);
  await J.startBand(rich, 'Rich Rivera', 'rich.ff@example.test', BAND);
  const rp = rich.page;
  rp.on('dialog', (d) => d.dismiss().catch(() => {}));
  const colorOf = (sel) => rp.$eval(sel, (e) => getComputedStyle(e).color);
  const pageText = (sel) => rp.innerText(sel).then(flat);
  for (const mode of ['dark', 'light']) {
    if (mode === 'light') await rp.evaluate(() => document.body.classList.add('light'));   // shortcut (named above): the app's own light theme class
    // Found: pick a version, the details panel says so in green.
    await songsMenu(rp, 'Add new song');
    await rp.waitForSelector('#song-info-modal.on #si-find .af-q');
    await rp.fill('#si-find .af-q', 'walk like an egyptian bangles');
    await rp.click('#si-find .af-go');
    await rp.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 3);
    await rp.locator('#si-find .af-result').first().click();
    await rp.waitForSelector('#si-find .lk-panel[data-state="done"]', { timeout: 20000 });
    assert.equal(await pageText('#si-find .fr-h'), 'Found it 🙂');
    assert.equal(await colorOf('#si-find .fr-h'), mode === 'dark' ? 'rgb(61, 220, 132)' : 'rgb(11, 107, 51)', 'green');
    await rp.waitForTimeout(1200);   // the flash runs once
    await shot(rp, 'found-flash-ok-' + mode);
    // A version nothing else knows: the panel says it wasn't found, in red, and what to do instead.
    await rp.click('#si-find .af-change');
    await rp.fill('#si-find .af-q', 'harbor nobody basement demo');
    await rp.click('#si-find .af-go');
    await rp.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 1);
    await rp.locator('#si-find .af-result').first().click();
    await rp.waitForSelector('#si-find .lk-panel[data-state="done"]', { timeout: 20000 });
    assert.equal(await pageText('#si-find .fr-h'), 'Didn\'t find this song 🙁');
    assert.equal(await colorOf('#si-find .fr-h'), mode === 'dark' ? 'rgb(255, 107, 107)' : 'rgb(198, 40, 40)', 'red');
    assert.match(await pageText('#si-find .fr-head small'), /type the details in yourself below/);
    await shot(rp, 'found-flash-miss-' + mode);
    // The search finds nothing at all: red line, Search again, Type it in yourself.
    await rp.click('#si-find .af-change');
    await rp.fill('#si-find .af-q', 'zzqx no such song');
    await rp.click('#si-find .af-go');
    await rp.waitForSelector('#si-find .af-msg.af-miss');
    assert.equal(await pageText('#si-find .af-msg'), 'Didn\'t find this song 🙁');
    assert.deepEqual((await rp.locator('#si-find .af-miss-acts button').allInnerTexts()).map(flat), ['Search again', 'Type it in yourself']);
    await shot(rp, 'found-flash-nosearch-' + mode);
    await rp.click('#si-find .af-again');
    assert.equal(await rp.evaluate(() => document.activeElement && document.activeElement.classList.contains('af-q')), true, 'Search again: the search box, ready to edit');
    await rp.click('#si-find .af-manual');
    assert.equal(await rp.locator('#si-find .af-miss').count(), 0);
    assert.equal(await rp.evaluate(() => document.activeElement && document.activeElement.id), 'si-title-edit', 'Type it in yourself: the song\'s title field');
    await rp.click('#song-info-modal button[aria-label="Close song details"]').catch(() => {});
    await rp.waitForTimeout(400);
    const disc = rp.locator('.oot-sheet-ov button', { hasText: /Discard|Throw away|Don.t save/i }).first();
    if (await disc.count()) await disc.click().catch(() => {});
    await rp.waitForSelector('#song-info-modal.on', { state: 'detached', timeout: 5000 }).catch(() => {});
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], "no page errors");
});
