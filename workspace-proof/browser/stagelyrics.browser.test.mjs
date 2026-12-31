// STAGE-LYRICS (approved Dec 24; Rich: phone first; tap-along timing is core; his live routine is next song → click →
// Start → a count-in → the song; built equally for a stomp box and for hands). Kit leads Copper Lane; Rue sings from a
// tablet with a page-turner pedal; Jo plays guitar and works his phone by hand.
//   LYR1 (setup, from nothing): Kit makes the band and three songs, pastes lyrics for Harbor Lights (Chorus x2 written
//        out, a guitar solo, a part renamed) and sets its timing by tapping Song starts and each line to the song's
//        recording (a nudge, a re-tap, Check it, the count-in); pastes Salt and Rain with no timing; publishes a setlist
//        with Northbound Train (no lyrics, no BPM) between them.
//   LYR2 (all keyboard, the pedal's stand-in, tablet 820 x 1180 then 1180 x 820; the simpler stage screen, Dec 24):
//        none of the removed controls; the pedal starts the song and the click with it; exactly 1 bar to get ready; the
//        cue bar and the count-in on the beat with the boxes (3 bars by default, Rue sets 1 in Stage settings); only the
//        close while playing; the gold line on the click's clock with the next lines below, never a "guessing" box
//        (STAGE-GIG-FIXES); hold forward = next part, hold back = start of the part; hold back at the song's start
//        stops it; next song only when stopped; Northbound
//        Train is Stage mode's card; Salt and Rain steps line by line and ends past its last line.
//   LYR3 (all touch, phone 412 px): Start, Cancel, tap your line, the first-song hint, and mis-touch: a drag only
//        looks and glides back, a brush on a sung line never jumps back (a 0.3 s press does), a tap on the empty screen
//        never ends or skips the song; Next song and a swipe between songs; Stage settings → get ready None; 4/4, 3/4
//        and 6/8 cue and 3 bars of count words each on its beat. (The one-tap close: stagegig.browser.test.mjs.)
//   LYR4 (ChordPro, Rich uses Songbook by Linkesoft): Kit adds Lantern Road and imports its .cho file from the lyrics
//        card: the preview shows the parts, a bold line, a highlighted line and performer notes, says the chords are
//        kept for later, and adds the file's key, BPM and 3/4 to the song; Jo, on his own phone, sees it formatted in
//        Stage mode with no chords. A paste into the editor offers the import. Importing over Harbor Lights asks before
//        replacing its lyrics (Keep them leaves them). Songs ⋮ → Import or paste songs → Choose a file takes a file
//        with two songs: both are added with their lyrics.
//   LYR5 (Stage settings on Jo's phone): the click Visual / Off / Both; at 60 and 180 BPM in 4/4 and 3/4 the first
//        click at Start, one bar, then the spoken cue and 3 bars of count each booked on its beat, accents kept; pinch to resize (one
//        size for every song; never moves the line; nothing pops up mid-song); a stomp box's four
//        buttons learned; line buttons and song info.
// Shortcuts a musician can't take: emulator accounts; the pedal is a key press (what a Bluetooth page-turner sends);
// the song's YouTube player is a stand-in whose playback time the test sets (page.evaluate on window.__ytT), because
// the test machine can't reach YouTube; Stage mode's clock is Playwright's fake clock (page.clock), moved on by hand
// instead of waiting real seconds; the swipe is a mouse drag (the same pointer events a finger sends); tablet sizes are
// viewport sizes, not real iPads; screenshots switch the app's theme with toggleDarkMode (page.evaluate); a new phone
// is told no pedal has been used (localStorage cleared by a new browser profile, as on any new phone). The lyrics are
// invented for this test. LYR4: files are handed to the file picker with setInputFiles (a person picks them in the
// phone's file chooser); the ChordPro files in test/fixtures/chordpro/ are invented, with invented lyrics; the saved
// time signature is read back from the band's database (rules-unit-testing, rules off). LYR5: the sounds booked are
// read from the click's log with page.evaluate (the test checks the schedule, not what a speaker plays); the pinch's
// two fingers are touch points sent through the browser's DevTools input (CDP); Jo changes BPMs in Song details to get
// 60 and 180 BPM songs; a stomp box's buttons are key presses.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { songMenu, closeSongPage, songMenuText } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.OOT_LYRICS_SHOTS || '';
let kit, rue, jo;

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  for (const s of [kit, rue, jo]) if (s) await s.ctx.close().catch(() => {});
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

// The stand-in YouTube player (shortcut, named above): the app's own player code drives it as it would the real one.
const YT_STUB = () => {
  window.__ytT = 0;
  window.YT = { Player: function (el, o) {
    const self = this; self.state = -1;
    self.getCurrentTime = () => window.__ytT; self.getPlayerState = () => self.state;
    self.playVideo = () => { self.state = 1; }; self.pauseVideo = () => { self.state = 2; }; self.seekTo = (s) => { window.__ytT = s; }; self.destroy = () => {};
    const f = document.createElement('div'); f.className = 'yt-stub'; f.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#1a1a1a;color:#aaa';
    f.textContent = '▶ Harbor Lights (recording)'; el.appendChild(f);
    setTimeout(() => o.events.onReady({ target: self }), 0);
  } };
};

const HARBOR = [
  '[Verse 1]', 'The harbor hums a quiet tune', 'Under a borrowed paper moon', 'Every rope is tied for night', '',
  'Chorus x2', 'Copper lights on the water', 'Hold on, hold on', '',
  'Guitar solo', '',
  'Verse 2:', 'The gulls go home before the rain', 'I count the boats and count again'
].join('\n');
const SALT = [
  'Salt on the window, rain on the road', 'Carry me home with a lighter load', '',
  'Oh the river runs <slow> & "steady"', 'Oh the river knows', '',
  'Salt on the window, rain on the road', 'Carry me home with a lighter load'
].join('\n');

function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  return { months: 1, day: d.getDate() + 7 };
}
async function addSong(page, title, artist, key, bpm, yt, ts) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  if (key) await page.fill('#si-key', key);
  if (bpm) await page.fill('#si-bpm', String(bpm));
  if (yt) await page.fill('#si-yt', yt);
  if (ts) await page.selectOption('#si-ts', ts);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().click();
  await page.waitForSelector('#song-info-modal.on');
}
async function setlistMenu(page, name, label) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  if (label === 'Gig mode') return page.locator('#sc-sets .sl-stage-go').first().click();   // its own button, under the setlist's title
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}
async function pick(page, titles) {
  await page.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of titles) await page.locator('#picker-list > div', { hasText: t }).first().click();
  await page.click('#song-picker button[onclick="addPickedSongs()"]');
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
const SM = '#oot-stagemode';
const cur = (p) => p.evaluate(() => { const c = document.querySelector('#oot-stagemode .sl-line.cur'); return c ? { i: Number(c.dataset.i), text: c.textContent, guess: c.classList.contains('guess') } : null; });
const where = (p) => p.innerText(SM + ' .sm-where');
const settling = async (p) => (await p.locator(SM + ' .sl-get').isVisible()) && /^Get ready/i.test(await p.innerText(SM + ' .sl-get'));
// The big cue / count word as drawn: its colour, weight and size, and any small label in it.
const bigWord = (p) => p.evaluate(() => {
  const c = document.querySelector('#oot-stagemode .sl-count'), cs = getComputedStyle(c);
  return { color: cs.color, weight: Number(cs.fontWeight), size: parseFloat(cs.fontSize), small: c.querySelectorAll('small').length };
});
// Every button a hand could hit on the stage right now (seen on screen, not hidden).
const visibleButtons = (p) => p.evaluate(() => Array.from(document.querySelectorAll('#oot-stagemode button')).filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(b).visibility !== 'hidden'; }).map((b) => b.className.split(' ')[0]));
const colY = (p) => p.$eval(SM + ' .sl-col', (e) => e.getBoundingClientRect().top);
const panelClear = (p) => p.evaluate(() => {
  const o = document.querySelector('#oot-stagemode .sl-over').getBoundingClientRect();
  const h = document.querySelector('#oot-stagemode .sl-ph'), l = document.querySelector('#oot-stagemode .sl-line[data-i="0"]').getBoundingClientRect();
  const inner = Array.from(document.querySelectorAll('#oot-stagemode .sl-in > *')).every((e) => e.getBoundingClientRect().bottom <= o.bottom + 1 && e.getBoundingClientRect().top >= o.top - 1);
  return inner && o.bottom <= (h ? h.getBoundingClientRect().top : l.top) + 1;
});
const countText = (p) => p.evaluate(() => { const c = document.querySelector('#oot-stagemode .sl-count, #oot-stagemode .sl-slim'); return c ? c.getAttribute('data-n') : null; });
const boxes = (p) => p.evaluate(() => window.OOT_STAGE_CLICK.showing());   // what the flashes are set to show at this moment; the screen itself: stageflash.browser.test.mjs
/** The current line's place, size and colours, and whether it and the next 2 lines are wholly inside the lyrics area. */
async function reading(p) {
  await p.waitForTimeout(350);   // the line's move (0.18 s) settles; a real wait, so the fake clock doesn't stop it
  return p.evaluate(() => {
    const v = document.querySelector('#oot-stagemode .sl-view').getBoundingClientRect();
    const c = document.querySelector('#oot-stagemode .sl-line.cur, #oot-stagemode .sl-line.ready');
    const r = c.getBoundingClientRect(), s = getComputedStyle(c);
    const i = Number(c.dataset.i), rows = Array.from(document.querySelectorAll('#oot-stagemode .sl-line'));
    const inView = rows.slice(i, i + 3).every((x) => { const b = x.getBoundingClientRect(); return b.top >= v.top - 1 && b.bottom <= v.bottom + 1; });
    const seen = (x) => { const b = x.getBoundingClientRect(); return b.bottom > v.top + 8 && b.top < v.bottom - 8 && Number(getComputedStyle(x).opacity) > 0.1; };
    const above = rows.slice(0, i).filter(seen).length, below = rows.slice(i + 1).filter(seen).length;
    return { at: (r.top - v.top) / v.height, size: parseFloat(s.fontSize), color: s.color, bar: s.borderLeftColor, inView, above, below, wide: document.getElementById('oot-stagemode').scrollWidth <= window.innerWidth };
  });
}
/** The cue and count words, each exactly on its beat (one 20 ms screen update is allowed), then the song's beat 1. */
async function counted(p, words, beatMs) {
  for (let i = 0; i < words.length; i++) {
    assert.equal(await countText(p), words[i], 'beat ' + (i + 1) + ' shows ' + words[i]);
    await p.clock.runFor(beatMs - 10);
    if (i < words.length - 1) assert.equal(await countText(p), words[i], '10 ms before beat ' + (i + 2) + ' it still shows ' + words[i]);
    else assert.equal(await cur(p), null, '10 ms before the song starts');
    await p.clock.runFor(10);
  }
}
async function swipe(p, dir) {
  const b = await p.locator(SM + ' .sl-view').boundingBox();
  const y = b.y + b.height * 0.75, from = dir === 'left' ? 0.8 : 0.2, to = dir === 'left' ? 0.2 : 0.8;
  await p.mouse.move(b.x + b.width * from, y); await p.mouse.down();
  await p.mouse.move(b.x + b.width * 0.5, y, { steps: 4 }); await p.mouse.move(b.x + b.width * to, y, { steps: 4 }); await p.mouse.up();
}

test('LYR1 setup from nothing: paste and split lyrics, tap-along timing from the song\'s start, the count-in, a sent setlist', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  kit = await J.phone('LYR-kit', [], YT_STUB, { viewport: { width: 412, height: 915 } });
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  rue = await J.phone('LYR-rue', [], null, { viewport: { width: 820, height: 1180 } });
  await J.join(rue, await J.inviteLink(kit.page), 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane');
  jo = await J.phone('LYR-jo', [], null, { viewport: { width: 412, height: 915 } });
  await J.join(jo, await J.inviteLink(kit.page), 'Jo Marsh', 'jo@copperlane.example.test', 'Copper Lane');
  const k = kit.page;

  await J.openTab(k, 'songs', '#library-list');
  await addSong(k, 'Harbor Lights', 'Mira Holt', 'G', 120, 'https://www.youtube.com/watch?v=hrbrLights1');
  await addSong(k, 'Northbound Train', 'Mira Holt', 'A');
  await addSong(k, 'Salt and Rain', 'The Fictionals', 'Em', 120);
  await addSong(k, 'Lantern Waltz', 'The Fictionals', 'D', 120, '', '3/4');
  await addSong(k, 'Tide Jig', 'The Fictionals', 'A', 120, '', '6/8');

  // ── Harbor Lights' lyrics, pasted in Song details ──
  await openSong(k, 'Harbor Lights');
  assert.equal(await songMenuText(k, '.sd-lyr-add'), 'Add lyrics Paste them in once for everyone');
  await shot(k, 'phone-1-song-details-empty');
  await songMenu(k, '.sd-lyr-add');
  await k.waitForSelector('#oot-lyred .lyr-text');
  assert.match(await k.innerText('#oot-lyred .lyr-rights'), /private to your band/);
  await k.fill('#oot-lyred .lyr-text', HARBOR);
  const labels = () => k.$$eval('#oot-lyred .lyr-plabel', (els) => els.map((e) => e.value));
  assert.deepEqual(await labels(), ['Verse 1', 'Chorus x2', 'Guitar solo', 'Verse 2'], 'parts and labels found as pasted');
  assert.match(await k.innerText('#oot-lyred .lyr-x2'), /“Chorus” is marked x2/);
  await shot(k, 'phone-2-editor-pasted');
  await k.click('#oot-lyred .lyr-x2-out');
  assert.deepEqual(await labels(), ['Verse 1', 'Chorus', 'Chorus', 'Guitar solo', 'Verse 2'], 'Chorus x2 written out');
  assert.ok(await k.locator('#oot-lyred .lyr-x2').isHidden());
  await k.locator('#oot-lyred .lyr-plabel').nth(4).fill('Last verse');
  await k.locator('#oot-lyred .lyr-plabel').nth(4).dispatchEvent('change');
  assert.deepEqual(await labels(), ['Verse 1', 'Chorus', 'Chorus', 'Guitar solo', 'Last verse'], 'a part renamed');
  assert.match(await k.inputValue('#oot-lyred .lyr-text'), /\[Last verse\]\nThe gulls go home/);
  assert.equal(await k.innerText('#oot-lyred .lyr-count'), '5 parts · 9 lines');
  await k.click('#oot-lyred .lyr-save');
  await waitForToast(k, (t) => t.text === 'Lyrics saved for Harbor Lights');
  assert.equal(await songMenuText(k, '.sd-lyr-edit'), 'Edit lyrics Change the words the band sees');
  assert.equal(await songMenuText(k, '.sd-lyr-time'), 'Set lyrics to scroll Tap along once, ready for the gig');
  await shot(k, 'phone-3-song-details-lyrics');

  // ── The timing: Song starts on beat 1 of the recording, then each line ──
  await songMenu(k, '.sd-lyr-time');
  await k.waitForSelector('#oot-lyrtime .yt-stub');
  assert.equal(await k.innerText('#oot-lyrtime .lt-src-live'), 'Tap along live instead'); assert.equal(await k.isVisible('#oot-lyrtime .lt-src-yt'), false, 'the song\'s recording is what plays');
  assert.equal(await k.inputValue('#oot-lyrtime .lt-bpm'), '120');
  assert.equal(await k.innerText('#oot-lyrtime .lt-cin'), 'Device', 'the count-in: each player\'s Stage setting (3 bars unless changed; STAGE-GIG-FIXES)');
  assert.equal(await k.innerText('#oot-lyrtime .lt-ts'), '4/4');
  assert.equal(await k.innerText('#oot-lyrtime .lt-settle'), 'Device', 'get-ready time: each player\'s own setting');
  assert.equal(await k.locator('#oot-lyrtime .lt-ask').count(), 0, 'it has a BPM: no tempo question');
  assert.equal(await k.innerText('#oot-lyrtime .lt-next'), '▶ Play the song');
  await shot(k, 'phone-4-timing-start', ['dark']);
  const TAPS = [10, 14, 16, 18, 20, 22, 24, 26, 28, 34, 36];   // the recording's time: beat 1, then the 10 lines
  await k.click('#oot-lyrtime .lt-next'); assert.equal(await k.innerText('#oot-lyrtime .lt-next'), '♩ Song starts');
  for (let i = 0; i < TAPS.length; i++) {
    await k.waitForTimeout(180);
    await k.evaluate((t) => { window.__ytT = t; }, TAPS[i]);
    if (i < 4) await k.click('#oot-lyrtime .lt-next'); else await k.keyboard.press(i % 2 ? 'Space' : 'ArrowRight');   // the button, then the pedal
    if (i === 5) await shot(k, 'phone-5-timing-tapping', ['dark']);
  }
  const times = () => k.$$eval('#oot-lyrtime .lt-row .lt-t', (els) => els.map((e) => e.textContent));
  assert.deepEqual(await times(), ['0:10.00', '0:14.00+8 beats', '0:16.00+12 beats', '0:18.00+16 beats', '0:20.00+20 beats', '0:22.00+24 beats', '0:24.00+28 beats', '0:26.00+32 beats', '0:28.00+36 beats', '0:34.00+48 beats', '0:36.00+52 beats']);
  // A nudge on the solo; the first downbeat nudged (every offset moves); a re-tap of the solo.
  await k.locator('#oot-lyrtime .lt-row', { hasText: 'Guitar solo' }).click();
  await k.click('#oot-lyrtime .lt-nudge-plus');
  assert.equal((await times())[8], '0:28.25+36.5 beats');
  await k.click('#oot-lyrtime .lt-nudge-minus'); await k.click('#oot-lyrtime .lt-fix-done');
  await k.locator('#oot-lyrtime .lt-row[data-i="start"]').click();
  await k.click('#oot-lyrtime .lt-nudge-plus');
  assert.equal((await times())[1], '0:14.00+7.5 beats', 'the line keeps its time; only its beats from the start change');
  await k.click('#oot-lyrtime .lt-nudge-minus');
  await k.locator('#oot-lyrtime .lt-row', { hasText: 'Guitar solo' }).click();
  await k.click('#oot-lyrtime .lt-retap'); await k.click('#app-confirm-ok');   // it clears the lines after it too
  await k.waitForFunction(() => window.__ytT === 25);
  assert.ok(Math.abs((await k.evaluate(() => window.__ytT)) - 25) < 0.01, 'plays from just before the line');
  for (const t of [28, 34, 36]) { await k.evaluate((x) => { window.__ytT = x; }, t); await k.keyboard.press('ArrowRight'); await k.waitForTimeout(180); }
  assert.deepEqual((await times()).slice(8), ['0:28.00+36 beats', '0:34.00+48 beats', '0:36.00+52 beats']);
  // Check it: the lines light up with the recording.
  await k.click('#oot-lyrtime .lt-check');
  await k.evaluate(() => { window.__ytT = 17; });
  await k.waitForFunction(() => /Under a borrowed paper moon/.test((document.querySelector('#oot-lyrtime .lt-row.lit') || {}).textContent || ''));
  await k.click('#oot-lyrtime .lt-check');
  await k.click('#oot-lyrtime .lt-save');
  await waitForToast(k, (t) => /^Lyrics set to scroll for Harbor Lights/.test(t.text));
  await k.waitForSelector('#oot-lyrtime', { state: 'detached' });
  assert.equal(await songMenuText(k, '.sd-lyr-time'), 'Set lyrics to scroll Done. Tap to redo it');
  await closeSongPage(k);

  // ── Salt and Rain: lyrics, no timing (symbols stay plain text) ──
  await openSong(k, 'Salt and Rain');
  await songMenu(k, '.sd-lyr-add');
  await k.fill('#oot-lyred .lyr-text', SALT);
  assert.deepEqual(await labels(), ['Chorus', 'Verse 1', 'Chorus'], 'a block sung twice is the Chorus');
  await k.click('#oot-lyred .lyr-save');
  await waitForToast(k, (t) => t.text === 'Lyrics saved for Salt and Rain');
  await closeSongPage(k);
  for (const [t, w] of [['Lantern Waltz', 'One two three, the lantern sways\nRound the room on a summer\'s day'], ['Tide Jig', 'In comes the tide and out goes the boat\nSing it high and keep afloat']]) {
    await openSong(k, t);
    await songMenu(k, '.sd-lyr-add');
    await k.fill('#oot-lyred .lyr-text', w);
    await k.click('#oot-lyred .lyr-save');
    await waitForToast(k, (x) => x.text === 'Lyrics saved for ' + t);
    await closeSongPage(k);
  }

  // ── The setlist, sent ──
  await J.addGig(k, { months: F.months, day: F.day, name: 'Dockside Friday', venue: 'The Copper Kettle', loadin: '6', settime: '8' });
  await J.openTab(k, 'sets', '#setlists-menu-btn');
  await k.click('#setlists-menu-btn');
  await k.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await k.fill('#r636-setlist-name', 'Dockside Set');
  const opt = await k.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Dockside Friday/.test(x[1])));
  await k.selectOption('#r636-setlist-gig', opt[0]);
  await k.click('#r636-create-save');
  await waitForToast(k, (t) => t.text === 'Linked setlist created');
  await k.click('#r639-empty-add-songs');
  await pick(k, ['Harbor Lights', 'Northbound Train', 'Salt and Rain', 'Lantern Waltz', 'Tide Jig']);
  await k.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 5, null, { timeout: 15000 });
  await k.click('.setlist-edit-x-r886');
  await setlistMenu(k, 'Dockside Set', 'Publish for the gig');
  await k.click('#oot-pub .pub-save');
  await waitForToast(k, (t) => /^Published revision 1/.test(t.text));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

test('LYR2 all keyboard (the pedal) on a tablet: Start starts the click, 1 bar to get ready, the cue bar and count-in on the beat, only the words and the click while playing, hold for the next part or back to its start, next song only when stopped', async () => {
  assert.ok(rue, 'LYR1 ran');
  const r = rue.page;
  await setlistMenu(r, 'Dockside Set', 'Gig mode');
  await r.waitForSelector(SM + ' .sl');
  assert.equal(await where(r), 'Harbor Lights\nSong 1 of 5');
  assert.equal(await r.innerText(SM + ' .sm-fwd'), 'Next song ›\nNorthbound Train', 'the next song\'s name is in the button');
  assert.ok(await r.isVisible(SM + ' .sl-start'), 'Ready, with Start');
  // The simpler screen: no part chips, line buttons, Click button, gear, A−/A+, status line or screen note; key, BPM and
  // time only if chosen in Stage settings.
  for (const gone of ['.sl-parts', '.sl-prev', '.sl-next', '.sl-npart', '.sl-end', '.sc-go', '.sc-gear', '.sm-smaller', '.sm-bigger', '.sl-mode', '.sm-awake', '.sl-facts', '.sc-bpm']) {
    assert.equal(await r.locator(SM + ' ' + gone).count(), 0, gone + ' is not on the stage');
  }
  assert.ok(await r.isHidden(SM + ' .sm-next'), 'no "Next:" footer');
  assert.equal(await r.locator(SM + ' .sm-top .sc-box').count(), 2, 'the click\'s two boxes, one in each top corner');
  // STAGE-GIG-FIXES: 3 bars of count-in by default. Rue counts her band in for 1 (Stage settings → Count-in).
  assert.equal(await r.innerText(SM + ' .sl-plan'), 'or stomp · click 1 bar · READY SET 3 4 · count 3 bars');
  await r.click(SM + ' .sm-menu');
  await r.click('#oot-stageset .ss-count-minus'); await r.click('#oot-stageset .ss-count-minus');
  assert.equal(await r.innerText('#oot-stageset .ss-count'), '1 bar');
  assert.ok(await r.isDisabled('#oot-stageset .ss-count-minus'), 'at least 1 bar');
  await r.click('#oot-stageset .ss-done');
  assert.equal(await r.innerText(SM + ' .sl-plan'), 'or stomp · click 1 bar · READY SET 3 4 · count 1 bar');
  let spot = await reading(r);
  assert.ok(Math.abs(spot.at - 0.4) < 0.03, 'the first line waits under Start: ' + spot.at);
  assert.ok(await panelClear(r), 'Start and its line end above the waiting line and its part name');
  await shot(r, 'tablet-portrait-1-ready');

  await r.clock.install(); await r.clock.pauseAt(Date.now() + 1000);
  // The pedal starts (on release): the click starts at once, and 1 bar of it (4 clicks, 2 s at 120) to get ready.
  await r.keyboard.press('ArrowRight');
  assert.equal(await countText(r), null, 'getting ready: no words yet');
  assert.ok(await settling(r), 'Get ready, big, beside the ring');
  assert.equal(await r.getAttribute(SM + ' .sl-ring', 'data-n'), '1', 'the beat of the bar, on the click');
  assert.equal(await boxes(r), 'G.', 'the click starts at Start: beat 1, the first box, gold');
  assert.ok(await r.isHidden(SM + ' .sm-nav'), 'from Start on there is no Next song button to hit by accident');
  assert.ok(await r.isHidden(SM + ' .sm-menu'), 'no settings mid-song');
  await r.clock.runFor(250); assert.equal(await boxes(r), '..', 'each box lights for under half a beat');
  await r.clock.runFor(250); assert.equal(await boxes(r), '.B', 'beat 2: the other box, blue'); assert.equal(await r.getAttribute(SM + ' .sl-ring', 'data-n'), '2');
  // A false start: the back pedal cancels, and the click stops.
  await r.clock.runFor(600);
  await r.keyboard.press('ArrowLeft');
  assert.ok(await r.isVisible(SM + ' .sl-start'), 'back to Ready');
  assert.equal(await boxes(r), '..', 'the click stopped');
  await r.clock.runFor(400);
  await r.keyboard.press('ArrowRight');
  assert.ok(await settling(r));
  await shot(r, 'tablet-portrait-2-get-ready', ['dark']);
  await r.clock.runFor(1990); assert.equal(await countText(r), null, '10 ms before the cue bar: exactly 1 bar after Start');
  // The cue bar, one word on each beat, then the count-in he says to the band: 1 2 3 4, then the song.
  const seq = [['READY', 'G.'], ['SET', '.B'], ['3', 'B.'], ['4', '.B'], ['1', 'g.'], ['2', '.L'], ['3', 'L.'], ['4', '.L']];   // one bar: the last, so green
  for (let i = 0; i < seq.length; i++) {
    await r.clock.runFor(i ? 490 : 10);
    if (i) assert.equal(await countText(r), seq[i - 1][0], '10 ms before beat ' + (i + 1));
    if (i) await r.clock.runFor(10);
    assert.equal(await countText(r), seq[i][0], 'beat ' + (i + 1) + ' of the cue bar and the count-in');
    assert.equal(await boxes(r), seq[i][1], 'the boxes on beat ' + (i + 1));
    if (i === 0) {
      // From a drum stool: the cue word is the heaviest type on the screen, white; no labels.
      const look = await bigWord(r);
      assert.deepEqual([look.small, look.color], [0, 'rgb(255, 255, 255)'], 'READY: white, no labels');
      assert.ok(look.weight >= 700 && look.size >= 100, 'READY is bold and big on a tablet: ' + JSON.stringify(look));
      assert.ok(await panelClear(r), 'the cue bar never covers the first line');
      await shot(r, 'tablet-portrait-2-cue-ready', ['dark']);
    }
    if (i === 2) assert.equal((await bigWord(r)).color, 'rgb(255, 216, 74)', 'READY SET in white, then gold numbers');
    if (i === 4) {
      const look = await bigWord(r);
      assert.deepEqual([look.small, look.color], [0, 'rgb(127, 227, 189)'], 'the only bar is the last one: green, no label');
      assert.equal(await r.innerText(SM + ' .sl-bars'), 'Last bar');
      assert.equal(await r.$eval(SM + ' .sl-beats .on', (e) => e.textContent), '1', 'the row: the cue words done, 1 lit');
      assert.equal(await r.locator(SM + ' .sl-beats .done').count(), 4, 'READY SET 3 4 done');
      await shot(r, 'tablet-portrait-2-count-1', ['dark']);
    }
  }
  await r.clock.runFor(500);   // the song's beat 1
  assert.equal(await countText(r), 'Play');
  assert.equal(await boxes(r), 'G.', 'the first beat of the song, gold');
  await r.clock.runFor(500);
  assert.equal(await countText(r), '4', 'intro: first line in 4 s');
  await r.clock.runFor(3500);
  assert.deepEqual(await cur(r), { i: 0, text: 'The harbor hums a quiet tune', guess: false }, 'the first line on time (beat 8)');
  // While the song plays: only the words and the click. The one button is the close.
  assert.deepEqual(await visibleButtons(r), ['sm-fs', 'sm-x'], 'no buttons but Full screen (request 551) and the close');
  assert.equal(await where(r), 'Harbor Lights', 'just the title');
  spot = await reading(r);
  assert.ok(spot.size >= 50, 'big on a tablet: ' + spot.size);
  assert.equal(spot.color, 'rgb(255, 216, 74)', 'gold'); assert.equal(spot.bar, 'rgb(255, 216, 74)', 'gold bar on its left');
  assert.ok(spot.inView && spot.wide, JSON.stringify(spot));
  assert.ok(spot.below >= 6, 'more lyrics on screen: ' + spot.below + ' next lines below the gold one');
  await r.clock.runFor(2000);
  assert.equal((await cur(r)).i, 1, 'moves by itself on the click\'s clock');
  await r.clock.runFor(2000);
  const g = await cur(r);
  // STAGE-GIG-FIXES (Rich Dec 25: "i'll hardly ever be able to reach for the screen"): no "guessing" box any more.
  assert.deepEqual(g, { i: 2, text: 'Every rope is tied for night', guess: false }, 'three lines with no correction: still solid gold');
  assert.equal(await r.$eval(SM + ' .sl-line.cur', (e) => getComputedStyle(e).outlineStyle), 'none', 'no dashed outline');
  assert.equal(await r.$eval(SM + ' .sl-line.cur', (e) => getComputedStyle(e, '::after').content), 'none', 'nothing asks for a tap');
  spot = await reading(r);
  assert.ok(spot.inView && spot.at > 0.15 && spot.at < 0.38, 'about a third down, the line and the next 2 on screen: ' + JSON.stringify(spot));
  assert.equal(spot.above, 2, 'the 2 lines sung, faded above it');
  await shot(r, 'tablet-portrait-4-hands-free');
  await r.keyboard.press('ArrowRight');   // the singer is on the next line: one press puts it right
  assert.deepEqual(await cur(r), { i: 3, text: 'Copper lights on the water', guess: false });
  await shot(r, 'tablet-portrait-3-following');
  // Sideways on the stand: the same screen; the words in a centred column about 34 characters wide.
  await r.setViewportSize({ width: 1180, height: 820 });
  await r.clock.runFor(100);
  spot = await reading(r);
  assert.ok(spot.at > 0.15 && spot.at < 0.38 && spot.inView && spot.wide && spot.size >= 40, 'landscape: ' + JSON.stringify(spot));
  const colBox = await r.locator(SM + ' .sl-col').boundingBox();
  assert.ok(colBox.x > 150 && colBox.width < 900, 'a centred column: ' + JSON.stringify(colBox));
  await shot(r, 'tablet-landscape-following');
  await r.setViewportSize({ width: 820, height: 1180 });
  await r.clock.runFor(100);
  // The band repeats the chorus: hold forward for the next part (the press already moved a line); hold back for the
  // start of the part, again for the part before. Holding forward never ends the song.
  await r.keyboard.down('ArrowRight'); await r.clock.runFor(700); await r.keyboard.down('ArrowRight'); await r.keyboard.up('ArrowRight');
  assert.deepEqual(await cur(r), { i: 5, text: 'Copper lights on the water', guess: false }, 'held forward: the second chorus');
  await r.keyboard.down('ArrowLeft'); await r.clock.runFor(700); await r.keyboard.down('ArrowLeft'); await r.keyboard.up('ArrowLeft');
  assert.equal((await cur(r)).i, 3, 'held back at a part\'s start: the part before');
  await r.keyboard.press('ArrowRight');
  await r.keyboard.down('ArrowLeft'); await r.clock.runFor(700); await r.keyboard.down('ArrowLeft'); await r.keyboard.up('ArrowLeft');
  assert.equal((await cur(r)).i, 3, 'held back mid-part: the start of this part');
  await r.keyboard.down('ArrowLeft'); await r.clock.runFor(700); await r.keyboard.down('ArrowLeft'); await r.keyboard.up('ArrowLeft');
  assert.equal((await cur(r)).i, 0, 'and again: the start of Verse 1');
  // Holding back at the very start of the song stops it.
  await r.keyboard.down('ArrowLeft'); await r.clock.runFor(700); await r.keyboard.down('ArrowLeft'); await r.keyboard.up('ArrowLeft');
  assert.equal(await r.innerText(SM + ' .sl-done'), 'Song done');
  assert.ok(await r.isVisible(SM + ' .sm-nav'), 'Next song is back');
  assert.match(await r.innerText(SM + ' .sl-again'), /Start again/);
  assert.equal(await boxes(r), '..', 'the click stops with the song');
  await r.clock.resume();
  // Stopped, the pedal goes to the next song. Northbound Train has no lyrics and no BPM: Stage mode's song card.
  await r.keyboard.press('ArrowRight');
  await r.waitForSelector(SM + ' .sm-title');
  assert.equal(await r.innerText(SM + ' .sm-title'), 'Northbound Train');
  assert.match(await r.innerText(SM + ' .st-notempo'), /No tempo saved: no click for this song\./, 'a quiet line, with Tap tempo for tonight');
  assert.equal(await r.locator(SM + ' .sl, ' + SM + ' .sc-bar').count(), 0, 'no lyrics view, no click without a BPM');
  assert.equal(await r.innerText(SM + ' .sm-fwd'), 'Next ›');
  assert.equal(await r.innerText(SM + ' .sm-back'), '‹ Previous');
  await shot(r, 'tablet-portrait-5-song-without-lyrics', ['dark']);
  await r.keyboard.press('ArrowRight');
  assert.match(await where(r), /^Salt and Rain\n/);
  assert.doesNotMatch(await r.innerText(SM), /pedal/i, 'pedal help lives in Gig setup, not on the stage');
  await r.keyboard.press('ArrowLeft');    // stopped: back a song
  assert.equal(await r.innerText(SM + ' .sm-title'), 'Northbound Train');
  await r.keyboard.press('ArrowRight');
  // Salt and Rain, no timing: it moves at an even pace by itself (STAGE-GIG-FIXES); the pedal steps the lines after the
  // count-in; past the last line the song is done.
  await r.clock.pauseAt((await r.evaluate(() => Date.now())) + 1000);
  await r.keyboard.press('ArrowRight');
  assert.ok(await settling(r), '1 bar to get ready');
  await r.clock.runFor(2000); assert.equal(await countText(r), 'READY');
  await r.clock.runFor(2000); assert.equal(await countText(r), '1');
  await r.clock.runFor(1990); assert.equal(await cur(r), null, 'still counting the band in');
  await r.clock.runFor(10);
  assert.deepEqual(await cur(r), { i: 0, text: 'Salt on the window, rain on the road', guess: false }, 'no timing: the first line lights on the song\'s beat 1');
  await r.keyboard.press('PageDown'); await r.keyboard.press('ArrowRight');
  assert.deepEqual(await cur(r), { i: 2, text: 'Oh the river runs <slow> & "steady"', guess: false }, 'shown exactly as typed');
  await r.keyboard.press('PageUp');
  assert.equal((await cur(r)).i, 1);
  for (let i = 0; i < 4; i++) await r.keyboard.press('ArrowRight');
  assert.equal((await cur(r)).i, 5, 'the last line');
  assert.equal(await where(r), 'Salt and Rain', 'the pedal never leaves a running song');
  await r.keyboard.press('ArrowRight');   // past the last line: the song is done
  assert.equal(await r.innerText(SM + ' .sl-done'), 'Song done');
  await r.clock.resume();
  await r.keyboard.press('Escape');
  assert.equal(await r.locator(SM).count(), 0, 'between songs Escape closes');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

test('LYR3 all touch on a phone: Start, tap your line, drag to look, a brush never jumps back, swipes, End to stop, nothing mid-song ends or skips the song', async () => {
  assert.ok(jo, 'LYR1 ran');
  const p = jo.page;
  await setlistMenu(p, 'Dockside Set', 'Gig mode');
  await p.waitForSelector(SM + ' .sl');
  assert.doesNotMatch(await p.innerText(SM), /pedal/i, 'the screen makes sense with no pedal');
  // Targets a hand needs: Start, Previous and Next song big; ⋮ at least 48 px; the close is the app's 40 px circle with
  // its 44 px tap ring (STAGE-GIG-FIXES: the same close as every page).
  const sizes = await p.evaluate(() => Object.fromEntries(['.sl-start', '.sm-back', '.sm-fwd', '.sm-x', '.sm-menu'].map((q) => { const b = document.querySelector('#oot-stagemode ' + q).getBoundingClientRect(); return [q, Math.min(b.width, b.height)]; })));
  assert.ok(sizes['.sl-start'] >= 64 && sizes['.sm-back'] >= 56 && sizes['.sm-fwd'] >= 56 && sizes['.sm-x'] >= 40 && sizes['.sm-menu'] >= 48, JSON.stringify(sizes));
  await shot(p, 'phone-6-stage-ready');

  await p.clock.install(); await p.clock.pauseAt(Date.now() + 1000);
  await p.click(SM + ' .sl-start');
  assert.equal(await boxes(p), 'G.', 'the click starts at Start');
  assert.ok(await settling(p));
  await p.clock.runFor(250);
  const cancel = await p.locator(SM + ' .sl-cancel').boundingBox();
  assert.ok(cancel.height >= 48, 'a small Cancel, still 48 px tall');
  await shot(p, 'phone-7-stage-get-ready', ['dark']);
  await p.click(SM + ' .sl-cancel');   // a false start
  assert.ok(await p.isVisible(SM + ' .sl-start'), 'back to Ready');
  await p.clock.runFor(500);
  await p.click(SM + ' .sl-start');
  await p.clock.runFor(2000);
  assert.equal(await countText(p), 'READY', '1 bar after Start');
  assert.ok(await panelClear(p), 'phone: the cue bar never covers the first line');
  assert.ok((await bigWord(p)).size >= 56, 'phone: READY at least 56 px');
  await shot(p, 'phone-7-stage-cue', ['dark']);
  await p.clock.runFor(2000); assert.equal(await countText(p), '1', 'a bar later: the count-in');
  await p.clock.runFor(2000); assert.equal(await countText(p), '2', 'its second bar (3 bars unless changed) starts with its number');
  await p.clock.runFor(2000); assert.equal(await countText(p), '3', 'its third bar');
  await p.clock.runFor(2000); assert.equal(await countText(p), 'Play', 'the song starts on the click');
  await shot(p, 'phone-7-stage-intro', ['dark']);
  // Catch up: a tap on the first line as it's sung (a bit early).
  await p.clock.runFor(3500);
  await p.locator(SM + ' .sl-line[data-i="0"]').click();
  assert.deepEqual(await cur(p), { i: 0, text: 'The harbor hums a quiet tune', guess: false });
  let spot = await reading(p);
  assert.ok(spot.inView && spot.wide && spot.size >= 28, 'phone: ' + JSON.stringify(spot));
  assert.ok(spot.below >= 6, 'phone: ' + spot.below + ' next lines below the gold one');
  assert.deepEqual(await visibleButtons(p), ['sm-fs', 'sm-x'], 'mid-song: no buttons but Full screen (request 551) and the close');
  assert.equal(await p.innerText(SM + ' .sl-hint'), 'Drag to look · tap your line to catch up', 'the first song of the night says how');
  await shot(p, 'phone-8-stage-line');
  await p.locator(SM + ' .sl-line[data-i="2"]').click();
  assert.equal((await cur(p)).i, 2, 'a tap on a later line: the band is there');

  // Mis-touch: a drag only looks; it never moves the line, and the view glides back.
  const before = await cur(p), y0 = await colY(p);
  const vb = await p.locator(SM + ' .sl-view').boundingBox();
  await p.mouse.move(vb.x + vb.width / 2, vb.y + vb.height * 0.7); await p.mouse.down();
  await p.mouse.move(vb.x + vb.width / 2, vb.y + vb.height * 0.5, { steps: 6 }); await p.mouse.move(vb.x + vb.width / 2, vb.y + vb.height * 0.3, { steps: 6 });
  await p.mouse.up();
  assert.deepEqual(await cur(p), before, 'a drag never changes the line');
  assert.ok((await p.evaluate(() => OOT_STAGE_MODE._state().lyr.state().looking)) && Math.abs((await colY(p)) - y0) > 100, 'it only looks');
  assert.ok(await p.isHidden(SM + ' .sm-nav'), 'nor brings back Next song');
  await p.clock.runFor(3100);
  assert.equal(await p.evaluate(() => OOT_STAGE_MODE._state().lyr.state().looking), false, 'after 3 s the view glides back to the line');
  // A brush on a sung line doesn't jump back; a 0.3 s press does.
  const c = (await cur(p)).i;
  await p.locator(SM + ' .sl-line[data-i="' + (c - 1) + '"]').click();
  assert.equal((await cur(p)).i, c, 'a quick touch on a sung line does nothing');
  const sung = await p.locator(SM + ' .sl-line[data-i="' + (c - 1) + '"]').boundingBox();
  await p.mouse.move(sung.x + 40, sung.y + sung.height / 2); await p.mouse.down(); await p.clock.runFor(350); await p.mouse.up();
  assert.equal((await cur(p)).i, c - 1, 'a press on a sung line goes back to it');
  await swipe(p, 'left');
  assert.equal((await cur(p)).i, c, 'mid-song a swipe moves a line');
  assert.equal(await where(p), 'Harbor Lights', '…never the song');
  await swipe(p, 'right');
  assert.equal((await cur(p)).i, c - 1);
  // A tap on the empty bottom of the screen never ends or skips the song. (The close closes Stage mode with one tap,
  // mid-song too: browser/stagegig.browser.test.mjs GIG2.)
  await p.mouse.click(vb.x + vb.width / 2, vb.y + vb.height - 8);
  assert.ok(await p.evaluate(() => OOT_STAGE_MODE._state().lyr.running()), 'a tap on the empty screen does nothing');
  await p.keyboard.press('End');   // stop it (a keyboard's End key)
  assert.equal(await p.innerText(SM + ' .sl-done'), 'Song done');
  assert.equal(await p.innerText(SM + ' .sm-fwd'), 'Next song ›\nNorthbound Train');
  await shot(p, 'phone-9-stage-done', ['dark']);
  await p.clock.resume();
  // Between songs: Next song, then a swipe.
  await p.click(SM + ' .sm-fwd');
  await p.waitForSelector(SM + ' .sm-title');
  assert.equal(await p.innerText(SM + ' .sm-title'), 'Northbound Train');
  const b = await p.locator(SM + ' .sm-body').boundingBox();
  const sy = b.y + b.height * 0.88;   // below the song's facts and its no-tempo line
  await p.mouse.move(b.x + b.width * 0.8, sy); await p.mouse.down();
  await p.mouse.move(b.x + b.width * 0.5, sy, { steps: 4 }); await p.mouse.move(b.x + b.width * 0.2, sy, { steps: 4 }); await p.mouse.up();
  await p.waitForSelector(SM + ' .sl');
  assert.match(await where(p), /^Salt and Rain\n/);
  // No time to get ready on this phone (⋮ → Stage settings → None): Start goes straight to the cue bar.
  await p.click(SM + ' .sm-menu');
  await p.waitForSelector('#oot-stageset');
  assert.equal(await p.innerText('#oot-stageset .ss-settle'), '1 bar', '1 bar unless changed');
  await p.click('#oot-stageset .ss-settle-minus');
  assert.equal(await p.innerText('#oot-stageset .ss-settle'), 'None');
  await p.click('#oot-stageset .ss-done');
  assert.equal(await p.innerText(SM + ' .sl-plan'), 'or stomp · READY SET 3 4 · count 3 bars');
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000);
  await p.click(SM + ' .sl-start');
  assert.equal(await countText(p), 'READY');
  await p.click(SM + ' .sl-cancel');
  await p.clock.runFor(500);
  await p.click(SM + ' .sl-start');
  // 4/4 at 120: READY · SET · 3 · 4, then 3 bars of 1 · 2 · 3 · 4, each on its beat; the first line lights at 8.0 s.
  const bars3 = (w) => [].concat(w, ['2'], w.slice(1), ['3'], w.slice(1));
  await counted(p, ['READY', 'SET', '3', '4'].concat(bars3(['1', '2', '3', '4'])), 500);
  assert.deepEqual(await cur(p), { i: 0, text: 'Salt on the window, rain on the road', guess: false }, 'the first line at 8.0 s');
  await p.locator(SM + ' .sl-line[data-i="5"]').click();
  assert.equal((await cur(p)).i, 5, 'no timing: tap the line you\'re on');
  await swipe(p, 'left');
  assert.equal(await p.innerText(SM + ' .sl-done'), 'Song done', 'a swipe past the last line ends it');
  // 3/4: READY · SET · 3, then 3 bars of 1 · 2 · 3.
  await p.click(SM + ' .sm-fwd');
  await p.waitForFunction(() => /^Lantern Waltz/.test((document.querySelector('#oot-stagemode .sm-where') || {}).textContent || ''));
  assert.equal(await p.innerText(SM + ' .sl-plan'), 'or stomp · READY SET 3 · count 3 bars');
  await p.click(SM + ' .sl-start');
  await counted(p, ['READY', 'SET', '3'].concat(bars3(['1', '2', '3'])), 500);
  assert.equal((await cur(p)).i, 0, 'the first line after four bars of 3/4 (6.0 s)');
  await swipe(p, 'left'); await swipe(p, 'left');
  assert.equal(await p.innerText(SM + ' .sl-done'), 'Song done');
  // 6/8 counted in the big pulse: READY · SET, then 3 bars of 1 · 2.
  await p.click(SM + ' .sm-fwd');
  await p.waitForFunction(() => /^Tide Jig/.test((document.querySelector('#oot-stagemode .sm-where') || {}).textContent || ''));
  await p.click(SM + ' .sl-start');
  await shot(p, 'phone-9-six-eight-cue', ['dark']);
  await counted(p, ['READY', 'SET'].concat(bars3(['1', '2'])), 500);
  assert.equal((await cur(p)).i, 0, 'the first line after four bars of 6/8 (4.0 s)');
  await p.keyboard.press('End');   // stop it (a keyboard's End key)
  await p.clock.resume();
  await p.click(SM + ' .sm-x');
  assert.equal(await p.locator(SM).count(), 0, 'between songs a tap on ✕ closes');
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');
});

const CHO = (n) => new URL('../test/fixtures/chordpro/' + n, import.meta.url).pathname;
test('LYR4 ChordPro: import a Songbook file from the lyrics card with a preview; formatting on a bandmate\'s stage; replacing asks; many songs from Songs ⋮', async () => {
  const k = kit.page;
  await J.closeOverlays(k);
  await J.openTab(k, 'songs', '#library-list');
  await addSong(k, 'Lantern Road', 'The Fictionals');
  await openSong(k, 'Lantern Road');
  assert.match(await songMenuText(k, '.sd-lyr-imp'), /^Import a lyrics file/);
  await shot(k, 'phone-10-chordpro-card');
  const [chooser] = await Promise.all([k.waitForEvent('filechooser'), (async () => { await songMenu(k, '.sd-lyr-imp'); await k.click('#oot-chopro .cp-file'); })()]);
  await chooser.setFiles(CHO('lantern-road.cho'));   // shortcut: the file is handed to the picker (named above)
  await k.waitForFunction(() => document.querySelectorAll('#oot-chopro .lyr-part').length === 8, null, { timeout: 10000 });
  assert.equal(await k.innerText('#oot-chopro .cp-src'), 'lantern-road.cho');
  assert.deepEqual(await k.$$eval('#oot-chopro .lyr-part > .onb-label', (e) => e.map((x) => x.textContent)), ['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Fiddle solo', 'Bridge', 'Last chorus']);
  const facts = await k.$$eval('#oot-chopro .cp-fact', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(facts, ['Key D added to the song', 'BPM 96 added to the song', 'Time 3/4 added to the song', 'Capo 2 for reference, not saved']);
  assert.equal(await k.innerText('#oot-chopro .lyr-pline.lf-b'), 'Every mile is a song I know', 'bold');
  assert.deepEqual(await k.$$eval('#oot-chopro .lyr-pline.lf-h', (e) => e.map((x) => x.textContent)), ['Lantern road, lantern road', 'Lantern road, lantern road'], 'highlighted (the chorus and its repeat)');
  assert.deepEqual(await k.$$eval('#oot-chopro .lyr-pnote', (e) => e.map((x) => x.textContent)), ['Build slowly, drums on the second line', 'softer here', 'Last chorus: everyone sings']);
  assert.ok(!/\[(D|G|A|Bm)\]/.test(await k.innerText('#oot-chopro .lyr-prev')), 'no chords in the words');
  assert.equal(await k.innerText('#oot-chopro .cp-sum'), '8 parts · 11 lines · 3 notes · chords kept for later, not shown yet');
  await shot(k, 'phone-11-chordpro-preview');
  await k.click('#oot-chopro .cp-use');
  await waitForToast(k, (t) => t.text === 'Imported Lantern Road: 8 parts · 11 lines · key, BPM, time added');
  await k.waitForSelector('#oot-chopro', { state: 'detached' });
  assert.match(await songMenuText(k, '.sd-lyr-edit'), /^Edit lyrics/);
  assert.deepEqual([await k.inputValue('#si-key'), await k.inputValue('#si-bpm')], ['D', '96'], 'the song now has the file\'s key and BPM');
  const band = await k.evaluate(() => String(window._ootBandIdNow()));
  const libId = await k.evaluate(() => String((window.library || []).find((x) => x.title === 'Lantern Road').id));
  await testEnv.withSecurityRulesDisabled(async (c) => {   // shortcut: read back from the database (named above)
    const d = (await c.firestore().doc('bands/' + band + '/songdetails/' + libId).get()).data();
    assert.deepEqual([d.key, Number(d.bpm), d.ts], ['D', 96, '3/4']);
    const l = (await c.firestore().doc('bands/' + band + '/lyrics/' + libId).get()).data();
    assert.equal(l.parts[1].chords[0], '[D]Lantern road and the [G]lamps burn low', 'chords stored for the later chords feature');
  });
  await closeSongPage(k);

  // Jo, on his own phone: the editor's preview and Stage mode show the bold and highlighted lines and the notes, no chords.
  const j = jo.page;
  await J.closeOverlays(j);
  await openSong(j, 'Lantern Road');
  await songMenu(j, '.sd-lyr-edit');
  await j.waitForSelector('#oot-lyred .lyr-pline.lf-b');
  await j.click('#oot-lyred .lyr-stage');
  await j.waitForSelector(SM + ' .sl');
  assert.equal(await j.innerText(SM + ' .sl-line.lf-b'), 'Every mile is a song I know');
  assert.equal(await j.locator(SM + ' .sl-line.lf-h').count(), 2);
  assert.deepEqual(await j.$$eval(SM + ' .sl-nt', (e) => e.map((x) => x.textContent)), ['Build slowly, drums on the second line', 'softer here', 'Last chorus: everyone sings']);
  assert.ok(!/\[(D|G|A|Bm)\]/.test(await j.innerText(SM + ' .sl-col')), 'chords are never on the stage screen yet');
  assert.match(await j.innerText(SM + ' .sl-plan'), /READY SET 3 · count 3 bars$/, 'the file\'s 3/4 counts the band in (3 bars)');
  await shot(j, 'phone-12-chordpro-stage', ['dark']);
  await j.click(SM + ' .sm-x');
  await j.click('#oot-lyred .lyr-close');

  // A paste into the editor that looks like ChordPro offers the import; importing over lyrics that are there asks first.
  await openSong(k, 'Harbor Lights');
  await songMenu(k, '.sd-lyr-edit');
  await k.waitForSelector('#oot-lyred .lyr-text');
  const harbor = await k.inputValue('#oot-lyred .lyr-text');
  await k.fill('#oot-lyred .lyr-text', fs.readFileSync(CHO('lantern-road.cho'), 'utf8'));
  await k.waitForSelector('#oot-lyred .lyr-cp:not([hidden])');
  await k.click('#oot-lyred .lyr-cp-go');
  await k.waitForSelector('#oot-chopro .lyr-part');
  assert.match(await k.innerText('#oot-chopro .cp-other'), /^The file is “Lantern Road” by The Fictionals\. Check it's this song; it keeps its name, Harbor Lights\.$/);
  await k.click('#oot-chopro .cp-use');
  await k.waitForSelector('#app-confirm-title');
  await k.waitForFunction(() => document.getElementById('app-confirm-title').textContent === 'Replace the lyrics?');
  assert.match(await k.innerText('#app-confirm'), /Harbor Lights already has lyrics \(5 parts · \d+ lines\)\. The import replaces them, and they have to be set to scroll again\./);
  await k.click('#app-confirm-cancel');   // Keep them
  await k.waitForTimeout(300);
  assert.ok(await k.isVisible('#oot-chopro'), 'nothing saved; the import is still open');
  await k.click('#oot-chopro .cp-cancel');
  await k.fill('#oot-lyred .lyr-text', harbor);
  await k.click('#oot-lyred .lyr-close');
  await closeSongPage(k);
  await openSong(k, 'Harbor Lights');
  assert.match(await songMenuText(k, '.sd-lyr-time'), /Done\. Tap to redo it/, 'Harbor Lights keeps its lyrics and their timing');
  await closeSongPage(k);

  // Many songs at once: Songs ⋮ → Import or paste songs → Choose a file, with a file holding two songs.
  await J.openTab(k, 'songs', '#songs-menu-btn');
  await k.click('#songs-menu-btn');
  await k.locator('.songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
  await k.waitForSelector('#import-songs-file-btn', { state: 'visible' });
  const [ch2] = await Promise.all([k.waitForEvent('filechooser'), k.click('#import-songs-file-btn')]);
  await ch2.setFiles(CHO('two-songs-songbook.chopro'));   // shortcut: the file is handed to the picker (named above)
  await k.waitForFunction(() => document.querySelectorAll('#import-songs-preview-list .ip-row').length === 2, null, { timeout: 10000 });
  assert.deepEqual(await k.$$eval('#import-songs-preview-list .ip-row', (rs) => rs.map((r) => [r.querySelector('.ip-title').value, r.querySelector('.ip-artist').value, !!r.querySelector('.ip-lyr')])),
    [['Quiet Pier', 'The Fictionals', true], ['Salt Road', 'Copper Lane', true]]);
  assert.match(await k.innerText('#import-songs-preview-summary'), /^two-songs-songbook\.chopro · 2 songs · 2 to add/);
  await shot(k, 'phone-13-chordpro-bulk');
  const lyrToast = waitForToast(k, (t) => t.text === 'Lyrics saved for 2 songs', 20000);
  await k.click('#import-songs-commit-btn');
  await lyrToast;
  await openSong(k, 'Quiet Pier');
  assert.match(await songMenuText(k, '.sd-lyr-edit'), /^Edit lyrics/);
  await closeSongPage(k);
  const saltId = await k.evaluate(() => String((window.library || []).find((x) => x.title === 'Salt Road').id));
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const d = (await c.firestore().doc('bands/' + band + '/songdetails/' + saltId).get()).data();
    assert.deepEqual([Number(d.bpm), d.ts], [120, '6/8']);
  });
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');
});

/** Stage mode on Jo's phone, at the song named (‹ Back / Next song between songs, as a person would). */
async function stageAt(p, title) {
  if ((await p.locator(SM).count()) && !/ of 5\b/.test(await where(p))) { await p.click(SM + ' .sm-x'); await J.closeOverlays(p); }
  if (await p.isVisible('#song-info-modal [aria-label="Close song details"]')) { await closeSongPage(p); await p.waitForSelector('#song-info-modal.on', { state: 'hidden' }); }
  if (!(await p.locator(SM).count())) { await setlistMenu(p, 'Dockside Set', 'Gig mode'); await p.waitForSelector(SM + ' .sm-body'); }
  for (let i = 0; i < 10; i++) {
    const w = await where(p);
    if (w.split('\n')[0] === title) return;
    const order = ['Harbor Lights', 'Northbound Train', 'Salt and Rain', 'Lantern Waltz', 'Tide Jig'];
    const here = order.findIndex((t) => w.startsWith(t) || (t === 'Northbound Train' && /Song 2 of 5/.test(w)));
    await p.click(SM + (here >= 0 && here < order.indexOf(title) ? ' .sm-fwd' : ' .sm-back'));
  }
  throw new Error('could not reach ' + title);
}
async function setBpm(p, title, bpm) {
  if (await p.locator(SM).count()) await p.click(SM + ' .sm-x');
  await openSong(p, title);
  await p.fill('#si-bpm', String(bpm));
  await p.click('#si-save-btn');
  await waitForToast(p, () => true).catch(() => {});
  if (await p.isVisible('#song-info-modal [aria-label="Close song details"]')) await closeSongPage(p);
  await p.waitForSelector('#song-info-modal.on', { state: 'hidden' });
}
/** Two fingers on the lyrics, apart by `factor` (touch points through the browser's DevTools input, as a touchscreen sends). */
async function pinch(p, cdp, factor) {
  const b = await p.locator(SM + ' .sl-view').boundingBox();
  const cx = b.x + b.width / 2, cy = b.y + b.height * 0.6, d0 = 60;
  const pts = (d) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) });
  for (let i = 0; i < 3; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0) });   // both fingers down, still
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 * (1 + (factor - 1) * i / 6)) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 * factor) });
  await p.waitForTimeout(150);   // moves are delivered with the next frame
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const shown = await p.innerText(SM + ' .sm-toast');
  return shown;
}
const lineSize = (p) => p.$eval(SM + ' .sl-line[data-i="1"]', (e) => parseFloat(getComputedStyle(e).fontSize));

test('LYR5 Gig setup on a phone: the click Visual / Audio / Both / Off with the cue and count spoken on the beat (60 and 180 BPM, 4/4 and 3/4), pinch to resize every song, custom pedal buttons, line buttons and song info', async () => {
  assert.ok(jo, 'LYR1 ran');
  const p = jo.page;
  await J.closeOverlays(p);
  await stageAt(p, 'Salt and Rain');
  // ── The click: Visual by default; Both adds the sound and the spoken cue and count ──
  await p.click(SM + ' .sm-menu');
  await p.waitForSelector('#oot-stageset');
  assert.equal(await p.getAttribute('#oot-stageset .ss-click[aria-pressed="true"]', 'data-mode'), 'visual', 'Visual unless changed');
  assert.ok(await p.isHidden('#oot-stageset .ss-vol'), 'no volume for a silent click');
  await shot(p, 'phone-14-stage-settings');
  await p.click('#oot-stageset .ss-click[data-mode="off"]');
  assert.equal(await p.innerText('#oot-stageset .ss-click-help'), 'No click. The cue and count words still show on screen.');
  await p.click('#oot-stageset .ss-click[data-mode="both"]');
  assert.ok(await p.isVisible('#oot-stageset .ss-vol'), 'volume for the sound');
  assert.equal(Number(await p.inputValue('#oot-stageset .ss-volume')), 0.85, 'loud enough for a phone speaker unless turned down');
  assert.equal(await p.innerText('#oot-stageset .ss-settle'), 'None', 'Jo\'s choice in LYR3, kept on this phone');
  await p.click('#oot-stageset .ss-settle-plus');
  assert.equal(await p.innerText('#oot-stageset .ss-settle'), '1 bar');
  await p.click('#oot-stageset .ss-done');
  await p.waitForTimeout(600);   // the spoken words decode once, after the first tap (a real wait)

  // ── At 60 and 180 BPM, in 4/4 and 3/4: the first click at Start, exactly 1 bar, then READY SET … and 3 bars of
  // 1 2 3 … (STAGE-GIG-FIXES), each booked on its beat on the audio clock, beat 1 of each bar accented.
  // (Shortcut: the booked sounds are read from the click's log with page.evaluate.)
  // (Shortcut: the page's clock is the test's, so the sound's clock is made to follow it; a real one kept its own time and
  // the click rightly left out what it could no longer play on the beat.)
  await p.evaluate(() => Object.defineProperty(BaseAudioContext.prototype, 'currentTime', { configurable: true, get() { return performance.now() / 1000; } }));
  await p.clock.fastForward(6000);   // readings of the real sound clock, taken a moment ago, count for 5 s
  for (const [title, beats, bpm] of [['Salt and Rain', 4, 60], ['Lantern Waltz', 3, 60], ['Salt and Rain', 4, 180], ['Lantern Waltz', 3, 180]]) {
    await setBpm(p, title, bpm);
    await stageAt(p, title);
    await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000);
    await p.evaluate(() => { window.OOT_STAGE_CLICK.log.length = 0; document.querySelector('#oot-stagemode .sl-start').addEventListener('click', () => { window.__tap = Date.now(); }, { capture: true, once: true }); });
    await p.click(SM + ' .sl-start'); const tap = await p.evaluate(() => window.__tap);   // the page's own time at the tap
    const beat = 60000 / bpm, bar = beat * beats;
    await p.clock.runFor(bar * 5 + beat / 2);
    const log = await p.evaluate(() => window.OOT_STAGE_CLICK.log.slice());
    const clicks = log.filter((e) => e.type === 'click'), spoken = log.filter((e) => e.type !== 'click');
    const tag = title + ' ' + beats + '/4 at ' + bpm;
    const t0 = clicks[0].at;   // CLICK-ACCURACY: the time this phone's sound takes to come out, after the tap
    assert.ok(t0 - tap >= 15 && t0 - tap < 120, tag + ': the first click sounds at Start (' + (t0 - tap) + ' ms after the tap)');
    clicks.forEach((c, i) => assert.ok(Math.abs(c.at - (t0 + i * beat)) < 0.5, tag + ': click ' + (i + 1) + ' on its beat'));
    assert.ok(clicks.length >= beats * 5, tag + ': the click runs through get ready, the cue bar and the 3-bar count-in');
    clicks.forEach((c, i) => assert.equal(c.down, i % beats === 0, tag + ': click ' + (i + 1) + (i % beats ? ' plain' : ' accented (beat 1)')));
    const one = beats === 4 ? ['1', '2', '3', '4'] : ['1', '2', '3'];
    const want = (beats === 4 ? ['READY', 'SET', '3', '4'] : ['READY', 'SET', '3']).concat(one, ['2'].concat(one.slice(1)), ['3'].concat(one.slice(1)));
    assert.deepEqual(spoken.map((e) => e.word), want, tag + ': the cue and the count, spoken');
    assert.deepEqual([...new Set(spoken.map((e) => e.type))], ['voice'], tag + ': in the bundled voice');
    assert.ok(Math.abs(spoken[0].at - t0 - bar) < 0.5, tag + ': exactly one bar of click before READY (' + (spoken[0].at - t0) + ' ms)');
    spoken.forEach((e, j) => assert.ok(Math.abs(e.at - (t0 + bar + j * beat)) < 0.5, tag + ': ' + e.word + ' on its beat'));
    spoken.forEach((e, j) => { if (j >= beats && (j - beats) % beats === 0) assert.equal(e.word, String((j - beats) / beats + 1), tag + ': each count bar starts with its number'); });
    for (const e of log) assert.ok(Math.abs((e.when - e.ctxAt) - Math.max(0, (e.at - e.now) / 1000)) < 1e-6, tag + ': booked at its beat\'s audio time');
    await p.keyboard.press('End');
    await p.clock.resume();
  }

  // ── Pinch to resize (two fingers never tap or drag): one size, for every song, until the next pinch ──
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  // This phone still has sizes an older version kept for one song and for tonight (a shortcut: written to its storage).
  await p.evaluate(() => { localStorage.setItem('oot_stage_song_sizes', JSON.stringify({ x: 1.7 })); localStorage.setItem('oot_stage_tonight_sizes', JSON.stringify({ day: 'x', sizes: { x: 1.7 } })); });
  await stageAt(p, 'Salt and Rain');
  const base = await lineSize(p);
  assert.ok(base >= 24, 'dense but readable: the next lines at ' + base + ' px');
  assert.equal(await pinch(p, cdp, 1.5), 'Text 150%\nall songs', 'the size shows in the top bar as you pinch');
  assert.ok(Math.abs((await lineSize(p)) - base * 1.5) < 1, 'bigger');
  assert.ok(await p.isVisible(SM + ' .sl-start'), 'still at Ready: a pinch never starts or taps anything');
  assert.equal(await p.innerText(SM + ' .sm-say'), 'Text 150%, all songs', 'said aloud for a screen reader');
  assert.deepEqual(await p.evaluate(() => ['oot_stage_song_sizes', 'oot_stage_tonight_sizes'].map((k) => localStorage.getItem(k))), [null, null], 'older one-song sizes are gone');
  await shot(p, 'phone-15-pinch-keep', ['dark']);
  await p.waitForTimeout(400);   // a pinch's own fingers press nothing for a third of a second
  await p.click(SM + ' .sm-fwd');
  await p.waitForFunction(() => /^Lantern Waltz/.test(document.querySelector('#oot-stagemode .sm-where').textContent));
  assert.ok(Math.abs((await lineSize(p)) - base * 1.5) < 1, 'the next song has it too');
  assert.match(await pinch(p, cdp, 0.8), /^Text 120%/);
  await p.waitForTimeout(400);
  await p.click(SM + ' .sm-x');   // close and reopen
  for (const t of ['Lantern Waltz', 'Salt and Rain', 'Harbor Lights']) { await stageAt(p, t); assert.ok(Math.abs((await lineSize(p)) - base * 1.2) < 1, t + ': the one size'); }
  // Mid-song: the line doesn't move, and nothing pops up.
  await stageAt(p, 'Salt and Rain');
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000);
  await p.click(SM + ' .sl-start');
  await p.clock.runFor(5 * 4 * 333.34 + 150);   // the sound's lead (CLICK-ACCURACY), get ready, the cue bar and 3 bars of count-in
  await p.locator(SM + ' .sl-line[data-i="1"]').click();
  const mid = await cur(p);
  assert.equal(mid.i, 1);
  assert.match(await pinch(p, cdp, 1.25), /^Text 150%/);
  assert.deepEqual(await cur(p), mid, 'the pinch didn\'t move the line');
  await p.keyboard.press('End');
  await p.clock.resume(); await p.waitForTimeout(400);
  // Gig setup: the same one size.
  await p.click(SM + ' .sm-menu');
  assert.equal(await p.innerText('#oot-stageset .ss-size'), '150%');
  assert.equal(await p.locator('#oot-stageset .ss-reset').count(), 0, 'nothing to reset');
  await p.click('#oot-stageset .ss-size-minus');
  await p.click('#oot-stageset .ss-done');
  assert.ok(Math.abs((await lineSize(p)) - base * 1.4) < 1, 'A\u2212 changes it too');
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });

  // ── A stomp box with several buttons: each job learns its button; unassigned keys do nothing ──
  await p.click(SM + ' .sm-menu');
  for (const [job, keyName] of [['go', 'b'], ['back', 'a'], ['song', 'n'], ['part', 'p']]) {
    await p.click('#oot-stageset .ss-pd[data-job="' + job + '"] .ss-learn');
    assert.equal(await p.innerText('#oot-stageset .ss-pd[data-job="' + job + '"] .ss-pd-key'), 'Press the button now…');
    await p.keyboard.press(keyName);
    assert.equal(await p.innerText('#oot-stageset .ss-pd[data-job="' + job + '"] .ss-pd-key'), 'Button: ' + keyName);
  }
  await p.keyboard.press('x');
  assert.equal(await p.innerText('#oot-stageset .ss-pedal'), 'x does nothing in Gig mode.', 'the test line says what a button does');
  await p.keyboard.press('p');
  assert.equal(await p.innerText('#oot-stageset .ss-pedal'), 'p works: Next part.');
  await shot(p, 'phone-16-pedal-buttons', ['dark']);
  await p.click('#oot-stageset .ss-done');
  await p.keyboard.press('n');
  assert.match(await where(p), /^Lantern Waltz\n/, 'Next song button, between songs');
  await p.keyboard.press('a');
  assert.match(await where(p), /^Salt and Rain\n/, 'back');
  await p.keyboard.press('x');
  assert.match(await where(p), /^Salt and Rain\n/, 'an unassigned key does nothing');
  assert.ok(await p.isVisible(SM + ' .sl-start'));
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000);
  await p.keyboard.press('b');
  assert.ok(await settling(p), 'the Start button starts');
  await p.keyboard.press('a');
  assert.ok(await p.isVisible(SM + ' .sl-start'), 'back cancels');
  await p.keyboard.press('b');
  await p.clock.runFor(4 * 5 * 333.34 + 150);
  assert.equal((await cur(p)).i, 0);
  await p.keyboard.press('b'); assert.equal((await cur(p)).i, 1, 'Start / next line: the next line');
  await p.keyboard.press('p'); assert.equal((await cur(p)).i, 2, 'Next part');
  await p.keyboard.press('n'); assert.equal((await cur(p)).i, 2, 'Next song does nothing mid-song');
  assert.match(await where(p), /^Salt and Rain/);
  await p.keyboard.press('a'); assert.equal((await cur(p)).i, 1, 'Back a line');
  await p.keyboard.press('ArrowRight'); assert.equal((await cur(p)).i, 2, 'the usual keys still work where no button took them');
  await p.keyboard.press('End');
  await p.clock.resume();

  // ── For people who want them: line buttons while playing, and the song's key, BPM and time at Ready ──
  await p.click(SM + ' .sm-menu');
  for (const job of ['go', 'back', 'song', 'part']) await p.click('#oot-stageset .ss-pd[data-job="' + job + '"] .ss-unlearn');
  assert.equal(await p.innerText('#oot-stageset .ss-pd[data-job="go"] .ss-pd-key'), 'Usual keys: → ↓ PageDown Space');
  await p.check('#oot-stageset .ss-linebtns'); await p.check('#oot-stageset .ss-songinfo');
  await p.click('#oot-stageset .ss-done');
  assert.match(await p.innerText(SM + ' .sl-facts'), /Key\s*Em\s*BPM\s*180\s*Time\s*4\/4/);
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000);
  await p.click(SM + ' .sl-again, ' + SM + ' .sl-start');
  await p.clock.runFor(4 * 5 * 333.34 + 150);
  assert.ok(await p.isHidden(SM + ' .sl-facts'), 'song info only at Ready');
  const lbs = await p.evaluate(() => Array.from(document.querySelectorAll('#oot-stagemode .sl-lb')).map((b) => [b.textContent, b.getBoundingClientRect().height >= 56]));
  assert.deepEqual(lbs, [['‹ Line', true], ['Line ›', true], ['Part »', true]]);
  await p.click(SM + ' .sl-next'); assert.equal((await cur(p)).i, 1);
  await p.click(SM + ' .sl-npart'); assert.equal((await cur(p)).i, 2);
  await p.click(SM + ' .sl-prev'); assert.equal((await cur(p)).i, 1);
  await shot(p, 'phone-17-line-buttons', ['dark']);
  await p.keyboard.press('End');
  await p.clock.resume();
  await p.click(SM + ' .sm-menu');
  await p.uncheck('#oot-stageset .ss-linebtns'); await p.uncheck('#oot-stageset .ss-songinfo');
  await p.click('#oot-stageset .ss-click[data-mode="visual"]');
  await p.click('#oot-stageset .ss-done');
  await p.click(SM + ' .sm-x');
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');
});
