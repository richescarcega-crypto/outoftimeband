// STAGE-LYRICS (approved Dec 24; Rich: phone first; tap-along timing is core; his live routine is next song → click →
// Start → a count-in → the song; built equally for a stomp box and for hands). Kit leads Copper Lane; Rue sings from a
// tablet with a page-turner pedal; Jo plays guitar and works his phone by hand.
//   LYR1 (setup, from nothing): Kit makes the band and three songs, pastes lyrics for Harbor Lights (Chorus x2 written
//        out, a guitar solo, a part renamed) and sets its timing by tapping Song starts and each line to the song's
//        recording (a nudge, a re-tap, Check it, the count-in); pastes Salt and Rain with no timing; publishes a setlist
//        with Northbound Train (no lyrics, no BPM) between them.
//   LYR2 (all keyboard, the pedal's stand-in, tablet 820 x 1180 then 1180 x 820): the pedal starts the song; a 4-beat
//        count-in at 120 BPM lasts 2 s with 4-3-2-1 showing and the two boxes flashing in turn, gold on the first beat;
//        the song starts on the click; the intro; the gold line moves on the click's clock; guessing after 3 lines; a
//        press snaps back; holding the pedal ends the song; then the pedal moves to the next song (never mid-song);
//        Northbound Train is Stage mode as before; Salt and Rain steps line by line and ends past its last line.
//   LYR3 (all touch, phone 412 px): no pedal hints; ♩ Click before Start and the count-in starts on its next beat;
//        Start; a tap on a line catches up; Line ›, ‹ Line, Part », a part label; a swipe moves lines, not songs; a
//        stray tap on End doesn't end it, a hold does; Next song and a swipe between songs; everything 56 px or more;
//        the current line and the next 2 always on screen.
// Shortcuts a musician can't take: emulator accounts; the pedal is a key press (what a Bluetooth page-turner sends);
// the song's YouTube player is a stand-in whose playback time the test sets (page.evaluate on window.__ytT), because
// the test machine can't reach YouTube; Stage mode's clock is Playwright's fake clock (page.clock), moved on by hand
// instead of waiting real seconds; the swipe is a mouse drag (the same pointer events a finger sends); tablet sizes are
// viewport sizes, not real iPads; screenshots switch the app's theme with toggleDarkMode (page.evaluate); a new phone
// is told no pedal has been used (localStorage cleared by a new browser profile, as on any new phone). The lyrics are
// invented for this test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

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
  await page.fill('#si-key', key);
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
const mode = (p) => p.innerText(SM + ' .sl-mode');
const countText = (p) => p.evaluate(() => (document.querySelector('#oot-stagemode .sl-count') || {}).getAttribute ? document.querySelector('#oot-stagemode .sl-count').getAttribute('data-n') : null);
const boxes = (p) => p.evaluate(() => Array.from(document.querySelectorAll('#oot-stagemode .sc-box')).map((b) => (b.classList.contains('on') ? (b.classList.contains('accent') ? 'G' : 'B') : '.')).join(''));
/** The current line's place, size and colours, and whether it and the next 2 lines are wholly inside the lyrics area. */
async function reading(p) {
  await p.waitForTimeout(350);   // the line's move (0.18 s) settles; a real wait, so the fake clock doesn't stop it
  return p.evaluate(() => {
    const v = document.querySelector('#oot-stagemode .sl-view').getBoundingClientRect();
    const c = document.querySelector('#oot-stagemode .sl-line.cur, #oot-stagemode .sl-line.ready');
    const r = c.getBoundingClientRect(), s = getComputedStyle(c);
    const i = Number(c.dataset.i), rows = Array.from(document.querySelectorAll('#oot-stagemode .sl-line'));
    const inView = rows.slice(i, i + 3).every((x) => { const b = x.getBoundingClientRect(); return b.top >= v.top - 1 && b.bottom <= v.bottom + 1; });
    return { at: (r.top - v.top) / v.height, size: parseFloat(s.fontSize), color: s.color, bar: s.borderLeftColor, inView, wide: document.getElementById('oot-stagemode').scrollWidth <= window.innerWidth };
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
  await k.waitForSelector('#si-body .sd-lyr-add');
  assert.match(await k.innerText('#si-body .sd-lyr-add'), /Add lyrics for Stage mode/);
  await shot(k, 'phone-1-song-details-empty');
  await k.click('#si-body .sd-lyr-add');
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
  await k.waitForSelector('#si-body .sd-lyr');
  assert.equal(await k.innerText('#si-body .sd-lyr-sum'), 'Verse 1 · Chorus · Chorus · Guitar solo · Last verse · 9 lines');
  assert.match(await k.innerText('#si-body .sd-lyr'), /Edited by Kit Lane/);
  assert.match(await k.innerText('#si-body .sd-lyr-timed'), /No timing yet/);
  await shot(k, 'phone-3-song-details-lyrics');

  // ── The timing: Song starts on beat 1 of the recording, then each line ──
  await k.click('#si-body .sd-lyr-time');
  await k.waitForSelector('#oot-lyrtime .yt-stub');
  assert.equal(await k.getAttribute('#oot-lyrtime .lt-src-yt', 'aria-pressed'), 'true', 'the song\'s recording');
  assert.equal(await k.inputValue('#oot-lyrtime .lt-bpm'), '120');
  assert.equal(await k.innerText('#oot-lyrtime .lt-cin'), '1 bar', 'count the band in for one bar');
  assert.equal(await k.innerText('#oot-lyrtime .lt-ts'), '4/4');
  assert.equal(await k.innerText('#oot-lyrtime .lt-settle'), 'Device', 'get-ready time: each player\'s own setting');
  assert.equal(await k.locator('#oot-lyrtime .lt-ask').count(), 0, 'it has a BPM: no tempo question');
  assert.equal(await k.innerText('#oot-lyrtime .lt-next'), '♩ Song starts');
  await shot(k, 'phone-4-timing-start', ['dark']);
  const TAPS = [10, 14, 16, 18, 20, 22, 24, 26, 28, 34, 36];   // the recording's time: beat 1, then the 10 lines
  for (let i = 0; i < TAPS.length; i++) {
    await k.evaluate((t) => { window.__ytT = t; }, TAPS[i]);
    if (i < 4) await k.click('#oot-lyrtime .lt-next'); else await k.keyboard.press(i % 2 ? 'Space' : 'ArrowRight');   // the button, then the pedal
    if (i === 5) await shot(k, 'phone-5-timing-tapping', ['dark']);
  }
  const times = () => k.$$eval('#oot-lyrtime .lt-row .lt-t', (els) => els.map((e) => e.textContent));
  assert.deepEqual(await times(), ['0:10.00', '0:04.00+8 beats', '0:06.00+12 beats', '0:08.00+16 beats', '0:10.00+20 beats', '0:12.00+24 beats', '0:14.00+28 beats', '0:16.00+32 beats', '0:18.00+36 beats', '0:24.00+48 beats', '0:26.00+52 beats']);
  // A nudge on the solo; the first downbeat nudged (every offset moves); a re-tap of the solo.
  await k.locator('#oot-lyrtime .lt-row', { hasText: 'Guitar solo' }).click();
  await k.click('#oot-lyrtime .lt-nudge-plus');
  assert.equal((await times())[8], '0:18.25+36.5 beats');
  await k.click('#oot-lyrtime .lt-nudge-minus');
  await k.locator('#oot-lyrtime .lt-row[data-i="start"]').click();
  await k.click('#oot-lyrtime .lt-nudge-plus');
  assert.equal((await times())[1], '0:03.75+7.5 beats');
  await k.click('#oot-lyrtime .lt-nudge-minus');
  await k.locator('#oot-lyrtime .lt-row', { hasText: 'Guitar solo' }).click();
  await k.click('#oot-lyrtime .lt-retap');
  assert.ok(Math.abs((await k.evaluate(() => window.__ytT)) - 25) < 0.01, 'plays from just before the line');
  for (const t of [28, 34, 36]) { await k.evaluate((x) => { window.__ytT = x; }, t); await k.keyboard.press('ArrowRight'); }
  assert.deepEqual((await times()).slice(8), ['0:18.00+36 beats', '0:24.00+48 beats', '0:26.00+52 beats']);
  // Check it: the lines light up with the recording.
  await k.click('#oot-lyrtime .lt-check');
  await k.evaluate(() => { window.__ytT = 17; });
  await k.waitForFunction(() => /Under a borrowed paper moon/.test((document.querySelector('#oot-lyrtime .lt-row.lit') || {}).textContent || ''));
  await k.click('#oot-lyrtime .lt-check');
  await k.click('#oot-lyrtime .lt-save');
  await waitForToast(k, (t) => /^Timing saved for Harbor Lights/.test(t.text));
  await k.waitForFunction(() => /Timing set by Kit Lane/.test((document.querySelector('#si-body .sd-lyr-timed') || {}).textContent || ''));
  await k.click('#song-info-modal [aria-label="Close song details"]');

  // ── Salt and Rain: lyrics, no timing (symbols stay plain text) ──
  await openSong(k, 'Salt and Rain');
  await k.click('#si-body .sd-lyr-add');
  await k.fill('#oot-lyred .lyr-text', SALT);
  assert.deepEqual(await labels(), ['Chorus', 'Verse 1', 'Chorus'], 'a block sung twice is the Chorus');
  await k.click('#oot-lyred .lyr-save');
  await waitForToast(k, (t) => t.text === 'Lyrics saved for Salt and Rain');
  await k.click('#song-info-modal [aria-label="Close song details"]');
  for (const [t, w] of [['Lantern Waltz', 'One two three, the lantern sways\nRound the room on a summer\'s day'], ['Tide Jig', 'In comes the tide and out goes the boat\nSing it high and keep afloat']]) {
    await openSong(k, t);
    await k.click('#si-body .sd-lyr-add');
    await k.fill('#oot-lyred .lyr-text', w);
    await k.click('#oot-lyred .lyr-save');
    await waitForToast(k, (x) => x.text === 'Lyrics saved for ' + t);
    await k.click('#song-info-modal [aria-label="Close song details"]');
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

test('LYR2 all keyboard (the pedal): count-in on the click, the line follows the song, guessing, snap back, hold to end, next song only when stopped', async () => {
  assert.ok(rue, 'LYR1 ran');
  const r = rue.page;
  await setlistMenu(r, 'Dockside Set', 'Stage mode');
  await r.waitForSelector(SM + ' .sl');
  assert.equal(await r.innerText(SM + ' .sl-title'), 'Harbor Lights');
  assert.match(await r.innerText(SM + ' .sl-facts'), /Key\s*G\s*BPM\s*120/);
  assert.equal(await r.innerText(SM + ' .sm-next'), 'Next: Northbound Train');
  assert.deepEqual(await r.$$eval(SM + ' .sl-parts button', (b) => b.map((x) => x.textContent)), ['Verse 1', 'Chorus', 'Chorus', 'Guitar solo', 'Last verse']);
  assert.ok(await r.isVisible(SM + ' .sl-start'), 'Ready, with Start');
  assert.equal(await r.locator(SM + ' .sl-pedalhint').count(), 0, 'no pedal hint before a pedal is used');
  assert.equal(await mode(r), 'Timed · the line follows the song');
  assert.equal(await r.locator(SM + ' .sc-box').count(), 2, 'the click\'s two boxes');
  let spot = await reading(r);
  assert.ok(Math.abs(spot.at - 0.34) < 0.03, 'the first line waits at the reading spot: ' + spot.at);
  await shot(r, 'tablet-portrait-1-ready');

  assert.match(await r.innerText(SM + ' .sl-say'), /2 bars? to get ready|1 bar to get ready/);
  assert.match(await r.innerText(SM + ' .sl-say'), /a cue bar \(READY · SET · 3 · 4\), then count the band in \(1 · 2 · 3 · 4\)/);
  await r.clock.install(); await r.clock.pauseAt(Date.now() + 1000);
  // The pedal starts (on release): the click starts, and he gets ready for 1 bar (2 s at 120: the fewest whole bars of
  // at least 2 s). The boxes flash from the start, gold on each bar's beat 1.
  await r.keyboard.press('ArrowRight');
  assert.equal(await countText(r), null, 'getting ready: no words yet');
  assert.equal(await mode(r), 'Get ready…');
  assert.equal(await r.getAttribute(SM + ' .sl-ring', 'data-n'), '1', 'the beat of the bar, on the click');
  assert.equal(await boxes(r), 'G.', 'beat 1: the first box, gold');
  assert.ok(await r.isHidden(SM + ' .sm-nav'), 'from Start on there is no Next song button to hit by accident');
  await r.clock.runFor(250); assert.equal(await boxes(r), '..', 'each box lights for under half a beat');
  await r.clock.runFor(250); assert.equal(await boxes(r), '.B', 'beat 2: the other box, blue'); assert.equal(await r.getAttribute(SM + ' .sl-ring', 'data-n'), '2');
  // A false start: a press while getting ready goes back to Ready.
  await r.clock.runFor(600);
  await r.keyboard.press('ArrowRight');
  assert.ok(await r.isVisible(SM + ' .sl-start'), 'back to Ready');
  assert.equal(await mode(r), 'Stopped · press again to start');
  await r.clock.runFor(400);   // on the click's beat
  await r.keyboard.press('ArrowRight');
  assert.equal(await mode(r), 'Get ready…');
  await shot(r, 'tablet-portrait-2-get-ready', ['dark']);
  await r.clock.runFor(1990); assert.equal(await countText(r), null, '10 ms before the cue bar');
  // The cue bar, one word on each beat, then the count-in he says to the band: 1 2 3 4, then the song.
  const seq = [['READY', 'G.'], ['SET', '.B'], ['3', 'B.'], ['4', '.B'], ['1', 'G.'], ['2', '.B'], ['3', 'B.'], ['4', '.B']];
  for (let i = 0; i < seq.length; i++) {
    await r.clock.runFor(i ? 490 : 10);
    if (i) assert.equal(await countText(r), seq[i - 1][0], '10 ms before beat ' + (i + 1));
    if (i) await r.clock.runFor(10);
    assert.equal(await countText(r), seq[i][0], 'beat ' + (i + 1) + ' of the cue bar and the count-in');
    assert.equal(await boxes(r), seq[i][1], 'the boxes on beat ' + (i + 1));
    if (i === 0) await shot(r, 'tablet-portrait-2-cue-ready', ['dark']);
    if (i === 4) await shot(r, 'tablet-portrait-2-count-1', ['dark']);
  }
  assert.equal(await r.$eval(SM + ' .sl-beats .on', (e) => e.textContent), '4');
  await r.clock.runFor(500);   // the song's beat 1
  assert.equal(await countText(r), 'Play');
  assert.equal(await boxes(r), 'G.', 'the first beat of the song, gold');
  assert.equal(await mode(r), '● Song started · intro');
  await r.clock.runFor(500);
  assert.equal(await countText(r), '4', 'intro: first line in 4 s');
  await r.clock.runFor(3500);
  assert.deepEqual(await cur(r), { i: 0, text: 'The harbor hums a quiet tune', guess: false }, 'the first line on time (beat 8)');
  assert.equal(await mode(r), '● Following');
  spot = await reading(r);
  assert.ok(Math.abs(spot.at - 0.34) < 0.03, 'about a third of the way down: ' + spot.at);
  assert.ok(spot.size >= 50, 'big on a tablet: ' + spot.size);
  assert.equal(spot.color, 'rgb(255, 216, 74)', 'gold'); assert.equal(spot.bar, 'rgb(255, 216, 74)', 'gold bar on its left');
  assert.ok(spot.inView && spot.wide, JSON.stringify(spot));
  await r.clock.runFor(2000);
  assert.equal((await cur(r)).i, 1, 'moves by itself on the click\'s clock');
  await shot(r, 'tablet-portrait-3-following');
  await r.clock.runFor(2000);
  const g = await cur(r);
  assert.deepEqual(g, { i: 2, text: 'Every rope is tied for night', guess: true }, 'three lines with no correction: guessing');
  assert.equal(await mode(r), '◌ Guessing · tap your line');
  assert.equal(await r.$eval(SM + ' .sl-line.cur', (e) => getComputedStyle(e).outlineStyle), 'dashed', 'an outline, not solid gold');
  assert.ok(await r.$eval(SM + ' .sl', (e) => e.classList.contains('guessing')), 'more context while guessing');
  await r.waitForTimeout(300);
  assert.equal(await r.$eval(SM + ' .sl-line[data-d="-2"]', (e) => getComputedStyle(e).opacity), '0.3', 'the line before last shows while guessing');
  assert.ok((await reading(r)).inView, 'the line and the next 2 still on screen');
  await shot(r, 'tablet-portrait-4-guessing');
  await r.keyboard.press('ArrowRight');   // the singer is on the next line: one press puts it right
  assert.deepEqual(await cur(r), { i: 3, text: 'Copper lights on the water', guess: false });
  assert.equal(await mode(r), '● Following');
  await r.keyboard.press('ArrowLeft');
  assert.equal((await cur(r)).i, 2, 'back a line');
  // Sideways on the stand: the same screen, same reading spot.
  await r.setViewportSize({ width: 1180, height: 820 });
  await r.clock.runFor(100);
  spot = await reading(r);
  assert.ok(spot.at > 0.2 && spot.at < 0.38 && spot.inView && spot.wide && spot.size >= 44, 'landscape: ' + JSON.stringify(spot));
  await shot(r, 'tablet-landscape-following');
  await r.setViewportSize({ width: 820, height: 1180 });
  // Holding the pedal ends the song.
  await r.keyboard.down('ArrowRight');
  await r.clock.runFor(700);
  await r.keyboard.down('ArrowRight');   // a held key repeats
  await r.keyboard.up('ArrowRight');
  assert.equal(await mode(r), 'Song done · next song below');
  assert.ok(await r.isVisible(SM + ' .sm-nav'), 'Next song is back');
  assert.match(await r.innerText(SM + ' .sl-start'), /Start again/);
  await r.clock.resume();
  // Stopped, the pedal goes to the next song. Northbound Train has no lyrics and no BPM: Stage mode exactly as before.
  await r.keyboard.press('ArrowRight');
  await r.waitForSelector(SM + ' .sm-title');
  assert.equal(await r.innerText(SM + ' .sm-title'), 'Northbound Train');
  assert.match(await r.innerText(SM + ' .st-notempo'), /No tempo saved: no click for this song\./, 'a quiet line, with Tap tempo for tonight');
  assert.equal(await r.locator(SM + ' .sl, ' + SM + ' .sc-bar').count(), 0, 'no lyrics view, no click without a BPM');
  assert.equal(await r.innerText(SM + ' .sm-fwd'), 'Next ›');
  assert.equal(await r.innerText(SM + ' .sm-back'), '‹ Back');
  await shot(r, 'tablet-portrait-5-song-without-lyrics', ['dark']);
  await r.keyboard.press('ArrowRight');
  assert.equal(await r.innerText(SM + ' .sl-title'), 'Salt and Rain');
  assert.equal(await r.locator(SM + ' .sl-pedalhint').count(), 1, 'a pedal has been used: its hint shows');
  await r.keyboard.press('ArrowLeft');    // stopped: back a song
  assert.equal(await r.innerText(SM + ' .sm-title'), 'Northbound Train');
  await r.keyboard.press('ArrowRight');
  // Salt and Rain, no timing: the pedal steps the lines after the count-in.
  await r.clock.pauseAt((await r.evaluate(() => Date.now())) + 1000);
  await r.keyboard.press('ArrowRight');
  assert.equal(await mode(r), 'Get ready…', '1 bar to get ready (this device\'s automatic setting)');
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
  assert.equal(await r.innerText(SM + ' .sl-title'), 'Salt and Rain', 'the pedal never leaves a running song');
  await r.keyboard.press('ArrowRight');   // past the last line: the song is done
  assert.equal(await mode(r), 'Song done · next song below');
  await r.clock.resume();
  await r.keyboard.press('Escape');
  assert.equal(await r.locator(SM).count(), 0);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

test('LYR3 all touch on a phone: Click, Start, catch up by tapping a line, line buttons, swipes move lines mid-song, hold to end, 56 px targets', async () => {
  assert.ok(jo, 'LYR1 ran');
  const p = jo.page;
  await setlistMenu(p, 'Dockside Set', 'Stage mode');
  await p.waitForSelector(SM + ' .sl');
  assert.equal(await p.locator(SM + ' .sl-pedalhint').count(), 0, 'no pedal: no pedal hints');
  assert.doesNotMatch(await p.innerText(SM), /pedal/i, 'the screen makes sense with no pedal');
  // Every control a hand needs is 56 px or more.
  const small = await p.evaluate(() => Array.from(document.querySelectorAll('#oot-stagemode .sl-start, #oot-stagemode .sl-parts button, #oot-stagemode .sc-go, #oot-stagemode .sc-gear'))
    .map((b) => [b.className, b.getBoundingClientRect().height, b.getBoundingClientRect().width]).filter((x) => x[1] < 56 || x[2] < 56));
  assert.deepEqual(small, [], 'touch targets at least 56 px');
  await shot(p, 'phone-6-stage-ready');

  await p.clock.install(); await p.clock.pauseAt(Date.now() + 1000);
  // The click first (the band locks on), then Start: the count-in waits for the click's next beat.
  await p.click(SM + ' .sc-go');
  assert.equal(await p.getAttribute(SM + ' .sc-go', 'aria-pressed'), 'true');
  assert.equal(await boxes(p), 'G.');
  await p.clock.runFor(250);
  await p.click(SM + ' .sl-start');   // gets ready from the click's next beat, for 1 bar
  assert.equal(await mode(p), 'Get ready…');
  await p.clock.runFor(250);
  const small2 = await p.evaluate(() => Array.from(document.querySelectorAll('#oot-stagemode .sl-skip, #oot-stagemode .sl-cancel'))
    .map((b) => [b.className, b.getBoundingClientRect().height >= 56 && b.getBoundingClientRect().width >= 56]));
  assert.deepEqual(small2, [['sl-skip', true], ['sl-cancel', true]], 'Go now and Cancel, 56 px or more');
  await shot(p, 'phone-7-stage-get-ready', ['dark']);
  await p.click(SM + ' .sl-skip');   // a second Start tap: straight to the cue bar, on the click's beat
  assert.equal(await countText(p), 'READY');
  await shot(p, 'phone-7-stage-cue', ['dark']);
  await p.clock.runFor(2010); assert.equal(await countText(p), '1', 'a bar later: the count-in');
  await p.clock.runFor(2000); assert.equal(await countText(p), 'Play', 'the song starts on the click');
  assert.equal(await mode(p), '● Song started · intro');
  await shot(p, 'phone-7-stage-intro', ['dark']);
  // Catch up: a tap on the first line as it's sung (a bit early).
  await p.clock.runFor(3500);
  await p.locator(SM + ' .sl-line[data-i="0"]').click();
  assert.deepEqual(await cur(p), { i: 0, text: 'The harbor hums a quiet tune', guess: false });
  let spot = await reading(p);
  assert.ok(Math.abs(spot.at - 0.34) < 0.04 && spot.inView && spot.wide && spot.size >= 26, 'phone: ' + JSON.stringify(spot));
  const ctl = await p.evaluate(() => Array.from(document.querySelectorAll('#oot-stagemode .sl-ctl button')).map((b) => [b.textContent, b.getBoundingClientRect().height >= 56 && b.getBoundingClientRect().width >= 56]));
  assert.deepEqual(ctl, [['‹ Line', true], ['Line ›', true], ['Part »', true], ['Hold to end', true]], 'line controls, all 56 px or more');
  await shot(p, 'phone-8-stage-line');
  await p.click(SM + ' .sl-next');
  assert.equal((await cur(p)).i, 1, 'Line ›');
  await swipe(p, 'left');
  assert.equal((await cur(p)).i, 2, 'mid-song a swipe moves a line');
  assert.equal(await p.innerText(SM + ' .sl-title'), 'Harbor Lights', '…never the song');
  await swipe(p, 'right');
  assert.equal((await cur(p)).i, 1);
  await p.click(SM + ' .sl-npart');
  assert.deepEqual(await cur(p), { i: 3, text: 'Copper lights on the water', guess: false }, 'Part »');
  await p.locator(SM + ' .sl-parts button', { hasText: 'Last verse' }).click();
  assert.equal((await cur(p)).i, 8, 'a part label');
  await p.click(SM + ' .sl-prev');
  assert.deepEqual(await cur(p), { i: 7, text: '♪ Guitar solo', guess: false }, '‹ Line');
  // A stray tap on End doesn't end the song; a hold does.
  await p.click(SM + ' .sl-end');
  assert.equal(await mode(p), 'Hold the button to end the song');
  assert.equal((await cur(p)).i, 7);
  const e = await p.locator(SM + ' .sl-end').boundingBox();
  await p.mouse.move(e.x + e.width / 2, e.y + e.height / 2); await p.mouse.down();
  await p.clock.runFor(800);
  await p.mouse.up();
  assert.equal(await mode(p), 'Song done · next song below');
  await p.click(SM + ' .sc-go');   // the click off
  assert.equal(await p.getAttribute(SM + ' .sc-go', 'aria-pressed'), 'false');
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
  assert.equal(await p.innerText(SM + ' .sl-title'), 'Salt and Rain');
  // No time to get ready on this phone (⚙ → None): Start goes straight to the cue bar.
  await p.click(SM + ' .sc-gear');
  await p.click(SM + ' .sc-p-settle-minus');
  assert.equal(await p.innerText(SM + ' .sc-p-settle'), 'None');
  await p.click(SM + ' .sc-gear');
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000);
  await p.click(SM + ' .sl-start');
  assert.equal(await countText(p), 'READY');
  await p.click(SM + ' .sl-cancel');   // a false start
  assert.ok(await p.isVisible(SM + ' .sl-start'), 'back to Ready');
  await p.clock.runFor(500);
  await p.click(SM + ' .sl-start');
  // 4/4 at 120: READY · SET · 3 · 4, then 1 · 2 · 3 · 4, each on its beat; the first line lights at 4.0 s.
  await counted(p, ['READY', 'SET', '3', '4', '1', '2', '3', '4'], 500);
  assert.deepEqual(await cur(p), { i: 0, text: 'Salt on the window, rain on the road', guess: false }, 'the first line at 4.0 s');
  for (let i = 0; i < 5; i++) await p.click(SM + ' .sl-next');
  assert.equal((await cur(p)).i, 5);
  assert.equal(await mode(p), 'Last line · Line › ends the song');
  await p.click(SM + ' .sl-next');
  assert.equal(await mode(p), 'Song done · next song below');
  // 3/4: READY · SET · 3, then 1 · 2 · 3.
  await p.click(SM + ' .sm-fwd');
  await p.waitForFunction(() => (document.querySelector('#oot-stagemode .sl-title') || {}).textContent === 'Lantern Waltz');
  assert.match(await p.innerText(SM + ' .sl-facts'), /Time\s*3\/4/);
  assert.equal(await p.innerText(SM + ' .sc-bpm'), '120 BPM ♩ · 3/4');
  await p.click(SM + ' .sl-start');
  await counted(p, ['READY', 'SET', '3', '1', '2', '3'], 500);
  assert.equal((await cur(p)).i, 0, 'the first line after two bars of 3/4 (3.0 s)');
  await p.click(SM + ' .sl-next'); await p.click(SM + ' .sl-next');
  assert.equal(await mode(p), 'Song done · next song below');
  // 6/8 counted in the big pulse (BPM ♩.): READY · SET, then 1 · 2.
  await p.click(SM + ' .sm-fwd');
  await p.waitForFunction(() => (document.querySelector('#oot-stagemode .sl-title') || {}).textContent === 'Tide Jig');
  assert.equal(await p.innerText(SM + ' .sc-bpm'), '120 BPM ♩. · 6/8');
  await p.click(SM + ' .sl-start');
  await shot(p, 'phone-9-six-eight-cue', ['dark']);
  await counted(p, ['READY', 'SET', '1', '2'], 500);
  assert.equal((await cur(p)).i, 0, 'the first line after two bars of 6/8 (2.0 s)');
  await p.clock.resume();
  await p.click(SM + ' .sm-x');
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');
});
