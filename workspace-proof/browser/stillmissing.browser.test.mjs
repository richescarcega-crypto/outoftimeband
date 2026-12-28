// Browser story STILL1 (CHECKLIST STILL-MISSING, CAPS-FIX, SONG-EDITOR-ONE; Rich, Dec 9): "I need a list that tells me
// what needs to be filled so I can do it manually one at a time… will the Find missing details button go away?"
//
// Rich leads Quayside Lanterns (a fictional band) on a 390 px phone; Sam plays in it and joins by the invitation link.
//   1. Rich Quick Pastes three songs, one with a title from before the Dec 8 capitals fix ("Don'T Stop Believin'", as a
//      list copied from the old app has it): it comes in as "Don't Stop Believin'" (CAPS-PASTE, Dec 17).
//   2. Songs: "Find missing details (3)" → it checks, saving as it goes → See what's left: "Filled 1 detail in 1 song ·
//      3 songs have details left to add.", one row per song with a button for each of its blanks.
//      Before that, FIND-STAYS (Rich, Dec 12): he closes the first check without Fill; the button counts the one song
//      whose found detail wasn't filled, and the next tap checks only that song.
//   3. FIND-COUNT (Rich, Dec 17: "88 … sounds like the lookup didn't work"): once every song is looked up the button
//      goes, and a quiet line says "✓ Lookup done · 4 of 12 details filled · See what's left".
//   4. Length on Paper Moon Waltz's row opens it with the cursor in Length; he types the length, taps the tempo, pastes
//      the lyrics page and saves: back on the list, the row has dropped off ("2 songs have details left to add.").
//      Its song editor has no Find missing details button any more (nothing blank) and no read-only summary.
//   5. "+ Setlist" puts Don't Stop Believin' in the Friday set (the setlist keeps its own copy of the title).
//   6. CAPS-AUTO (Rich, Dec 17: "Don'T" still showed because nobody had tapped Fix capitals): an old "Don'T" title in
//      Songs and in the setlist's copy (written into the emulator: no build can save one any more) is fixed by itself
//      when Rich's Songs list draws, with a toast; Songs ⋮ has no Fix capitals left.
//   7. Sam's phone: the setlist and Songs read "Don't Stop Believin'"; his Songs ⋮ has What's left to add (2) and no Fix
//      capitals (leaders only).
// Run once in dark and once in light mode; screenshots of each changed screen go to OOT_STILL_OUT (default: samples).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - MusicBrainz, YouTube and GetSongBPM are answered by the test (page.route): nothing leaves the machine; their keys
//     are injected (addInitScript) as a build configures them;
//   - light mode is set through localStorage before the app loads (a person uses the theme switch);
//   - what was saved is also read from the emulator; screenshots hide the toast through page.evaluate;
//   - step 6's old "Don'T" capitals are written straight into the emulator (seeding), as bands saved them before Dec 8;
//   - the band-start approval is off (composeBrowserRules default; proved in R24/UPG6).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { songMenu, songMenuText } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Quayside Lanterns';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_STILL_OUT || path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'still-missing');
const OLD = "Don'T Stop Believin'", NEW = "Don't Stop Believin'";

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

// The demo providers: MusicBrainz knows Harbor Lights' recording (its length); nothing else is found anywhere.
async function standIns(ctx, seen) {
  await ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'demo-yt-key-0000000000'; window.OOT_BPM_KEY = 'demo-bpm-key-00000000'; });   // shortcut (named above)
  await ctx.route('https://www.googleapis.com/youtube/v3/**', (route) => {
    // The official-audio search (LOOK-ORIGINAL) is the lookup's own, asked when MusicBrainz has no single answer; a YouTube
    // search for versions is what Find missing details never does.
    const u = new URL(route.request().url());
    if (u.pathname.endsWith('/search') && !/ official audio$/i.test(u.searchParams.get('q') || '')) seen.yt++;
    route.fulfill({ json: { items: [] } });
  });
  await ctx.route('https://www.youtube.com/oembed**', (route) => route.fulfill({ status: 404, body: '' }));
  await ctx.route('https://musicbrainz.org/ws/2/**', (route) => {
    seen.mb++;
    const u = new URL(route.request().url());
    if (/\/recording$/.test(u.pathname) && /"harbor lights"/i.test(u.searchParams.get('query') || '')) {
      return route.fulfill({ json: { recordings: [{ id: 'demo-rec-harbor', score: 100, title: 'Harbor Lights', length: 251000, 'artist-credit': [{ name: 'The Tidewaters', artist: { name: 'The Tidewaters' } }], releases: [{ title: 'Low Tide', status: 'Official', date: '2019-05-03', 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } }] }] } });
    }
    if (/\/recording$/.test(u.pathname)) return route.fulfill({ json: { recordings: [] } });
    route.fulfill({ json: { relations: [] } });
  });
  await ctx.route('https://api.getsong.co/**', (route) => { seen.bpm++; route.fulfill({ json: { search: { error: 'no result' } } }); });
}
async function songsMenu(page) {
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn');
  await page.waitForSelector('#songs-action-sheet');
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', title); await page.waitForTimeout(400);
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().locator('.song-card-title').click();
  await page.waitForSelector('#song-info-modal.on #si-facts');
}
const libRow = async (B, title) => Object.values(await listDocs(testEnv, `bands/${B}/library`)).find((s) => s.title === title);

for (const mode of ['dark', 'light']) {
  test('STILL1 ' + mode + ': Find missing details → What\'s left to add → fill one in by hand (tap tempo) → one count → Fix capitals; Sam sees it', { timeout: 300000 }, async () => {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const seen = { yt: 0, mb: 0, bpm: 0 };
    const light = mode === 'light' ? () => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} } : null;   // shortcut (named above)
    const rich = await J.phone('STILL1-rich-' + mode, [], light, PHONE), sam = await J.phone('STILL1-sam-' + mode, [], light, PHONE);
    for (const p of [rich, sam]) await standIns(p.ctx, seen);
    const rp = rich.page, sp = sam.page;
    for (const p of [rp, sp]) p.on('dialog', (d) => d.dismiss().catch(() => {}));
    await J.startBand(rich, 'Rich Rivera', 'rich.still.' + mode + '@example.test', BAND);
    await J.join(sam, await J.inviteLink(rp), 'Sam Okafor', 'sam.still.' + mode + '@example.test', BAND);
    assert.equal(await rp.evaluate(() => document.body.classList.contains('light')), mode === 'light', mode + ' mode');   // reads the theme (page.evaluate)
    const B = Object.keys(await listDocs(testEnv, 'bands'))[0];

    // ── 1. Import or paste songs, with one title from before the capitals fix. ──
    await songsMenu(rp);
    await rp.locator('.songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
    await rp.fill('#import-songs-textarea', [OLD + ' - Journey', 'Harbor Lights - The Tidewaters', 'Paper Moon Waltz - The Tidewaters'].join('\n'));
    // IMPORT-DETAILS: "Look up recordings and details" is ticked by default; Rich unticks it, to check the Songs tab's button.
    await rp.click('#import-songs-preview-btn'); await rp.uncheck('#import-songs-lookup'); await rp.click('#import-songs-commit-btn');
    await waitForToast(rp, (t) => /3 songs/.test(t.text), 20000);
    // The "Added 3 songs" note shows as the songs are written (the write is not awaited, so the app works offline);
    // the shared copy lands a moment later, so this reads it until it is there (up to 10 s) before checking its capitals.
    let fixedIn = false;
    for (const until = Date.now() + 10000; Date.now() < until && !fixedIn;) { fixedIn = !!(await libRow(B, NEW)) && !(await libRow(B, OLD)); if (!fixedIn) await rp.waitForTimeout(250); }
    assert.ok(fixedIn, 'the pasted old capitals came in fixed');

    // ── 2. The Songs tab: Find missing details (3) → saved as it checks → What's left to add. ──
    await J.openTab(rp, 'songs', '#song-search');
    await rp.waitForFunction(() => document.getElementById('songs-find-missing')?.textContent === 'Find missing details (3)', null, { timeout: 10000 });
    assert.equal(flat(await rp.innerText('#songs-missing-note')), "See what's left", 'ONE-COUNT: the list is one tap away');
    await shot(rp, mode + '-1-songs-find-3');
    await rp.click('#songs-find-missing');
    // LOOKUP-CENTER (Rich, Dec 12): while it checks, the panel is in the middle of the screen, not down low like a menu.
    const midOf = () => rp.evaluate(() => { const c = document.querySelector('#oot-bulk > *'); const r = c.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - innerHeight / 2); });
    assert.ok(await midOf() < 40, 'the checking panel is centred');
    await shot(rp, mode + '-1b-checking-centred');
    // BULK-SAVE-AS-YOU-GO (request 327): the found detail is saved as its song is checked; no Fill needed.
    await rp.waitForSelector('#oot-bulk .bk-still', { timeout: 60000 });
    assert.equal(flat(await rp.innerText('#oot-bulk .bk-prog')), 'Checked 3 of 3 songs. Saved 1 detail in 1 song.');
    assert.equal(seen.yt, 0, 'no YouTube search');
    assert.equal(await rp.locator('#oot-bulk .bk-fill').count(), 0, 'nothing waits on a choice, so no Fill button');
    await shot(rp, mode + '-1c-bulk-fill-button');
    await rp.click('#oot-bulk .bk-still');
    await rp.waitForSelector('#oot-still .sm-row');
    await rp.waitForFunction(() => /^Filled 1 detail in 1 song · 3 songs have details left to add\.$/.test(document.querySelector('#oot-still .sm-head')?.textContent || ''), null, { timeout: 10000 });
    const rows = async () => (await rp.locator('#oot-still .sm-row').allInnerTexts()).map(flat);
    assert.deepEqual(await rows(), [
      NEW + ' Find online Length BPM · Tap tempo Lyrics page',
      'Harbor Lights Find online BPM · Tap tempo Lyrics page',
      'Paper Moon Waltz Find online Length BPM · Tap tempo Lyrics page']);
    assert.equal(flat(await rp.innerText('#oot-still .sm-sub')), 'Each song shows only what it still needs. Tap a detail to add it yourself, or Find missing details below checks all 3 online.');
    assert.equal(flat(await rp.innerText('#oot-still .sm-again')), 'Find missing details (3)', 'ONE-COUNT: the same number as the list');
    await shot(rp, mode + '-2-still-missing');
    // What wasn't found is remembered on the song's details record.
    const paper = await libRow(B, 'Paper Moon Waltz');
    let det = (await listDocs(testEnv, `bands/${B}/songdetails`))[String(paper.id)] || {};
    assert.deepEqual([det.lookup?.checked, det.lookup?.notFound], [['dur', 'bpm', 'lyrics'], ['dur', 'bpm', 'lyrics']]);

    // ── 3. ONE-COUNT (request 341): header, button and list all say 3; See what's left opens the list. ──
    await rp.click('#oot-still .sm-close');
    await J.openTab(rp, 'songs', '#song-search');
    await rp.waitForSelector('#songs-missing-note:not([hidden])');
    assert.equal(flat(await rp.innerText('#songs-find-missing')), 'Find missing details (3)', 'ONE-COUNT: the button stays, counting songs still missing a detail');
    assert.match(flat(await rp.innerText('#lib-count')), /· 3 need details$/, 'the header says the same 3');
    assert.equal(flat(await rp.innerText('#songs-missing-note')), "See what's left");
    await shot(rp, mode + '-3-songs-quiet-line');
    await rp.click('#songs-missing-note .smn-review');
    await rp.waitForSelector('#oot-still .sm-row');
    assert.equal(flat(await rp.innerText('#oot-still .sm-head')), '3 songs have details left to add.');

    // ── 4. Fill in Paper Moon Waltz by hand: length, tap tempo, lyrics page, Save → back, the row is gone. ──
    await rp.locator('#oot-still .sm-row', { hasText: 'Paper Moon Waltz' }).locator('.sm-chip[data-f="dur"]').click();
    await rp.waitForSelector('#song-info-modal.on');
    await rp.waitForFunction(() => document.activeElement && document.activeElement.id === 'si-dur', null, { timeout: 5000 });
    assert.equal(await rp.isVisible('#oot-still'), false, 'the list steps aside while he fills the song in');
    await rp.keyboard.type('310');   // the length field formats 3:10
    assert.equal(await rp.inputValue('#si-dur'), '3:10');
    for (let i = 0; i < 5; i++) { await rp.click('#si-tap-tempo'); if (i < 4) await rp.waitForTimeout(500); }
    const tapped = Number(await rp.inputValue('#si-bpm'));
    assert.ok(tapped >= 105 && tapped <= 135, 'tapped about 120 BPM: ' + tapped);
    assert.match(flat(await rp.innerText('#si-tap-tempo')), /^Tap$/);
    await rp.locator('#si-tap-tempo').scrollIntoViewIfNeeded();
    await shot(rp, mode + '-4-tap-tempo');
    await rp.fill('#si-bpm', '118');   // he settles on the band's own tempo by typing it
    await rp.fill('#si-lyrics', 'https://lyrics.example.test/the-tidewaters/paper-moon-waltz');
    await rp.click('#si-save-btn');
    await rp.waitForSelector('#oot-still .sm-row', { state: 'visible' });
    await rp.waitForFunction(() => /^2 songs have details left to add\./.test(document.querySelector('#oot-still .sm-head')?.textContent || ''), null, { timeout: 10000 });
    assert.equal(await rp.locator('#oot-still .sm-row', { hasText: 'Paper Moon Waltz' }).count(), 0, 'the row dropped off');
    for (let i = 0; i < 40; i++) { det = (await listDocs(testEnv, `bands/${B}/songdetails`))[String(paper.id)] || {}; if (det.lyrics) break; await rp.waitForTimeout(250); }
    assert.deepEqual(det.lookup?.checked, ['dur', 'bpm', 'lyrics'], 'Save keeps the memory (same title, artist, recording)');
    assert.deepEqual([det.dur, det.bpm, det.lyrics], ['3:10', 118, 'https://lyrics.example.test/the-tidewaters/paper-moon-waltz']);
    await shot(rp, mode + '-5-row-dropped');
    await rp.click('#oot-still .sm-close');
    // The quiet line counts two now; a filled-in song has no Find missing details and no read-only summary.
    await J.openTab(rp, 'songs', '#song-search');
    await rp.waitForFunction(() => document.getElementById('songs-find-missing')?.textContent === 'Find missing details (2)');
    assert.match(flat(await rp.innerText('#lib-count')), /· 2 need details$/);
    await openSong(rp, 'Paper Moon Waltz');
    await songMenu(rp);
    assert.equal(await rp.locator('.song-menu .sd-findmissing').count(), 0, 'nothing blank: no Find missing details');
    await rp.click('.song-menu .songs-sheet-x');
    assert.equal(await rp.locator('#song-info-modal .sd-fact').count(), 0, 'SONG-EDITOR-ONE: values shown once, in the fields');
    assert.equal(await rp.isVisible('#song-info-modal .sd-practice'), false, 'no practice recording: no button to open one');
    assert.deepEqual((await rp.locator('#song-info-modal .sd-adds button').allInnerTexts()).map(flat), ['+ Setlist', '+ Rehearsal']);
    for (const sel of ['.sd-add-setlist', '.sd-add-reh', '.sd-lyrics']) {
      const cut = await rp.$eval('#song-info-modal ' + sel, (b) => b.scrollWidth > b.clientWidth + 1);   // measures the label (page.evaluate)
      assert.equal(cut, false, sel + ' is not cut off at 390 px');
    }
    await shot(rp, mode + '-6-song-editor');
    await rp.click('#song-info-modal button[aria-label="Close song details"]');
    await openSong(rp, 'Harbor Lights');
    assert.match(await songMenuText(rp, '.sd-findmissing'), /^Find missing details/, 'a blank: Find missing details is offered');
    await rp.click('#song-info-modal button[aria-label="Close song details"]');

    // ── 5. A setlist with its own copy of the old title. ──
    await J.openTab(rp, 'sets', '#sll');
    await rp.locator('#sc-sets button', { hasText: /^\+ Add setlist$/ }).first().click();
    await rp.fill('#r636-setlist-name', 'Friday set');
    await rp.click('#r636-create-save');
    await rp.waitForSelector('#r639-empty-add-songs', { state: 'visible', timeout: 15000 });
    await openSong(rp, NEW);
    await rp.click('#song-info-modal .sd-add-setlist');
    await rp.waitForSelector('#oot-song-pick .sp-add');
    await rp.click('#oot-song-pick button.sp-row');   // tick it (ADD-MULTI: nothing is ticked at first)
    await rp.click('#oot-song-pick .sp-add');
    await waitForToast(rp, (t) => t.text === 'Added to Friday set');
    await rp.click('#song-info-modal button[aria-label="Close song details"]');
    let setl = Object.values(await listDocs(testEnv, `bands/${B}/setlists`)).find((s) => s.name === 'Friday set');
    for (let i = 0; i < 20 && !(setl?.songs || []).length; i++) { await rp.waitForTimeout(250); setl = Object.values(await listDocs(testEnv, `bands/${B}/setlists`)).find((s) => s.name === 'Friday set'); }
    assert.equal(setl.songs[0].t, NEW);

    // ── 6. CAPS-AUTO: old capitals saved before Dec 8 (seeded, named above) are fixed by themselves. ──
    await J.openTab(rp, 'home', '#home-menu-btn');
    const libs = await listDocs(testEnv, `bands/${B}/library`), sets = await listDocs(testEnv, `bands/${B}/setlists`);
    const libId = Object.keys(libs).find((k) => libs[k].title === NEW), setId = Object.keys(sets).find((k) => sets[k].name === 'Friday set');
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(`bands/${B}/library/${libId}`).update({ title: OLD });
      await db.doc(`bands/${B}/setlists/${setId}`).update({ songs: sets[setId].songs.map((x, i) => (i === 0 ? { ...x, t: OLD } : x)) });
    });
    await J.openTab(rp, 'songs', '#song-search');
    await waitForToast(rp, (t) => t.text === 'Fixed old capitals: ' + OLD + ' → ' + NEW, 20000);
    let fixed = await libRow(B, NEW);
    for (let i = 0; i < 20 && !fixed; i++) { await rp.waitForTimeout(250); fixed = await libRow(B, NEW); }
    assert.ok(fixed && !(await libRow(B, OLD)), 'Songs has the fixed title');
    setl = Object.values(await listDocs(testEnv, `bands/${B}/setlists`)).find((s) => s.name === 'Friday set');
    assert.equal(setl.songs[0].t, NEW, 'the setlist\'s copy is fixed');
    await songsMenu(rp);
    assert.equal(flat(await rp.locator('.songs-sheet-btn.ss-stillmissing .songs-sheet-btn-label').innerText()), "What's left to add (2)");
    assert.equal(await rp.locator('.songs-sheet-btn.ss-fixcaps').count(), 0, 'nothing left to fix: no Fix capitals entry');
    await shot(rp, mode + '-7-songs-menu');
    await rp.click('#songs-action-sheet .songs-sheet-x');
    // The lookup memory survived the capitals fix (capitals don't count as a new title).
    await J.openTab(rp, 'songs', '#song-search');
    assert.equal(flat(await rp.innerText('#songs-find-missing')), 'Find missing details (2)', 'one number: the same 2 as the menu');

    // ── 7. Sam's phone. ──
    await J.openTab(sp, 'songs', '#song-search');
    await sp.waitForFunction((t) => document.getElementById('library-list').innerText.includes(t), NEW, { timeout: 15000 });
    assert.doesNotMatch(await sp.innerText('#library-list'), /Don'T/);
    await J.openTab(sp, 'sets', '#sll');
    await sp.waitForFunction((t) => document.getElementById('sll').innerText.includes('Friday set'), null, { timeout: 15000 });
    await sp.locator('#sll', { hasText: 'Friday set' }).getByText('Friday set').first().click();
    await sp.waitForFunction((t) => (document.getElementById('sc-sets').innerText || '').includes(t), NEW, { timeout: 15000 });
    assert.doesNotMatch(await sp.innerText('#sc-sets'), /Don'T/);
    await shot(sp, mode + '-9-sam-setlist');
    await songsMenu(sp);
    assert.equal(flat(await sp.locator('.songs-sheet-btn.ss-stillmissing .songs-sheet-btn-label').innerText()), "What's left to add (2)");
    assert.equal(await sp.locator('.songs-sheet-btn.ss-fixcaps').count(), 0, 'Fix capitals is the leaders\'');

    assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
    await rich.ctx.close(); await sam.ctx.close();
  });
}
