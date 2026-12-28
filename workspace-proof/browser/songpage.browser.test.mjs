// SONG-PAGE (the bandleader, Dec 27; requests 484 and 487): "the song detail would be song name artist length of the
// song then the other information like beats per minute key then the notes then the links", everything else in the ⋮;
// "Take add to setlist and add to rehearsal out of the drop-down menu put that back on the detail page above notes but
// make the buttons a little smaller"; "if play along is for practice you need to say that somehow".
// Kit leads Copper Lane (a fictional band) and adds two songs; Sam joins with Kit's invite link on a second phone.
//   SPG1 Kit opens a new song: the page is in that order, the two Add buttons are small, the ⋮ has two groups; lyrics are
//        added from it; Practice this song asks for the YouTube link and goes to its box; Edit name or artist shows the
//        two boxes, and the new name shows after Save.
//   SPG2 Sam, a musician, sees the same page and menu without Delete song….
//   SPG3 Help's search says what each thing is; Take me there opens the song's ⋮ with the item ringed.
//   SPG4 Find a lyrics page belongs to the song it was opened on: gone on the next song and on Add new song, and a late
//        answer or save touches nothing.
//   SPG5 the links: the same link saved in both places opens an empty second box; an emptied link stays gone after a
//        reload and on Sam's phone; one nobody touched is never lost; the words under the box are true.
//   SPG6 a pasted link that isn't saved yet: the ⋮ says to tap Save first. A blank name is shown, not only refused.
//   SPG7 no signal: Couldn't check for lyrics, tapped, then × (or Back) closes the menu the first time.
//   SPG8 Take me there, then Add new song: no empty Song options; the next saved song still shows it.
//   SPG9 Edit lyrics says who last edited them, and when.
// Shortcuts a customer can't take (named, per CLAUDE.md): emulator accounts and the test build (`?accounts=1`); positions
// and sizes are measured with page.evaluate; SPG4 stands in for the online lyrics lookup (_ootLkSuggest) and calls its
// late answer by hand; SPG5 reads the saved records as an administrator and writes one old-style song that way (a link
// kept only in the Songs list, as songs from before had); SPG7 turns the phone's connection off; screenshots (OOT_VER_SHOTS only) switch the theme with toggleDarkMode.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openHomeMenu, songMenu, songMenuText } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, kit, sam;
const J = journeys(() => server);
const SHOTS = process.env.OOT_VER_SHOTS || '';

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

/** Dark and light, 412 and 360 wide: the page as it is. */
async function shots(page, name) {
  if (!SHOTS) return;
  for (const w of [412, 360]) for (const light of [false, true]) {
    await page.setViewportSize({ width: w, height: w === 412 ? 915 : 800 });
    if ((await page.evaluate(() => document.body.classList.contains('light'))) !== light) await page.evaluate(() => toggleDarkMode());
    await page.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || !t.getClientRects().length || getComputedStyle(t).opacity === '0' || getComputedStyle(t).display === 'none'; }, null, { timeout: 9000 }).catch(() => {});
    await page.$eval('#song-info-scroll-body', (b) => { b.scrollTop = 0; });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/songpage-${name}-${w}-${light ? 'light' : 'dark'}.png` });
  }
  if (await page.evaluate(() => document.body.classList.contains('light'))) await page.evaluate(() => toggleDarkMode());
  await page.setViewportSize({ width: 412, height: 915 });
}
async function addSong(page, title, artist, facts = {}) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });   // Add new song shows its boxes from the start
  assert.equal(await page.isVisible('#si-adds'), false, 'nothing to add to a setlist yet');
  await page.fill('#si-title-edit', title); await page.fill('#si-artist-edit', artist);
  for (const [id, v] of Object.entries(facts)) await page.fill('#' + id, v);
  if (title === 'Harbor Lights') await shots(page, 'add');
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-facts');
  await page.waitForTimeout(400);
}
const closeSong = (page) => page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
const labels = (page) => page.$$eval('.song-menu .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim()));
const box = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; });

test('SPG1 the page reads name, facts, Add to, Notes, links; the ⋮ has the rest', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  kit = await J.phone('SPG-kit', [], null, { viewport: { width: 412, height: 915 } });
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  sam = await J.phone('SPG-sam', [], null, { viewport: { width: 412, height: 915 } });
  await J.join(sam, await J.inviteLink(kit.page), 'Sam Reyes', 'sam@copperlane.example.test', 'Copper Lane');
  const k = kit.page;
  await addSong(k, 'Midnight Ferry', 'June Avenue');
  await addSong(k, 'Harbor Lights', 'The Tidewater Kings', { 'si-dur': '4:12', 'si-bpm': '118', 'si-key': 'Am', 'si-lyrics': 'https://lyrics.example.test/harbor-lights', 'si-notes': 'Riff twice before the vocal. Drums drop out for the bridge; back in on 4. Hold the last chorus twice.' });

  await openSong(k, 'Midnight Ferry');
  assert.equal(await k.innerText('#si-title'), 'Midnight Ferry');
  assert.ok(await k.isVisible('#si-artist-display'));
  assert.equal(await k.innerText('#si-artist-display'), 'June Avenue');
  assert.equal(await k.isVisible('#si-names'), false, 'the name is in the header, not again in boxes');
  for (const w of [412, 360]) {
    await k.setViewportSize({ width: w, height: 915 });
    await k.waitForTimeout(300);
    const at = {}; for (const id of ['si-dur', 'si-bpm', 'si-key', 'si-ts', 'si-vocal', 'si-keys-toggle', 'si-adds', 'si-notes', 'si-yt', 'si-lyrics', 'si-rec-add']) at[id] = await box(k, '#' + id);
    for (const [a, b] of [['si-dur', 'si-bpm'], ['si-key', 'si-ts'], ['si-vocal', 'si-keys-toggle']]) {
      assert.ok(at[a].right < at[b].x && Math.abs((at[a].y + at[a].h / 2) - (at[b].y + at[b].h / 2)) < 6, a + ' beside ' + b + ' at ' + w);
    }
    const down = ['si-dur', 'si-key', 'si-vocal', 'si-adds', 'si-notes', 'si-yt', 'si-lyrics', 'si-rec-add'];
    for (let i = 1; i < down.length; i++) assert.ok(at[down[i]].y >= at[down[i - 1]].bottom - 1, down[i] + ' below ' + down[i - 1] + ' at ' + w);
    const s = await box(k, '#si-adds .sd-add-setlist'), r = await box(k, '#si-adds .sd-add-reh'), mo = await box(k, '#song-info-modal .mo');
    assert.ok(s.h >= 44 && r.h >= 44, 'easy to tap');
    assert.ok(Math.abs(s.y - r.y) < 1 && r.right < mo.right - 40, 'side by side, not the full width, at ' + w);
    assert.equal(await k.$eval('#song-info-scroll-body', (b) => b.scrollWidth <= b.clientWidth + 1), true, 'nothing runs off the side at ' + w);
    for (const sel of ['#si-tap-tempo', '#song-info-modal .sd-lyrics', '#si-yt-icon']) { const b = await box(k, sel); assert.ok(b.h >= 44 && b.w >= 44, sel + ' is easy to tap: ' + JSON.stringify(b)); }
  }
  await k.setViewportSize({ width: 412, height: 915 });
  assert.equal(await k.isVisible('#song-info-modal .sd-practice'), false, 'no recording: no button to open one');
  await shots(k, 'new');

  await songMenu(k);
  await k.waitForSelector('.song-menu .sd-lyr-add');
  assert.deepEqual(await k.$$eval('.song-menu .sm-group', (e) => e.map((x) => x.textContent)), ['Lyrics', 'This song']);
  assert.deepEqual(await labels(k), ['Add lyrics', 'Import a chord file', 'Practice this song', 'How lyrics work', 'Find missing details', 'Edit name or artist', 'Send feedback', 'Delete song…']);
  assert.equal(await k.locator('.song-menu .sd-add-setlist, .song-menu .sd-add-reh').count(), 0, 'the Add buttons are on the page only');
  await shots(k, 'menu-new');
  await k.click('.song-menu .sd-lyr-add');
  await k.fill('#oot-lyred .lyr-text', '[Verse 1]\nThe ferry leaves at midnight\nWith nobody on the deck');
  await k.click('#oot-lyred .lyr-save');
  await waitForToast(k, (t) => t.text === 'Lyrics saved for Midnight Ferry');
  await songMenu(k);
  await k.waitForSelector('.song-menu .sd-lyr-edit');   // the menu knows at once
  assert.equal((await labels(k)).slice(0, 3).join(), 'Edit lyrics,Set lyrics to scroll,Practice this song');
  await k.click('.song-menu .songs-sheet-x');
  assert.equal(await songMenuText(k, '.sd-lyr-nolink'), 'Practice this song Add a YouTube link first. Tap to add it');
  await songMenu(k, '.sd-lyr-nolink');
  await k.waitForFunction(() => document.activeElement && document.activeElement.id === 'si-yt');
  await k.keyboard.type('https://youtu.be/hrbrLights1');
  await k.click('#si-save-btn');
  await k.waitForSelector('#song-info-modal.on', { state: 'hidden' });
  await openSong(k, 'Midnight Ferry');
  // One link, one box. The same link in both (how songs were saved before today) shows once; nothing saved is lost.
  const saveBoth = async (yt, other) => {
    if (yt) await k.fill('#si-yt', yt);
    if (await k.isVisible('#si-rec-add')) await k.click('#si-rec-add');
    await k.fill('#si-practice', other);
    await k.click('#si-save-btn'); await k.waitForSelector('#song-info-modal.on', { state: 'hidden' });
    await openSong(k, 'Midnight Ferry');
  };
  assert.equal(await k.isVisible('#si-practice'), false, 'the second link waits behind its button');
  assert.equal(await k.innerText('#si-rec-add b'), 'Add another recording');
  await saveBoth('', 'https://www.youtube.com/watch?v=hrbrLights1');
  assert.equal(await k.isVisible('#si-practice'), false, 'the same recording twice shows once');
  assert.equal((await saved('Midnight Ferry')).det.practice, 'https://www.youtube.com/watch?v=hrbrLights1', 'and nothing was deleted');
  await saveBoth('', 'https://drive.google.com/file/d/ownTake/view');
  assert.ok(await k.isVisible('#si-practice') && await k.isVisible('#song-info-modal .sd-practice'));
  assert.equal(await k.innerText('#si-practice-hint'), 'Just for listening. Opens in Google Drive.');
  await k.locator('#si-rec').scrollIntoViewIfNeeded(); if (SHOTS) await k.screenshot({ path: SHOTS + '/songpage-another.png' });
  await saveBoth('', '');
  assert.equal(await k.isVisible('#si-practice'), false, 'cleared: back behind its button');
  assert.equal(await songMenuText(k, '.sd-lyr-play'), 'Practice this song Lyrics scroll with the recording');

  // How lyrics work: what is done for this song; a Watch button only for a filmed lesson; Back returns to the song's menu.
  await songMenu(k, '.sd-lyr-how');
  await k.waitForSelector('#oot-lyrhow .lh-step');
  assert.deepEqual(await k.$$eval('#oot-lyrhow .lh-text b', (e) => e.map((x) => x.textContent)), ['Add lyrics', 'Set lyrics to scroll', 'Practice this song', 'Stage mode']);
  assert.equal(await k.locator('#oot-lyrhow .lh-done').count(), 1, 'lyrics are in; not set to scroll yet');
  assert.match(await k.innerText('#oot-lyrhow'), /Words off\? You can move them all earlier or later\./);
  const filmed = await k.evaluate(() => ['lyrics-timing', 'play-along', 'stage-mode'].filter((id) => OOT_HELP.byId(OOT_HELP.TUTORIALS, id).file));
  assert.deepEqual(await k.$$eval('#oot-lyrhow .lh-watch', (e) => e.map((x) => x.getAttribute('data-l'))), filmed);
  assert.equal(await k.$eval('#oot-lyrhow .oot-sheet-card', (c) => c.scrollWidth <= c.clientWidth + 1), true);
  await shots(k, 'how');
  await k.click('#oot-lyrhow .lh-back');
  await k.waitForSelector('#oot-lyrhow', { state: 'detached' });
  await k.waitForSelector('.song-menu .sd-lyr-how');   // the menu it was opened from (CLOSE-BACK-ALL), over the song
  await k.click('.song-menu .sd-lyr-how'); await k.waitForSelector('#oot-lyrhow'); await k.waitForTimeout(400);
  await k.goBack();   // the phone's own Back
  await k.waitForSelector('#oot-lyrhow', { state: 'detached' });
  assert.ok(await k.isVisible('#song-info-modal.on'), 'still on the song');
  await k.waitForSelector('.song-menu .songs-sheet-x'); await k.click('.song-menu .songs-sheet-x');
  // A filmed lesson plays over the page and closes back onto it (the file is named here; the lessons aren't filmed yet).
  const wasFile = await k.evaluate(() => { const l = OOT_HELP.byId(OOT_HELP.TUTORIALS, 'lyrics-timing'), w = [l.file, l.len]; if (!l.file) { l.file = 'tutorials/overview'; l.len = '1:10'; } return w; });
  await songMenu(k, '.sd-lyr-how');
  await k.click('#oot-lyrhow .lh-watch[data-l="lyrics-timing"]');
  await k.waitForSelector('#oot-help .hlp-card.hlp-playing');
  await k.locator('#oot-help [aria-label^="Close"]').first().click();
  await k.waitForTimeout(500);
  if (await k.isVisible('#oot-help')) await k.locator('#oot-help [aria-label^="Close"]').first().click();
  await k.waitForSelector('#oot-help', { state: 'hidden' });
  assert.ok(await k.isVisible('#oot-lyrhow'), 'back on How lyrics work');
  await k.evaluate((w) => { const l = OOT_HELP.byId(OOT_HELP.TUTORIALS, 'lyrics-timing'); l.file = w[0]; l.len = w[1]; }, wasFile);
  await k.click('#oot-lyrhow .lh-back');
  await k.waitForSelector('.song-menu .songs-sheet-x'); await k.click('.song-menu .songs-sheet-x');

  await songMenu(k, '.sd-names');
  await k.waitForFunction(() => document.activeElement && document.activeElement.id === 'si-title-edit');
  assert.ok(await k.isVisible('#si-artist-edit'));
  await shots(k, 'names');
  await k.fill('#si-title-edit', 'Midnight Ferry Home');
  await k.click('#si-save-btn');
  await k.waitForSelector('#song-info-modal.on', { state: 'hidden' });
  await openSong(k, 'Midnight Ferry Home');
  assert.equal(await k.isVisible('#si-names'), false, 'the boxes are put away again');
  await closeSong(k);
  await openSong(k, 'Harbor Lights');
  assert.equal(await k.getAttribute('#song-info-modal .sd-lyrics', 'aria-label'), 'Open the lyrics page');
  await shots(k, 'full');
  await closeSong(k);
});

test('SPG2 a musician sees the same page and menu, without Delete', async () => {
  const p = sam.page;
  await openSong(p, 'Midnight Ferry Home');
  assert.equal(await p.innerText('#si-title'), 'Midnight Ferry Home');
  await songMenu(p);
  await p.waitForSelector('.song-menu .sd-lyr-play');
  const l = await labels(p);
  assert.ok(l.includes('Practice this song') && l.includes('Edit lyrics') && !l.some((x) => /Delete/.test(x)), l.join());
  await shots(p, 'menu');
  await p.click('.song-menu .songs-sheet-x');
  await closeSong(p);
});

test('SPG3 Help says what each thing means and takes you to it', async () => {
  const p = sam.page;
  await J.openTab(p, 'home', '#home-menu-btn');
  await openHomeMenu(p);
  await p.locator('.songs-sheet-btn', { hasText: /^\W*Help/ }).first().click();
  const said = async (q) => { await p.fill('#hlp-find-input', q); await p.waitForSelector('#oot-help .hlp-ff'); return p.locator('#oot-help .hlp-ff').first().innerText(); };
  assert.match(await said('practice recording'), /^Another recording\n[^]*If your version is in the YouTube link, you don’t need it\./);
  await shots(p, 'help-search');
  assert.match(await said('youtube link'), /The version your band plays\. Practice uses it\./);
  assert.match(await said('how do lyrics work'), /^How lyrics work\n/);
  assert.match(await said('fix the timing'), /^Set lyrics to scroll\n[^]*Tap along with the song once/);
  assert.match(await said('stage mode lyrics'), /^Stage mode\n[^]*while the band plays/);
  assert.match(await said('play along'), /^Practice this song\n[^]*At a gig, use Stage mode\./);   // its old name still finds it
  await p.locator('#oot-help .hlp-ff-go').first().click();
  await p.waitForSelector('#sc-songs.on');
  await p.locator('#library-list .song-lib-card', { hasText: 'Midnight Ferry Home' }).first().click();
  await p.waitForSelector('.song-menu .sd-lyr-play.oot-find-spot', { timeout: 8000 });
});

// ── The fixes from the review of Dec 28 ──
const SAVE = '#si-save-btn', YT1 = 'https://www.youtube.com/watch?v=hrbrLights1', YT2 = 'https://www.youtube.com/watch?v=paperLant22';
const DRIVE = 'https://drive.google.com/file/d/ourTake/view';
/** The song's two saved records (the Songs list row, and its details), read as an administrator. */
async function saved(title, change) {
  const bandId = await kit.page.evaluate(() => _ootBandIdNow());
  let out = null;
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const band = c.firestore().doc('bands/' + bandId);
    const row = (await band.collection('library').get()).docs.find((d) => d.data().title === title);
    const det = band.collection('songdetails').doc(row.id);
    if (change) { await row.ref.set(change.row || {}, { merge: true }); await det.set(change.det || {}, { merge: true }); }
    out = { row: (await row.ref.get()).data(), det: (await det.get()).data() || {} };
  });
  return out;
}
const links = (x, f) => [x.row[f] || '', x.det[f] || ''];
const box3 = (page) => page.evaluate(() => ['si-yt', 'si-lyrics', 'si-practice'].map((id) => document.getElementById(id).value));
const saveSong = async (page) => { await page.click(SAVE); await page.waitForSelector('#song-info-modal.on', { state: 'hidden' }); await page.waitForTimeout(600); };
const dim = (page) => page.$eval(SAVE, (b) => b.disabled || b.getAttribute('aria-disabled') === 'true' || b.classList.contains('oot-save-dim') || parseFloat(getComputedStyle(b).opacity) < 0.9);
async function reload(page) {
  await page.reload(); await page.waitForSelector('#tb-songs', { state: 'visible', timeout: 20000 });
  await page.waitForFunction(() => (window.library || []).length > 1 && Object.keys(window.songDetails || {}).length > 1, null, { timeout: 20000 });
}
/** Reloads, then waits until this phone holds the song's links as they are saved now (its own copy shows first). */
async function reloadTo(page, title) {
  await reload(page);
  const x = await saved(title), want = JSON.stringify(['yt', 'lyrics', 'practice'].map((f) => links(x, f)));
  await page.waitForFunction(([t, w]) => { const s = library.find((q) => q.title === t); if (!s) return false; const d = songDetails[String(s.id)] || {};
    return JSON.stringify(['yt', 'lyrics', 'practice'].map((f) => [s[f] || '', d[f] || ''])) === w; }, [title, want], { timeout: 15000 });
}
const leaveSong = async (page) => { if (await page.locator('.song-menu').count()) { await page.click('.song-menu .songs-sheet-x'); await page.waitForTimeout(300); } await closeSong(page); await page.waitForSelector('#song-info-modal.on', { state: 'hidden' }); };

test('SPG4 Find a lyrics page stays with its own song', { timeout: 120000 }, async () => {
  const k = kit.page;
  await addSong(k, 'Paper Lanterns', 'Coastline Radio', { 'si-yt': YT2 });
  await k.evaluate(() => { window.__wasLk = window._ootLkSuggest; window._ootLkSuggest = () => new Promise((ok, no) => { window.__lkOk = () => ok({ fields: { lyrics: { state: 'found', value: 'https://lyrics.example.test/song-a', source: { name: 'MusicBrainz' } } } }); window.__lkNo = no; }); });
  try {
    await openSong(k, 'Midnight Ferry Home');
    await k.click('#song-info-modal .sd-lyrics'); await k.waitForSelector('#si-lyrfind .lk-busy');
    await k.evaluate(() => window.__lkOk()); await k.waitForSelector('#si-lyrfind .lyr-use');
    // Its button, held from Song A (a tap that lands as the next song opens).
    await k.evaluate(() => { window.__use = document.querySelector('#si-lyrfind .lyr-use'); });
    await leaveSong(k);
    await openSong(k, 'Paper Lanterns');
    assert.equal(await k.locator('#si-lyrfind').count(), 0, 'Song A\'s lookup isn\'t on Song B');
    await k.evaluate(() => window.__use.click()); await k.waitForTimeout(500);
    assert.equal(await k.inputValue('#si-lyrics'), '', 'and its button can\'t fill Song B');
    // An answer (or a failure) that comes after the next song opened.
    for (const how of ['__lkOk', '__lkNo']) {
      await k.click('#song-info-modal .sd-lyrics'); await k.waitForSelector('#si-lyrfind .lk-busy');
      await leaveSong(k); await openSong(k, 'Midnight Ferry Home');
      await k.evaluate((h) => window[h](), how); await k.waitForTimeout(300);
      assert.equal(await k.locator('#si-lyrfind').count(), 0, how + ': the late answer shows nothing here');
      await leaveSong(k); await openSong(k, 'Paper Lanterns');
    }
    await k.click('#song-info-modal .sd-lyrics'); await k.waitForSelector('#si-lyrfind .lk-busy');
    await leaveSong(k);
    await k.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
    await k.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
    await k.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
    assert.equal(await k.locator('#si-lyrfind').count(), 0, 'nor on Add new song');
    await leaveSong(k);
  } finally { await k.evaluate(() => { window._ootLkSuggest = window.__wasLk; }); }
});

test('SPG5a the same link saved in both places: the second box opens empty, and nothing typed loses nothing', { timeout: 120000 }, async () => {
  const k = kit.page;
  await saved('Paper Lanterns', { row: { practice: YT2 }, det: { practice: 'https://youtu.be/paperLant22' } });   // how songs were saved before
  await reloadTo(k, 'Paper Lanterns');
  await openSong(k, 'Paper Lanterns');
  assert.equal(await k.isVisible('#si-rec'), false, 'one recording, shown once');
  await k.click('#si-rec-add');
  assert.equal(await k.inputValue('#si-practice'), '', 'an empty box to paste into');
  assert.ok(await dim(k), 'nothing changed yet, so Save stays dim');
  await k.fill('#si-bpm', '96'); await saveSong(k);
  assert.deepEqual(links(await saved('Paper Lanterns'), 'practice'), [YT2, 'https://youtu.be/paperLant22'], 'opened, left empty: what was saved stays');
  await openSong(k, 'Paper Lanterns');
  await k.click('#si-rec-add'); await k.locator('#si-practice').pressSequentially(DRIVE); await saveSong(k);
  await openSong(k, 'Paper Lanterns');
  assert.equal(await k.inputValue('#si-practice'), DRIVE, 'one clean link');
  assert.equal(await k.innerText('#si-practice-hint'), 'Just for listening. Opens in Google Drive.');
  await leaveSong(k);
});

test('SPG5b a new YouTube link replaces the old one; the old one doesn\'t come back as Another recording', { timeout: 120000 }, async () => {
  const k = kit.page;
  await saved('Paper Lanterns', { row: { practice: YT2, yt: YT2 }, det: { practice: YT2, yt: YT2 } });
  await reloadTo(k, 'Paper Lanterns');
  await openSong(k, 'Paper Lanterns'); await k.fill('#si-yt', YT1); await saveSong(k);
  await reloadTo(k, 'Paper Lanterns'); await openSong(k, 'Paper Lanterns');
  assert.equal(await k.isVisible('#si-rec'), false);
  assert.deepEqual(await box3(k), [YT1, '', '']);
  await leaveSong(k);
});

test('SPG5c an emptied link stays gone, after a reload and on a bandmate\'s phone', { timeout: 180000 }, async () => {
  const k = kit.page, LY = 'https://lyrics.example.test/paper-lanterns';
  await saved('Paper Lanterns', { row: { yt: YT2, lyrics: LY, practice: DRIVE }, det: { yt: YT2, lyrics: LY, practice: DRIVE } });
  await reloadTo(k, 'Paper Lanterns');
  await openSong(k, 'Paper Lanterns'); assert.deepEqual(await box3(k), [YT2, LY, DRIVE]);
  for (const id of ['#si-yt', '#si-lyrics', '#si-practice']) await k.fill(id, '');
  await saveSong(k);
  await openSong(k, 'Paper Lanterns'); assert.deepEqual(await box3(k), ['', '', ''], 'at once');
  await leaveSong(k); await reloadTo(k, 'Paper Lanterns');
  await openSong(k, 'Paper Lanterns'); assert.deepEqual(await box3(k), ['', '', ''], 'after a reload'); await leaveSong(k);
  await reloadTo(sam.page, 'Paper Lanterns'); await openSong(sam.page, 'Paper Lanterns');
  assert.deepEqual(await box3(sam.page), ['', '', ''], 'on Sam\'s phone'); await leaveSong(sam.page);
});

test('SPG5d a link nobody touched is never lost', { timeout: 120000 }, async () => {
  await reload(sam.page);
  const k = kit.page, LY = 'https://lyrics.example.test/paper-lanterns';
  await saved('Paper Lanterns', { row: { yt: YT2, lyrics: '', practice: '' }, det: { yt: '', lyrics: '', practice: '' } });   // kept only in the Songs list
  await reloadTo(k, 'Paper Lanterns');
  await openSong(k, 'Paper Lanterns'); assert.deepEqual(await box3(k), [YT2, '', '']);
  // Sam adds the lyrics page while Kit has the song open.
  await openSong(sam.page, 'Paper Lanterns'); await sam.page.fill('#si-lyrics', LY); await saveSong(sam.page);
  await k.waitForFunction((u) => Object.values(songDetails).some((d) => d.lyrics === u), LY, { timeout: 10000 });
  await k.fill('#si-bpm', '104'); await saveSong(k);
  await reloadTo(k, 'Paper Lanterns'); await openSong(k, 'Paper Lanterns');
  assert.deepEqual(await box3(k), [YT2, LY, ''], 'both are still there');
  assert.equal(await k.inputValue('#si-bpm'), '104');
  await leaveSong(k);
});

test('SPG5e the words under Another recording say when Practice uses it', { timeout: 120000 }, async () => {
  const k = kit.page;
  await saved('Paper Lanterns', { row: { yt: '', practice: '' }, det: { yt: '', practice: YT2 } });
  await reloadTo(k, 'Paper Lanterns');
  await openSong(k, 'Paper Lanterns');
  assert.equal(await k.innerText('#si-practice-hint'), 'Practice this song plays this one, because the YouTube link is empty. Opens in YouTube.');
  await k.locator('#si-rec').scrollIntoViewIfNeeded(); if (SHOTS) { await k.waitForTimeout(3500); await k.screenshot({ path: SHOTS + '/songpage-hint.png' }); }
  await k.fill('#si-yt', YT1); await k.keyboard.press('Tab');
  assert.equal(await k.innerText('#si-practice-hint'), 'Just for listening. Opens in YouTube.');
  await saveSong(k);
});

test('SPG6 a link that isn\'t saved yet: the menu says to tap Save first', { timeout: 120000 }, async () => {
  const k = kit.page;
  await reload(k);
  await addSong(k, 'Slow Tide Home', 'The Tidewater Kings');
  await openSong(k, 'Slow Tide Home'); await songMenu(k, '.sd-lyr-add');
  await k.fill('#oot-lyred .lyr-text', 'Slow tide carry me home\nSlow tide carry me on'); await k.click('#oot-lyred .lyr-save');
  await waitForToast(k, (t) => t.text === 'Lyrics saved for Slow Tide Home');
  await k.fill('#si-yt', YT1);
  await songMenu(k);
  await k.waitForSelector('.song-menu .sd-lyr-edit');
  assert.match(await k.innerText('.song-menu'), /Practice this song\s+You added a link\. Tap Save first/);
  if (SHOTS) await k.screenshot({ path: SHOTS + '/songpage-savefirst.png' });
  await k.click('.song-menu .songs-sheet-x'); await saveSong(k);
  await openSong(k, 'Slow Tide Home');
  assert.equal(await songMenuText(k, '.sd-lyr-play'), 'Practice this song Lyrics scroll with the recording');
  await leaveSong(k);
});

test('SPG6b a blank name: Save shows its box, not only a refusal', { timeout: 120000 }, async () => {
  const k = kit.page;
  await reload(k); await openSong(k, 'Slow Tide Home');
  await songMenu(k, '.sd-names'); await k.fill('#si-title-edit', '');
  await k.locator('#si-links').scrollIntoViewIfNeeded(); await k.locator('#si-notes').focus();
  await k.click(SAVE);
  await waitForToast(k, (t) => t.text === 'Song title is required.');
  await k.waitForFunction(() => document.activeElement && document.activeElement.id === 'si-title-edit');
  await k.waitForTimeout(200);
  const at = await box(k, '#si-title-edit'), top = await box(k, '#song-info-scroll-body');
  assert.ok(at.y >= top.y - 1 && at.bottom <= 915, 'on screen: ' + JSON.stringify([at, top]));
  // Hidden altogether (SHORTCUT: put away by hand; the app shows it for a saved song only after Edit name or artist).
  await k.evaluate(() => { document.getElementById('si-names').hidden = true; }); await k.click(SAVE);
  await k.waitForSelector('#si-title-edit', { state: 'visible', timeout: 3000 });
  await k.fill('#si-title-edit', 'Slow Tide Home'); await k.fill('#si-artist-edit', 'Tidewater Kings'); await saveSong(k);
});

test('SPG7 Couldn\'t check for lyrics, tapped: × and Back each close the menu the first time', { timeout: 180000 }, async () => {
  const k = kit.page;
  await reload(k);
  for (const [title, way] of [['No Signal Blues', 'x'], ['No Signal Waltz', 'back']]) {
    await addSong(k, title, 'June Avenue');
    await kit.ctx.setOffline(true);
    try {
      await openSong(k, title); await songMenu(k);
      await k.waitForSelector('.song-menu .sd-lyr-again', { timeout: 20000 });
      await k.click('.song-menu .sd-lyr-again');
      await k.waitForSelector('.song-menu'); await k.waitForTimeout(way === 'x' ? 400 : 2000);
      if (way === 'x') await k.click('.song-menu .songs-sheet-x'); else await k.goBack();
      await k.waitForTimeout(1200);
      assert.equal(await k.locator('.song-menu').count(), 0, way + ' closes it, once');
      assert.ok(await k.isVisible('#song-info-modal.on'), 'on the song');
      await closeSong(k);
    } finally { await kit.ctx.setOffline(false); }
    await k.waitForTimeout(500);
  }
});

test('SPG8 Take me there, then Add new song: no empty Song options over the form', { timeout: 120000 }, async () => {
  const p = sam.page;
  await reload(p);
  await J.openTab(p, 'home', '#home-menu-btn'); await openHomeMenu(p);
  await p.locator('.songs-sheet-btn', { hasText: /^\W*Help/ }).first().click();
  await p.fill('#hlp-find-input', 'play along'); await p.waitForSelector('#oot-help .hlp-ff');
  await p.locator('#oot-help .hlp-ff-go').first().click(); await p.waitForSelector('#sc-songs.on');
  await p.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await p.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await p.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await p.waitForTimeout(1200);
  assert.equal(await p.locator('.oot-action-backdrop').count(), 0, 'nothing over the form');
  await closeSong(p); await p.waitForSelector('#song-info-modal.on', { state: 'hidden' });
  if (await p.locator('.oot-action-backdrop').count()) await p.click('.oot-action-backdrop .songs-sheet-x');
  await p.locator('#library-list .song-lib-card', { hasText: 'Midnight Ferry Home' }).first().click();
  await p.waitForSelector('.song-menu .sd-lyr-play.oot-find-spot', { timeout: 8000 });
  await p.click('.song-menu .songs-sheet-x'); await closeSong(p);
});

test('SPG9 Edit lyrics says who last edited them, and when', { timeout: 120000 }, async () => {
  const p = sam.page, day = await p.evaluate(() => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
  await reload(p);
  await openSong(p, 'Midnight Ferry Home'); await songMenu(p, '.sd-lyr-edit');
  await p.waitForSelector('#oot-lyred .lyr-by', { state: 'visible', timeout: 5000 });
  assert.equal(await p.innerText('#oot-lyred .lyr-by'), 'Last edited by Kit Lane · ' + day);
  if (SHOTS) { await p.waitForTimeout(3500); await p.screenshot({ path: SHOTS + '/songpage-editedby.png' }); }
  await p.click('#oot-lyred .lyr-close'); await p.waitForSelector('#oot-lyred', { state: 'detached' });
  await p.waitForTimeout(400); if (await p.locator('.song-menu').count()) await p.click('.song-menu .songs-sheet-x');
  await openSongAdd(p);
  assert.equal(await p.isVisible('#oot-lyred .lyr-by'), false, 'nobody has edited it: no line');
});
async function openSongAdd(p) { await closeSong(p); await openSong(p, 'Harbor Lights'); await songMenu(p, '.sd-lyr-add'); await p.waitForSelector('#oot-lyred .lyr-text'); }
