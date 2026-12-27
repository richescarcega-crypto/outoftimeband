// STAGE-LYRICS, songs with no tempo (Rich, Dec 24: "notification letting members know that songs don't have bpm and
// therefore the lyric scroll is compromised… some might not care and chose to ignore"). Kit leads Lamp Lane.
//   TMP1 (STAGE-GIG-DUPES: with lengths missing too, one card "Missing details: 1 tempo, 3 lengths", Fix asks which):
//         the setlist's quiet line counts only songs that matter (Quiet Pier has lyrics; Lamp Street has none and the
//         setlist hasn't been on stage); "Don't remind me for this setlist" hides it; after the setlist is opened in
//         Stage mode, Lamp Street matters too and the line comes back.
//   TMP2: Stage mode, before Start: the no-tempo line; Tap tempo for tonight gives this phone a click and is never saved
//         to the band; Start is never blocked.
//   TMP3: Fix: Find tempos (the app's own tempo lookup) suggests one, says "Not found" for the other; Tap tempo and the
//         BPM field are the fallback; Save tempos; the line goes.
//   TMP4: Set lyrics to scroll asks for the tempo first; Skip keeps the timing in seconds; Use this tempo fills the BPM.
// Shortcuts a musician can't take: emulator accounts; the tempo service is a stand-in (page.route on api.getsong.co) and
// its key is set by an init script, because the test machine can't reach it; Playwright's fake clock times the taps;
// the check that tonight's tempo wasn't saved reads the band's database directly (rules-unit-testing, rules off).
//   TMP5: tonight's gig: the show view's line ("1 song has no tempo: no click or count-in for it", with Fix); Kit
//         invites Rosa as a sub (Guest, no song-edit permission); on her own phone the setlist line and the show view's
//         line both open the list as "Ask your bandleader…", with no Find tempos, no BPM field and no Save.
// More shortcuts in TMP5: the invitation link is handed from Kit's phone to Rosa's by the test (a person would text
// it). Invented songs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors, gigMenu } from './app-page.mjs';
import { journeys, openInvite, menuCameBack } from './journeys.mjs';
import { songMenu } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, kit, rosa;
const J = journeys(() => server);
const SHOTS = process.env.OOT_LYRICS_SHOTS || '';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  for (const x of [kit, rosa]) if (x) await x.ctx.close().catch(() => {});
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const TEMPO_KEY = () => { window.OOT_BPM_KEY = 'demo-bpm-key-00000000'; };   // shortcut (named above)
async function tempoService(ctx) {
  await ctx.route('https://api.getsong.co/**', (route) => {
    const look = new URL(route.request().url()).searchParams.get('lookup') || '';
    if (/quiet pier/i.test(look)) return route.fulfill({ json: { search: [{ title: 'Quiet Pier', tempo: '84', uri: 'https://getsongbpm.com/song/quiet-pier/demo1', artist: { name: 'The Fictionals' } }] } });
    route.fulfill({ json: { search: { error: 'no result' } } });
  });
}
async function addSong(page, title, artist, bpm) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  if (bpm) await page.fill('#si-bpm', String(bpm));
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().click();
  await page.waitForSelector('#song-info-modal.on');
}
async function addLyrics(page, title, words) {
  await openSong(page, title);
  await songMenu(page, '.sd-lyr-add');
  await page.fill('#oot-lyred .lyr-text', words);
  await page.click('#oot-lyred .lyr-save');
  await waitForToast(page, (t) => t.text === 'Lyrics saved for ' + title);
  await page.click('#song-info-modal [aria-label="Close song details"]');
}
async function openSetlist(page, name) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.waitForSelector('.setlist-expanded-kebab');
}
async function setlistMenu(page, name, label) {
  await openSetlist(page, name);
  if (label === 'Stage mode') return page.locator('#sll .sl-stage-go').first().click();   // its own button, under the setlist's title
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}
async function shot(page, name, themes = ['dark', 'light']) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const mode of themes) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); }, mode);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + mode + '.png') });
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
}
const BAR = '.sl-tempo-bar';
const SM = '#oot-stagemode';

test('TMP1 the setlist line counts only songs that matter; dismiss; it comes back when a new song without a tempo matters', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  kit = await J.phone('TMP-kit', [], TEMPO_KEY, { viewport: { width: 412, height: 915 } });
  await tempoService(kit.ctx);
  await J.startBand(kit, 'Kit Lane', 'kit@lamplane.example.test', 'Lamp Lane');
  const k = kit.page;
  await J.openTab(k, 'songs', '#library-list');
  await addSong(k, 'Quiet Pier', 'The Fictionals');
  await addSong(k, 'Lamp Street', 'The Fictionals');
  await addSong(k, 'Copper Road', 'The Fictionals', 100);
  await addSong(k, 'Night Ferry', 'The Fictionals');
  await addLyrics(k, 'Quiet Pier', 'Boats asleep along the pier\nLanterns low and the water clear');
  await addLyrics(k, 'Copper Road', 'Down the copper road we go\nSlow and easy, nice and slow');
  await addLyrics(k, 'Night Ferry', 'The night ferry hums across the bay');
  await J.addGig(k, { months: 1, day: 12, name: 'Lamp Lane at the Mill', venue: 'The Mill', loadin: '6', settime: '8' });
  await J.openTab(k, 'sets', '#setlists-menu-btn');
  await k.click('#setlists-menu-btn');
  await k.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await k.fill('#r636-setlist-name', 'Mill Set');
  const opt = await k.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Lamp Lane at the Mill/.test(x[1])));
  await k.selectOption('#r636-setlist-gig', opt[0]);
  await k.click('#r636-create-save');
  await waitForToast(k, (t) => t.text === 'Linked setlist created');
  await k.click('#r639-empty-add-songs');
  await k.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['Quiet Pier', 'Lamp Street', 'Copper Road']) await k.locator('#picker-list > div', { hasText: t }).first().click();
  await k.click('#song-picker button[onclick="addPickedSongs()"]');
  await k.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 3, null, { timeout: 15000 });
  await k.click('.setlist-edit-x-r886');

  await openSetlist(k, 'Mill Set');
  await k.waitForSelector(BAR);
  // STAGE-GIG-DUPES: none of the three has a length either, so the tempo line and "3 songs need a length" are one card.
  assert.equal(await k.innerText(BAR + ' .st-say'), 'Missing details: 1 tempo, 3 lengths', 'Quiet Pier has lyrics; Lamp Street has none and hasn\'t been on stage');
  assert.equal(await k.locator('.setlist-expanded-panel .sl-findtimes-bar:visible').count(), 1, 'one card, not two');
  await shot(k, 'phone-tempo-1-setlist-line');
  await k.click(BAR + ' .st-fix');
  await k.waitForSelector('.cal-ev-menu .st-pick-tempo');
  assert.deepEqual((await k.$$eval('.cal-ev-menu .songs-sheet-btn-label', (e) => e.map((x) => x.textContent))), ['Add tempos (1 song)', 'Find missing lengths (3 songs)'], 'Fix asks which');
  await shot(k, 'phone-tempo-1b-fix-which', ['dark']);
  await k.click('.cal-ev-menu .st-pick-length');
  await k.waitForSelector('.ft-card .ft-close');   // the setlist's own Find missing lengths, as from its old card
  await k.click('.ft-card .ft-close');
  await k.waitForSelector('.ft-card', { state: 'detached' });
  await menuCameBack(k);   // CLOSE-BACK-ALL: the Fix ⋮ it came from is back at once (MENU-RETURN-FLASH): its ×
  await k.click(BAR + ' .st-quiet');
  assert.equal(await k.locator(BAR).count(), 0, 'dismissed');
  assert.match(await k.innerText('.setlist-expanded-panel .sl-findtimes-bar'), /3 songs need a length/, 'the lengths card is back on its own');
  await J.openTab(k, 'songs', '#library-list');
  await openSetlist(k, 'Mill Set');
  await k.waitForTimeout(800);
  assert.equal(await k.locator(BAR).count(), 0, 'stays dismissed for this setlist');

  // STAGE-GIG-DUPES: the ⋮ names the big-print setlist for what it is, not a twin of Stage mode.
  await k.locator('.setlist-expanded-kebab').first().click();
  const labels = await k.$$eval('.cal-ev-menu .songs-sheet-btn-label, #setlist-expanded-action-sheet .songs-sheet-btn-label', (e) => e.map((x) => x.textContent));
  assert.ok(labels.includes('Printable setlist') && !labels.includes('Stage mode') && !labels.includes('Stage setlist'), labels.join(', '));
  await shot(k, 'phone-tempo-1c-setlist-menu');
  await k.click('#setlist-expanded-action-sheet .songs-sheet-x');
  await k.waitForSelector('#setlist-expanded-action-sheet', { state: 'hidden' });
  // The setlist goes on stage: now every song in it matters, so Lamp Street is new and the line comes back.
  await setlistMenu(k, 'Mill Set', 'Stage mode');
  await k.waitForSelector(SM);
  await k.click(SM + ' .sm-x');
  await openSetlist(k, 'Mill Set');
  await k.waitForSelector(BAR);
  assert.equal(await k.innerText(BAR + ' .st-say'), 'Missing details: 2 tempos, 3 lengths');
});

test('TMP2 Stage mode before Start: the no-tempo line; Tap tempo for tonight gives this phone a click and is never saved to the band', async () => {
  const k = kit.page;
  await setlistMenu(k, 'Mill Set', 'Stage mode');
  await k.waitForSelector(SM + ' .sl');
  assert.match(await k.innerText(SM + ' .sm-where'), /^Quiet Pier\b/);
  // STAGE-GIG-DUPES: one true line, not "Not set to scroll yet…" above a stale "the lyrics move only when you tap".
  assert.match(await k.innerText(SM + ' .st-notempo'), /^No tempo saved: no click or count-in; the words move at an even pace \(not set to scroll yet\)\./);
  assert.equal(await k.locator(SM + ' .sl-even').count(), 0, 'no second notice');
  assert.doesNotMatch(await k.innerText(SM), /only when you tap/);
  assert.equal(await k.locator(SM + ' .sc-bar').count(), 0, 'no click without a tempo');
  assert.ok(await k.isVisible(SM + ' .sl-start'), 'Start is never blocked');
  await shot(k, 'phone-tempo-2-stage-line');
  await k.click(SM + ' .sm-fwd');
  await k.waitForSelector(SM + ' .sm-title');
  assert.equal(await k.innerText(SM + ' .sm-title'), 'Lamp Street');
  assert.match(await k.innerText(SM + ' .st-notempo'), /No tempo saved: no click for this song\./);
  await k.clock.install(); await k.clock.pauseAt((await k.evaluate(() => Date.now())) + 1000);
  for (let i = 0; i < 5; i++) { await k.click(SM + ' .st-tap'); await k.clock.runFor(500); }
  await k.clock.runFor(2000);   // a pause after the taps: tonight's tempo is set
  await k.waitForSelector(SM + ' .sc-bar');
  assert.match(await k.getAttribute(SM + ' .sc-go', 'aria-label'), /^Click at 120 BPM$/);
  assert.match(await k.innerText(SM + ' .st-notempo'), /Tonight's tempo: 120 BPM, on this phone only\./);
  await k.clock.resume();
  await shot(k, 'phone-tempo-3-tonight', ['dark']);
  // Nothing was saved to the band (shortcut: read straight from the database).
  const bandId = await k.evaluate(() => String(window._ootBandIdNow()));
  const libId = await k.evaluate(() => String((window.library || []).find((s) => s.title === 'Lamp Street').id));
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const d = await c.firestore().doc('bands/' + bandId + '/songdetails/' + libId).get();
    assert.ok(!(d.exists && Number(d.data().bpm) > 0), 'no BPM saved for Lamp Street');
    const l = await c.firestore().doc('bands/' + bandId + '/library/' + libId).get();
    assert.ok(!(l.exists && Number(l.data().bpm) > 0), 'nor on the library row');
  });
  await k.click(SM + ' .st-clear');
  assert.equal(await k.locator(SM + ' .sc-bar').count(), 0, 'cleared');
  await k.click(SM + ' .sm-x');
});

test('TMP3 Fix: Find tempos suggests one and says Not found for the other; Tap tempo and the BPM field; Save tempos; the line goes', async () => {
  const k = kit.page;
  await openSetlist(k, 'Mill Set');
  await k.waitForSelector(BAR);
  await k.click(BAR + ' .st-fix');
  await k.click('.cal-ev-menu .st-pick-tempo');   // the merged card asks which (its lengths are missing too)
  await k.waitForSelector('#oot-tempofix .tf-row');
  assert.deepEqual(await k.$$eval('#oot-tempofix .tf-t', (e) => e.map((x) => x.textContent)), ['Quiet Pier', 'Lamp Street']);
  assert.ok(await k.isDisabled('#oot-tempofix .tf-save'), 'nothing to save yet');
  await k.click('#oot-tempofix .tf-find');
  const row = (t) => k.locator('#oot-tempofix .tf-row', { hasText: t });
  await k.waitForFunction(() => document.querySelectorAll('#oot-tempofix .tf-sug[data-state="found"], #oot-tempofix .tf-sug[data-state="none"]').length === 2, null, { timeout: 20000 });
  assert.match(await row('Quiet Pier').locator('.tf-sug').innerText(), /^Found 84 BPM · GetSongBPM/);
  assert.match(await row('Lamp Street').locator('.tf-sug').innerText(), /^Not found/);
  await shot(k, 'phone-tempo-4-fix-list');
  await row('Quiet Pier').locator('.tf-use').click();
  assert.equal(await row('Quiet Pier').locator('.tf-bpm').inputValue(), '84');
  await row('Lamp Street').locator('.tf-bpm').fill('96');
  await k.click('#oot-tempofix .tf-save');
  await waitForToast(k, (t) => t.text === 'Saved 2 tempos');
  await k.waitForFunction(() => !document.querySelector('.sl-tempo-bar'), null, { timeout: 10000 });
  const bpms = await k.evaluate(() => ['Quiet Pier', 'Lamp Street'].map((t) => { const s = (window.library || []).find((x) => x.title === t); return Number((window.songDetails[String(s.id)] || {}).bpm); }));
  assert.deepEqual(bpms, [84, 96]);
});

test('TMP4 Set lyrics to scroll asks for the tempo first; Skip keeps seconds; Use this tempo fills the BPM', async () => {
  const k = kit.page;
  await openSong(k, 'Night Ferry');
  await songMenu(k, '.sd-lyr-time');
  await k.waitForSelector('#oot-lyrtime .lt-ask');
  assert.equal(await k.innerText('#oot-lyrtime .lt-ask-h'), 'First, the song\'s tempo');
  await shot(k, 'phone-tempo-5-timing-asks', ['dark']);
  await k.click('#oot-lyrtime .lt-ask-skip');
  assert.equal(await k.locator('#oot-lyrtime .lt-ask').count(), 0);
  assert.equal(await k.inputValue('#oot-lyrtime .lt-bpm'), '', 'no BPM: the timing is kept in seconds');
  await k.click('#oot-lyrtime .lt-x');
  await songMenu(k, '.sd-lyr-time');
  await k.waitForSelector('#oot-lyrtime .lt-ask');
  await k.fill('#oot-lyrtime .lt-ask-bpm', '88');
  await k.click('#oot-lyrtime .lt-ask-use');
  assert.equal(await k.locator('#oot-lyrtime .lt-ask').count(), 0);
  assert.equal(await k.inputValue('#oot-lyrtime .lt-bpm'), '88');
  await k.click('#oot-lyrtime .lt-x');
  await k.click('#app-confirm-ok');   // Discard your taps? (it sits above the full-screen timing view)
  await k.waitForSelector('#oot-lyrtime', { state: 'detached' });
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

test('TMP5 tonight: the show view\'s line with Fix; a sub without the song-edit permission is told to ask the bandleader', async () => {
  const k = kit.page;
  const TODAY = new Date().getDate();
  if (await k.isVisible('#song-info-modal [aria-label="Close song details"]')) await k.click('#song-info-modal [aria-label="Close song details"]');   // TMP4 ends in Song details
  await J.closeOverlays(k);
  await J.addGig(k, { months: 0, day: TODAY, name: 'Lamp Lane at the Pier', venue: 'Pier Hall', loadin: '6', settime: '8' });
  await J.openTab(k, 'sets', '#setlists-menu-btn');
  await k.click('#setlists-menu-btn');
  await k.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await k.fill('#r636-setlist-name', 'Pier Set');
  const opt = await k.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Lamp Lane at the Pier/.test(x[1])));
  await k.selectOption('#r636-setlist-gig', opt[0]);
  await k.click('#r636-create-save');
  await waitForToast(k, (t) => t.text === 'Linked setlist created');
  await k.click('#r639-empty-add-songs');
  await k.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['Night Ferry', 'Copper Road']) await k.locator('#picker-list > div', { hasText: t }).first().click();
  await k.click('#song-picker button[onclick="addPickedSongs()"]');
  await k.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 2, null, { timeout: 15000 });
  await k.click('.setlist-edit-x-r886');

  // The show view (Calendar → tonight's gig → ⋮ Open show view): Night Ferry has lyrics and no tempo.
  await J.openGig(k, { months: 0, day: TODAY });
  await gigMenu(k, 'Open show view');
  await k.waitForSelector('#oot-show .sv-notempo:not([hidden])', { timeout: 15000 });
  assert.equal(await k.innerText('#oot-show .sv-notempo span'), '1 song has no tempo: no click or count-in for it');
  await shot(k, 'phone-tempo-6-show-view');
  await k.click('#oot-show .sv-notempo .st-fix');
  await k.waitForSelector('#oot-tempofix .tf-row');
  assert.deepEqual(await k.$$eval('#oot-tempofix .tf-t', (e) => e.map((x) => x.textContent)), ['Night Ferry']);
  assert.ok(await k.isVisible('#oot-tempofix .tf-save'), 'the bandleader can save tempos from here');
  await k.click('#oot-tempofix .tf-close');
  await J.closeOverlays(k);

  // Rosa joins as a sub (a Guest: she reads the setlist and lyrics but can't edit songs).
  await J.openTab(k, 'band', '#band-roster-menu-btn');
  await openInvite(k);
  await k.waitForSelector('#oot-invite .inv-create');
  await k.click('#oot-invite .inv-role[data-v="guest"]');
  await k.click('#oot-invite .inv-create');
  await k.waitForSelector('#oot-invite .inv-link');
  const link = await k.inputValue('#oot-invite .inv-link');
  await k.click('#oot-invite .inv-close');
  rosa = await J.phone('TMP-rosa', [], null, { viewport: { width: 412, height: 915 } });
  await J.join(rosa, link, 'Rosa Vale', 'rosa@lamplane.example.test', 'Lamp Lane');
  const r = rosa.page;
  assert.equal(await r.evaluate(() => document.body.getAttribute('data-band-role')), 'guest');

  // Her setlist line opens the list as "Ask your bandleader": no lookup, no BPM field, no Save.
  await openSetlist(r, 'Pier Set');
  await r.waitForSelector(BAR, { timeout: 15000 });
  assert.equal(await r.innerText(BAR + ' .st-say'), '1 song has no tempo: no click or count-in for it', 'a Guest has no lengths card, so the tempo line stands alone');
  await r.click(BAR + ' .st-fix');
  await r.waitForSelector('#oot-tempofix .tf-row');
  const ask = 'Ask your bandleader to add these tempos. For tonight, Stage mode has Tap tempo for tonight on each song, just for your phone.';
  const sheet = async () => ({
    ask: (await r.innerText('#oot-tempofix .tf-ask')).trim(),
    songs: await r.$$eval('#oot-tempofix .tf-t', (e) => e.map((x) => x.textContent)),
    find: await r.locator('#oot-tempofix .tf-find').count(), bpm: await r.locator('#oot-tempofix .tf-bpm').count(),
    save: await r.locator('#oot-tempofix .tf-save').count(), close: (await r.innerText('#oot-tempofix .tf-close')).trim()
  });
  assert.deepEqual(await sheet(), { ask, songs: ['Night Ferry'], find: 0, bpm: 0, save: 0, close: 'Close' });
  await shot(r, 'phone-tempo-7-ask-bandleader');
  await r.click('#oot-tempofix .tf-close');
  await r.waitForSelector('#oot-tempofix', { state: 'detached' });

  // Her show view says the same, and its Fix opens the same read-only list.
  await J.openGig(r, { months: 0, day: TODAY });
  await gigMenu(r, 'Open show view');
  await r.waitForSelector('#oot-show .sv-notempo:not([hidden])', { timeout: 15000 });
  assert.equal(await r.innerText('#oot-show .sv-notempo span'), '1 song has no tempo: no click or count-in for it');
  await r.click('#oot-show .sv-notempo .st-fix');
  await r.waitForSelector('#oot-tempofix .tf-row');
  assert.deepEqual(await sheet(), { ask, songs: ['Night Ferry'], find: 0, bpm: 0, save: 0, close: 'Close' });
  await r.click('#oot-tempofix .tf-close');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});
