// STAGE-GIG-FIXES (Rich, Dec 25, after a song from Dropbox on his phone in Stage mode: "there's no way to close out of
// the stage mode... there's a back button and the long tap x, but it's choppy and feels unstable. the X is not the same X
// we use throughout the app to close a page... plus, it should go on the right hand side. the two flashing boxes need to
// be separated... Does the tap line box stay around the lyrics for the whole song?... there will hardly ever be a time
// during a live gig when i'll be able to reach for the screen to tap it. The Count in is too short... i need two more
// bars of count in.").
// Kit leads Lantern Street; Jo sings from his phone on a mic stand (412 x 915, dark).
//   GIG1 (setup, from nothing): Kit makes the band, two songs at 120 BPM, pastes Harbor Lights (with a guitar solo) and
//        taps its timing to the recording; pastes Salt and Rain with no timing (length 1:00); sends a setlist.
//   GIG2 (closing and the click's boxes): the close is the app's one close button, top right; the boxes sit one in each
//        top corner; one tap on the close mid-song closes Stage mode at once and stops the song and the click; reopening
//        comes back to that song at Ready; the phone's Back closes Stage settings, then Stage mode, and changes nothing
//        underneath.
//   GIG3 (the count-in and a timed song, hands-free): 1 bar to get ready, READY SET 3 4, then 3 bars of 1 2 3 4 (the
//        boxes gold on each bar's beat 1), Play; every line, the solo included, lights by itself exactly at its time
//        after the longer count-in, never a "Tap your line" box, and the song ends by itself. Stage settings → Count-in
//        2 bars moves the words with it.
//   GIG4 (a song with no timing): "Not set to scroll yet", then an even pace from its length (10 s a line) to the end with no
//        input; a tap is only a correction.
// Shortcuts a musician can't take: emulator accounts; the song's YouTube player is a stand-in whose playback time the
// test sets (page.evaluate on window.__ytT), because the test machine can't reach YouTube; Stage mode's clock is
// Playwright's fake clock (page.clock), moved on by hand instead of waiting real seconds; the line, the song's phase
// and the start of the song are read from Stage mode's state (page.evaluate on OOT_STAGE_MODE._state()) to time each
// line to the millisecond; the phone's Back is page.goBack() (the history step Android's Back takes); a phone size is a
// viewport size. The band, people and lyrics are invented.
// OOT_STAGEFIX_SHOTS=<dir> saves phone screenshots (dark); OOT_STAGEFIX_TAG=before runs only the screenshot walk, so the
// same steps can be photographed on the build before these fixes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { songMenu, closeSongPage } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.OOT_STAGEFIX_SHOTS || '';
const TAG = process.env.OOT_STAGEFIX_TAG || 'after';
const BEFORE = TAG === 'before';
let kit, jo;

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  for (const s of [kit, jo]) if (s) await s.ctx.close().catch(() => {});
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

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
  '[Chorus]', 'Copper lights on the water', 'Hold on, hold on', '',
  '[Guitar solo]', '',
  '[Verse 2]', 'The gulls go home before the rain', 'I count the boats and count again'
].join('\n');
// The recording's time at beat 1, then each of the 8 lines (the solo is the 6th line, 8 s long).
const TAPS = [10, 14, 16, 18, 20, 22, 24, 32, 34];
const LINE_AT = TAPS.slice(1).map((t) => (t - TAPS[0]) * 1000);   // ms from the song's beat 1
const SALT = [
  'Salt on the window, rain on the road', 'Carry me home with a lighter load', '',
  'Oh the river runs slow and steady', 'Oh the river knows', '',
  'Salt on the window, rain on the road', 'Carry me home with a lighter load'
].join('\n');

function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  return { months: 1, day: d.getDate() + 7 };
}
async function addSong(page, title, artist, bpm, yt, dur) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  await page.fill('#si-bpm', String(bpm));
  if (yt) await page.fill('#si-yt', yt);
  if (dur) { await page.locator('#si-dur').pressSequentially(dur); }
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
  if (label === 'Gig mode') return page.locator('#sll .sl-stage-go').first().click();   // its own button, under the setlist's title
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
  await page.screenshot({ path: path.join(SHOTS, TAG + '-' + name + '-dark.png') });
}
const SM = '#oot-stagemode';
const where = (p) => p.innerText(SM + ' .sm-where');
const cur = (p) => p.evaluate(() => { const c = document.querySelector('#oot-stagemode .sl-line.cur'); return c ? Number(c.dataset.i) : null; });
const lyr = (p) => p.evaluate(() => { const s = window.OOT_STAGE_MODE._state(); return s && s.lyr ? s.lyr.state() : null; });
const countText = (p) => p.evaluate(() => { const c = document.querySelector('#oot-stagemode .sl-count, #oot-stagemode .sl-slim'); return c ? c.getAttribute('data-n') : null; });
const boxes = (p) => p.evaluate(() => window.OOT_STAGE_CLICK.showing());   // what the flashes are set to show at this moment; the screen itself: stageflash.browser.test.mjs
const box = (p, q) => p.$eval(q, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; });
/** Back to Ready on this song, as a person would: stop it (End), then over to the next song and back. */
async function fresh(p) {
  if (await p.evaluate(() => window.OOT_STAGE_MODE._state().lyr.running())) await p.keyboard.press('End');
  if ((await lyr(p)).phase !== 'ready') { await p.click(SM + ' .sm-fwd'); await p.click(SM + ' .sm-back'); }
  await p.waitForSelector(SM + ' .sl-start');
}
async function stageAt(p, title) {
  if (!(await p.locator(SM).count())) { await setlistMenu(p, 'Harbor Set', 'Gig mode'); await p.waitForSelector(SM + ' .sm-body'); }
  for (let i = 0; i < 4 && (await where(p)).split('\n')[0] !== title; i++) await p.click(SM + ' .sm-fwd');
  assert.equal((await where(p)).split('\n')[0], title);
}

test('GIG1 setup from nothing: two songs at 120 BPM, Harbor Lights timed to its recording, Salt and Rain with no timing, a sent setlist', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  kit = await J.phone('GIG-kit', [], YT_STUB, { viewport: { width: 412, height: 915 } });
  await J.startBand(kit, 'Kit Vale', 'kit@lanternstreet.example.test', 'Lantern Street');
  jo = await J.phone('GIG-jo', [], null, { viewport: { width: 412, height: 915 } });
  await J.join(jo, await J.inviteLink(kit.page), 'Jo Reyes', 'jo@lanternstreet.example.test', 'Lantern Street');
  const k = kit.page;
  await J.openTab(k, 'songs', '#library-list');
  await addSong(k, 'Harbor Lights', 'Mira Holt', 120, 'https://www.youtube.com/watch?v=hrbrLights1');
  await addSong(k, 'Salt and Rain', 'The Fictionals', 120, '', '100');
  await openSong(k, 'Salt and Rain');
  assert.equal(await k.inputValue('#si-dur'), '1:00', 'Salt and Rain is a minute long');
  await closeSongPage(k);

  for (const [t, words] of [['Harbor Lights', HARBOR], ['Salt and Rain', SALT]]) {
    await openSong(k, t);
    await songMenu(k, '.sd-lyr-add');
    await k.fill('#oot-lyred .lyr-text', words);
    await k.click('#oot-lyred .lyr-save');
    await waitForToast(k, (x) => x.text === 'Lyrics saved for ' + t);
    if (t === 'Harbor Lights') {
      await songMenu(k, '.sd-lyr-time');
      await k.waitForSelector('#oot-lyrtime .yt-stub');
      if (!BEFORE) assert.equal(await k.innerText('#oot-lyrtime .lt-cin'), 'Device', 'the count-in is each player\'s Stage setting');
      if (!BEFORE) await k.click('#oot-lyrtime .lt-next');   // ▶ Play the song
      for (const at of TAPS) { await k.waitForTimeout(180); await k.evaluate((x) => { window.__ytT = x; }, at); await k.click('#oot-lyrtime .lt-next'); }
      await k.click('#oot-lyrtime .lt-save');
      await waitForToast(k, (x) => /^Lyrics set to scroll for Harbor Lights/.test(x.text));
    }
    await closeSongPage(k);
  }

  await J.addGig(k, { months: F.months, day: F.day, name: 'Harbor Night', venue: 'The Lamplighter', loadin: '6', settime: '8' });
  await J.openTab(k, 'sets', '#setlists-menu-btn');
  await k.click('#setlists-menu-btn');
  await k.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await k.fill('#r636-setlist-name', 'Harbor Set');
  const opt = await k.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Harbor Night/.test(x[1])));
  await k.selectOption('#r636-setlist-gig', opt[0]);
  await k.click('#r636-create-save');
  await waitForToast(k, (x) => x.text === 'Linked setlist created');
  await k.click('#r639-empty-add-songs');
  await k.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['Harbor Lights', 'Salt and Rain']) await k.locator('#picker-list > div', { hasText: t }).first().click();
  await k.click('#song-picker button[onclick="addPickedSongs()"]');
  await k.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 2, null, { timeout: 15000 });
  await k.click('.setlist-edit-x-r886');
  await setlistMenu(k, 'Harbor Set', 'Publish for the gig');
  await k.click('#oot-pub .pub-save');
  await waitForToast(k, (x) => /^Published revision 1/.test(x.text));
});

if (BEFORE) {
  // The same moments on the build before the fixes, for the side-by-side pictures (no assertions).
  test('GIG0 screenshots of the build before the fixes', async () => {
    const p = jo.page;
    await stageAt(p, 'Harbor Lights');
    await shot(p, '1-ready');
    await p.clock.install(); await p.clock.pauseAt(Date.now() + 1000);
    await p.click(SM + ' .sl-start');
    await p.clock.runFor(4250); await shot(p, '2-count-in');
    await p.clock.runFor(6000 - 4250 + LINE_AT[2] + 4500); await shot(p, '3-timed-song-no-taps');
    await p.keyboard.press('End');
    await p.clock.resume();
    await p.click(SM + ' .sm-fwd');
    await p.waitForSelector(SM + ' .sl-start');
    await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000);
    await p.click(SM + ' .sl-start');
    await p.clock.runFor(6000 + 25000); await shot(p, '4-untimed-song-no-taps');
    await p.clock.resume();
  });
} else {
  test('GIG2 closing: the app\'s close button top right, one tap closes mid-song and stops the song; the click\'s boxes one in each top corner; the phone\'s Back closes it cleanly', async () => {
    assert.ok(jo, 'GIG1 ran');
    const p = jo.page;
    await stageAt(p, 'Harbor Lights');
    await shot(p, '1-ready');
    // The close: the app's one close button (js/oot-close.js), the same X as every page's, last on the top bar.
    const x = await p.$eval(SM + ' .sm-x', (b) => ({ cls: b.className, svg: (() => { const t = document.createElement('div'); t.innerHTML = window._ootCloseSvg; return b.innerHTML === t.innerHTML; })(), label: b.getAttribute('aria-label'), w: b.getBoundingClientRect().width, radius: getComputedStyle(b).borderRadius, last: b === b.parentElement.lastElementChild }));
    assert.ok(/\boot-close\b/.test(x.cls) && x.svg, 'the shared close component and its X: ' + JSON.stringify(x));
    assert.equal(x.label, 'Close Gig mode');
    assert.ok(x.last && x.w === 40 && x.radius === '50%', 'top right, the standard 40 px circle: ' + JSON.stringify(x));
    // …the same size and shape as the close on Song details, and on the right edge of the phone.
    const xb = await box(p, SM + ' .sm-x');
    assert.ok(412 - xb.right <= 16, 'at the right edge: ' + JSON.stringify(xb));
    // At Ready on a phone the title has the boxes' room; they come on at Start.
    assert.equal(await p.locator(SM + ' .sc-box:visible').count(), 0, 'no idle boxes');
    // A song card with no lyrics has no boxes; the close is in the same place.
    await p.click(SM + ' .sm-fwd');
    assert.equal(await p.innerText(SM + ' .sm-back'), '‹ Previous', 'the song before: ‹ Previous (‹ Back read as a way out)');
    await p.click(SM + ' .sm-back');

    // Mid-song: the click flashes left, then right; one tap on the close closes Stage mode at once.
    await p.clock.install(); await p.clock.pauseAt(Date.now() + 1000);
    await p.click(SM + ' .sl-start');
    assert.equal(await boxes(p), 'G.', 'beat 1: the left box, gold');
    // The click's two boxes apart: the first in the top-left corner, the second just inside the close button.
    const xr = await box(p, SM + ' .sm-x'), l = await box(p, SM + ' .sm-cue-l .sc-box'), r = await box(p, SM + ' .sm-cue-r .sc-box');
    assert.ok(l.x <= 16, 'a box in the top-left corner: ' + JSON.stringify(l));
    assert.ok(r.right <= xr.x && xr.x - r.right <= 12, 'a box beside the close, top right: ' + JSON.stringify(r));
    assert.ok(r.x - l.right > 250, 'far apart, the width of the phone between them');
    assert.ok(l.w >= 40 && l.w === r.w && l.h === r.h && Math.abs(l.cy - r.cy) < 1 && Math.abs(xr.cy - r.cy) < 1, 'the same size, on one line with the close');
    await p.clock.runFor(500);
    assert.equal(await boxes(p), '.B', 'beat 2: the right box');
    await p.clock.runFor(10000 + LINE_AT[1] + 100 - 500);
    assert.equal(await cur(p), 1);
    await shot(p, '5-top-bar-mid-song');
    await p.clock.resume();
    assert.deepEqual(await p.evaluate(() => Array.from(document.querySelectorAll('#oot-stagemode button')).filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.className.split(' ')[0])), ['sm-fs', 'sm-x'], 'mid-song only Full screen (request 551) and the close');
    await p.click(SM + ' .sm-x');
    assert.equal(await p.locator(SM).count(), 0, 'one tap closed it, mid-song, with no hold');
    assert.ok(await p.isVisible('#sc-sets'), 'back on the setlist it came from');
    // Reopen: the same song, at Ready (closing stopped the song and its click).
    await setlistMenu(p, 'Harbor Set', 'Gig mode');
    await p.waitForSelector(SM + ' .sl-start');
    assert.equal((await where(p)).split('\n')[0], 'Harbor Lights');
    assert.equal((await lyr(p)).phase, 'ready');
    assert.equal(await boxes(p), '..', 'the click stopped');

    // The phone's Back: Stage settings first, then Stage mode; nothing underneath changes.
    await p.click(SM + ' .sm-menu');
    await p.waitForSelector('#oot-stageset');
    await p.goBack({ waitUntil: 'commit' }).catch(() => {}); await p.waitForTimeout(500);
    assert.equal(await p.locator('#oot-stageset').count(), 0, 'Back closed Gig setup');
    assert.equal(await p.locator(SM).count(), 1, '…and only that');
    await p.goBack({ waitUntil: 'commit' }).catch(() => {}); await p.waitForTimeout(500);
    assert.equal(await p.locator(SM).count(), 0, 'Back closed Gig mode');
    assert.equal(await p.evaluate(() => window.__ootLastBack), 'stage-mode');
    assert.ok(await p.isVisible('#sc-sets'), 'the setlist is still there: one Back, one step');
    // Mid-song too.
    await setlistMenu(p, 'Harbor Set', 'Gig mode');
    await p.waitForSelector(SM + ' .sl-start, ' + SM + ' .sl-again');
    await p.click(SM + ' .sl-start, ' + SM + ' .sl-again');
    await p.goBack({ waitUntil: 'commit' }).catch(() => {}); await p.waitForTimeout(500);
    assert.equal(await p.locator(SM).count(), 0, 'Back closes it mid-song');
    assert.ok(await p.isVisible('#sc-sets'));
    // Escape (a keyboard's Back) closes it the same way.
    await setlistMenu(p, 'Harbor Set', 'Gig mode');
    await p.waitForSelector(SM);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator(SM).count(), 0);
    assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  });

  test('GIG3 the count-in is 3 bars of 1 2 3 4 by default, and a timed song plays to its end with no taps, each line exactly on time after the longer count-in', async () => {
    const p = jo.page;
    await stageAt(p, 'Harbor Lights');
    await fresh(p);
    assert.equal(await p.innerText(SM + ' .sl-plan'), 'or stomp · click 1 bar · READY SET 3 4 · count 3 bars', 'two more bars of count-in than before');
    await p.clock.install(); await p.clock.pauseAt(Date.now() + 1000);
    const t0 = await p.evaluate(() => Date.now());
    await p.click(SM + ' .sl-start');
    const st = await lyr(p);
    assert.deepEqual(st.count, { bars: 3, clicks: 4, beatMs: 500 });
    assert.equal(st.songAt - t0, 2000 + 2000 + 6000, 'get ready 1 bar, READY SET 3 4, then 3 bars: beat 1 at 10 s');
    // Get ready, the cue bar, then each bar of the count-in: 1 2 3 4, with the left box gold on each bar's first beat.
    await p.clock.runFor(2000); assert.equal(await countText(p), 'READY');
    for (let bar = 1; bar <= 3; bar++) {
      await p.clock.runFor(bar === 1 ? 2000 : 1500);
      assert.equal(await countText(p), String(bar), 'bar ' + bar + ' starts with its number');
      assert.equal(await boxes(p), bar === 3 ? 'g.' : 'G.', 'bar ' + bar + ': the accent kept, green in the last bar');
      assert.equal(await p.innerText(SM + ' .sl-bars'), bar === 3 ? 'Last bar' : 'bar ' + bar + ' of 3');
      assert.equal((await p.innerText(SM + ' .sl-beats')).replace(/\s+/g, ' ').trim().startsWith('READY SET 3 4 ' + bar + ' 2 3 4'), true, 'the row under it: this bar\'s words');
      if (bar === 2) await shot(p, '2-count-in');
      await p.clock.runFor(500); assert.equal(await countText(p), '2');
    }
    await p.clock.runFor(1500);
    assert.equal(await countText(p), 'Play', 'the song\'s beat 1 after the third bar');
    // Hands-free: every line by itself, at its time from beat 1 (the solo too); never a "Tap your line" box.
    let at = 10000;
    for (let i = 0; i < LINE_AT.length; i++) {
      const due = 10000 + LINE_AT[i];
      await p.clock.runFor(due - 30 - at); at = due - 30;
      assert.equal(await cur(p), i === 0 ? null : i - 1, 'line ' + (i + 1) + ': not yet, 30 ms before its time');
      await p.clock.runFor(60); at = due + 30;
      assert.equal(await cur(p), i, 'line ' + (i + 1) + ' lights on time with no tap');
      const look = await p.$eval(SM + ' .sl-line.cur', (e) => ({ guess: e.classList.contains('guess'), outline: getComputedStyle(e).outlineStyle, after: getComputedStyle(e, '::after').content, color: getComputedStyle(e).color }));
      assert.deepEqual(look, { guess: false, outline: 'none', after: 'none', color: 'rgb(255, 216, 74)' }, 'solid gold, nothing asking for a tap');
      if (i === 3) await shot(p, '3-timed-song-no-taps');
    }
    assert.match(await p.innerText(SM + ' .sl-line.cur'), /count the boats/, 'the last line');
    await p.clock.runFor(2500);
    assert.equal(await p.innerText(SM + ' .sl-done'), 'Song done', 'the song ended by itself');
    await p.clock.resume();

    // Stage settings → Count-in: 1 to 4 bars; 2 bars moves the start and the words with it.
    await fresh(p);
    await p.click(SM + ' .sm-menu');
    assert.equal(await p.innerText('#oot-stageset .ss-count'), '3 bars');
    await p.click('#oot-stageset .ss-count-minus');
    assert.equal(await p.innerText('#oot-stageset .ss-count'), '2 bars');
    await p.click('#oot-stageset .ss-done');
    assert.equal(await p.innerText(SM + ' .sl-plan'), 'or stomp · click 1 bar · READY SET 3 4 · count 2 bars');
    await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000);
    const t1 = await p.evaluate(() => Date.now());
    await p.click(SM + ' .sl-start');
    assert.equal((await lyr(p)).songAt - t1, 8000, 'beat 1 at 8 s');
    await p.clock.runFor(8000 + LINE_AT[0] - 30); assert.equal(await cur(p), null);
    await p.clock.runFor(60); assert.equal(await cur(p), 0, 'the first line still lands on its beat');
    await p.keyboard.press('End');
    await p.clock.resume();
    await p.click(SM + ' .sm-menu');
    await p.click('#oot-stageset .ss-count-plus');
    await p.click('#oot-stageset .ss-done');
    assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  });

  test('GIG4 a song with no timing scrolls by itself at an even pace from its length, says so, and ends by itself; a tap only corrects it', async () => {
    const p = jo.page;
    await stageAt(p, 'Salt and Rain');
    assert.equal(await p.innerText(SM + ' .sl-even'), 'Not set to scroll yet · the words will move at an even pace.');
    await p.clock.install(); await p.clock.pauseAt(Date.now() + 1000);
    await p.click(SM + ' .sl-start');
    const st = await lyr(p);
    assert.deepEqual(st.even, { from: 'length', unit: 10 }, 'a 1:00 song with 6 lines: 10 s a line');
    await p.clock.runFor(10000 + 30);
    assert.equal(await cur(p), 0, 'the first line on beat 1');
    assert.equal(await p.innerText(SM + ' .sl-evenrun'), 'Not set to scroll yet · moving at an even pace');
    for (let i = 1; i < 6; i++) {
      await p.clock.runFor(10000);
      assert.equal(await cur(p), i, 'line ' + (i + 1) + ' by itself');
      if (i === 2) await shot(p, '4-untimed-song-no-taps');
    }
    await p.clock.runFor(10500);
    assert.equal(await p.innerText(SM + ' .sl-done'), 'Song done', 'ended by itself after the last line');
    // A correction: the band is ahead; a tap on the line puts it right and the pace carries on from there.
    await p.click(SM + ' .sl-again');
    await p.clock.runFor(10000 + 5000);
    await p.locator(SM + ' .sl-line[data-i="2"]').click();
    assert.equal(await cur(p), 2, 'a tap puts it on the band\'s line');
    await p.clock.runFor(10500);
    assert.equal(await cur(p), 3, '…and it moves on by itself');
    await p.keyboard.press('End');
    await p.clock.resume();
    await p.click(SM + ' .sm-x');
    assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  });
}
