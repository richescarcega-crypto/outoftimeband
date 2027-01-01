// STAGE-FULL (Dec 30, request 551: "there should be a button I think that allows you to go full screen with the lyrics and
// get all the other [clutter] off the screen except maybe a next button or a back button"): Stage mode with only the words.
//   SF1 (setup, from nothing): on a phone Kit starts a band, adds songs with and without lyrics, tonight's gig and its setlist with a set break;
//       then signs in on a tablet and opens Stage mode.
//   SF2 One tap at Ready clears the screen on a tablet: larger words sideways, no bars; the button says what it does, brings it
//       all back, and tapped twice closes nothing; Back leaves full screen, then Stage mode. The choice is kept for the next song and next time.
//   SF3 While a song plays: one tap, two, three or five only show the buttons or put them away and never move the line or the song;
//       the buttons say Hold, and a quick tap on one does nothing; they go by themselves; a drag then a tap catches up; going in
//       and out keeps the place.
//   SF4 The count-in, Cancel, the end of the song, the next song, a set break and a song without lyrics; the pedal and the pinch.
//   SF5 The browser's own full screen: used on Android and closed again with Stage mode; never asked for on an iPad (a downward
//       drag would end it), whose Stage settings say how to lose the browser's bars; a browser that refuses changes nothing.
//   SF6 Every size, upright and sideways: each button at least 44 px (the app's close is a 40 px circle in a 44 px tap area), on screen,
//       uncovered, and never over the line being sung; the first-time note clear of the words; no words cut in a button. It prints
//       the text size, the whole lines on screen and the title's room at each size (SIZE).
// Shortcuts a musician can't take: emulator accounts; tablets and phones are screen sizes in desktop Chromium, and the iPad is
// that browser saying it is one (user agent and touch points set before the page loads); the pedal is a key press; the song's time
// is Playwright's clock, moved by hand; a pinch is two touch points sent through the browser's DevTools; the place in the song
// and boxes on screen are read from the page (page.evaluate); the Back gesture is page.goBack().
// Pictures: OOT_STAGEFULL_SHOTS=<dir>; OOT_STAGEFULL_TAG=before photographs a build without the button (SF1 and SF0 only).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { realFonts } from './appfonts.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys, songMenu, closeSongPage, PW } from './journeys.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = process.env.OOT_STAGEFULL_SHOTS || '', TAG = process.env.OOT_STAGEFULL_TAG || 'after', BEFORE = TAG === 'before';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let testEnv, server, browser, kit;
const J = journeys(() => server);
const SM = '#oot-stagemode', FS = SM + ' .sm-fs', SET = 'Pier Night Set', BAND = 'Tidewater Static', MAIL = 'kit@tidewater.example.test';
const PAD = { width: 1180, height: 820 }, UP = { width: 820, height: 1180 }, PHONE = { width: 390, height: 844 };
const SCREENS = { 'ipad-sideways': PAD, 'ipad-upright': UP, 'phone-upright': PHONE, 'phone-sideways': { width: 844, height: 390 } };

const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15';   // an iPad calls itself a Mac
const ipadPage = () => { Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 }); window.__asked = 0; Element.prototype.requestFullscreen = function () { window.__asked++; return Promise.resolve(); }; };

const HARBOR = ['[Verse 1]', 'The harbor hums a quiet tune', 'Under a borrowed paper moon', 'Every rope is tied for night', 'Every window keeps a light', '',
  '[Chorus]', 'Copper lights on the water', 'Hold on, hold on', 'Every son and every daughter', 'Hold on till the dawn', '',
  '[Verse 2]', 'The gulls go home before the rain', 'I count the boats and count again', 'One is late and one is gone', 'And one is only holding on', '',
  '[Bridge]', 'Let the tide do what it will', 'I am standing on the hill', '',
  '[Last chorus]', 'Copper lights on the water', 'Hold on till the dawn'].join('\n');
const FERRY = ['The late ferry leaves without a sound', 'And nobody waves from the shore', 'The lamps on the pier are burning down', 'I will not wait here any more'].join('\n');

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin, accountsBuild: true });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

async function addSong(page, title, key, bpm, dur) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title); await page.fill('#si-artist-edit', 'The Fictionals');
  await page.fill('#si-key', key); if (bpm) await page.fill('#si-bpm', String(bpm));
  if (dur) await page.locator('#si-dur').pressSequentially(dur);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function putLyrics(page, title, text) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().click(); await page.waitForSelector('#song-info-modal.on');
  await songMenu(page, '.sd-lyr-add'); await page.waitForSelector('#oot-lyred .lyr-text'); await page.fill('#oot-lyred .lyr-text', text);
  await page.click('#oot-lyred .lyr-save'); await waitForToast(page, (t) => t.text.startsWith('Lyrics saved for ' + title)); await closeSongPage(page);
}
async function openCard(page) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: SET }).first();
  if (!(await card.evaluate((e) => e.classList.contains('expanded-setlist-header')))) await card.click();
}
async function menuItem(page, label) {
  await openCard(page); await page.locator('.setlist-expanded-kebab').first().click(); await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}
async function openStage(page) {
  if (await page.locator(SM).count()) return;
  await openCard(page); await page.locator('.sl-stage-go:visible').first().click(); await page.waitForSelector(SM, { timeout: 20000 });
}
/** The same login on another device, up to Stage mode. */
async function sign(label, opts, init) {
  const s = await J.phone(label, [], init, Object.assign({ hasTouch: true }, opts)), p = s.page; p.setDefaultTimeout(15000);
  await p.goto(J.appUrl()); await J.waitOnb(p, 'welcome'); await p.click('#oot-onboard .onb-go-signin'); await J.waitOnb(p, 'sign-in');
  await p.fill('#oot-onboard .onb-email', MAIL); await p.fill('#oot-onboard .onb-password', PW); await p.click('#oot-onboard .onb-submit'); await J.homeShows(p, BAND); await openStage(p); return s;
}
const st = (p) => p.evaluate(() => { const s = window.OOT_STAGE_MODE._state(); if (!s) return null; const l = s.lyr && s.lyr.state();
  return { i: s.i, full: s.ov.classList.contains('sm-full'), phase: l ? l.phase : '', cur: l ? l.cur : null, looking: l ? l.looking : null, scale: s.scale, songAt: l ? l.songAt : 0 }; });
const box = (p, q) => p.$eval(q, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; });
const freeze = async (p) => { await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 300); };
const settle = (p) => p.evaluate(() => Promise.all(document.querySelector('#oot-stagemode').getAnimations({ subtree: true }).filter((a) => !a.effect.target.closest('.sc-box')).map((a) => a.finished.catch(() => {}))));
/** To card n of the setlist (0 first) at Ready, with the buttons a person has. */
async function toCard(p, n) {
  if ((await st(p)).phase === 'run') await p.keyboard.press('End');
  for (let k = 0; k < 9 && (await st(p)).i !== n; k++) await p.click(SM + ((await st(p)).i < n ? ' .sm-fwd' : ' .sm-back'));
  assert.equal((await st(p)).i, n);
  if ((await st(p)).phase === 'done') { await p.click(SM + ' .sm-fwd'); await p.click(SM + ' .sm-back'); }
}
/** Start tapped; on to `ms` after the song's first beat. */
async function play(p, ms) {
  await freeze(p); await p.click(SM + ' .sl-start');
  await p.clock.runFor((await st(p)).songAt - await p.evaluate(() => Date.now()) + ms);
}
/** STAGE-READY-CLIP: Start whole, clear of the line above it, and not faded at the top. '' when fine. */
const startClear = (p) => p.evaluate(() => { const q = (s) => document.querySelector('#oot-stagemode ' + s), s = q('.sl-start').getBoundingClientRect(), v = q('.sl-view'), b = v.getBoundingClientRect(), n = q('.sl-pre').getBoundingClientRect(), o = q('.sl-over').getBoundingClientRect(), m = getComputedStyle(v).maskImage || getComputedStyle(v).webkitMaskImage;
  const out = []; if (s.top < b.top - 0.5 || s.top < o.top - 0.5 || s.bottom > o.bottom + 0.5) out.push('Start is cut: ' + [s.top, s.bottom, o.top, o.bottom]); if (n.height && s.top - n.bottom < -0.5) out.push('Start under the line above'); if (n.height && s.top - q('.sl-pre').lastElementChild.getBoundingClientRect().bottom < 4) out.push('Start touches the line above'); if (/^linear-gradient\((rgba\(0, 0, 0, 0\)|transparent)/.test(m)) out.push('faded at the top'); return out.join('; '); });
const pic = async (p, n) => { if (OUT) await p.screenshot({ path: path.join(OUT, TAG + '-' + n + '.png'), animations: 'disabled' }); };
async function everyScreen(p, name, list) { if (!OUT) return; for (const [k, v] of Object.entries(SCREENS)) if (!list || list.includes(k)) { await p.setViewportSize(v); await p.waitForTimeout(200); await pic(p, name + '-' + k); } }

test('SF1 from nothing: a band, four songs, lyrics for three, a gig, a setlist with a set break', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('SF-phone', [], null, { viewport: PHONE, hasTouch: true }), k = s.page; k.setDefaultTimeout(15000);
  await J.startBand(s, 'Kit Lane', MAIL, BAND);
  await addSong(k, 'Harbor Lights', 'G', 120, '1:20'); await addSong(k, 'Late Ferry', 'C', 120, '0:40');
  await addSong(k, 'Northbound Train', 'A', 98, '3:10'); await addSong(k, 'Copper Kettle', 'D', 0, '0:40');   // no tempo
 
  await putLyrics(k, 'Harbor Lights', HARBOR); await putLyrics(k, 'Late Ferry', FERRY); await putLyrics(k, 'Copper Kettle', 'Copper kettle on the fire\nSing it low and sing it higher');
  await J.addGig(k, { months: 0, day: new Date().getDate(), name: 'Pier Night', venue: 'The Copper Kettle Room', loadin: '6', settime: '8' });
  await J.openTab(k, 'sets', '#setlists-menu-btn'); await k.click('#setlists-menu-btn');
  await k.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click(); await k.fill('#r636-setlist-name', SET);
  const opt = await k.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Pier Night/.test(x[1]))); await k.selectOption('#r636-setlist-gig', opt[0]);
  await k.click('#r636-create-save'); await k.click('#r639-empty-add-songs'); await k.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['Harbor Lights', 'Late Ferry', 'Northbound Train', 'Copper Kettle']) await k.locator('#picker-list > div', { hasText: t }).first().click();
  await k.click('#song-picker button[onclick="addPickedSongs()"]');
  await k.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 4); await k.click('.setlist-edit-x-r886');
  await menuItem(k, 'Add set break'); await k.locator('#oot-breakpick .bp-song', { hasText: 'After Late Ferry' }).first().click();
  await waitForToast(k, (t) => t.text === 'Set 2 starts after Late Ferry');
  await menuItem(k, 'Publish for the gig'); await k.click('#oot-pub .pub-save'); await k.waitForSelector('#oot-pub', { state: 'detached', timeout: 15000 }); await s.ctx.close();
  kit = await sign('SF-tablet', { viewport: PAD, userAgent: IPAD, appFonts: true }, ipadPage);
  await realFonts(kit.page, 'SF-tablet');   // the app's own letters, as a customer sees them: SF6 counts the rows a line takes, and a plain wider font (DejaVu, on the test machines) takes more
});

if (BEFORE) test('SF0 pictures of the build without the button', { timeout: 300000 }, async () => {
  const p = kit.page; await walk(p);
});
/** The same moments, for pictures: Ready, count-in, playing, song done, set break, a song without lyrics. */
async function walk(p) {
  await openStage(p); await toCard(p, 0); await p.clock.install();
  await everyScreen(p, '1-ready');
  await freeze(p); await p.click(SM + ' .sl-start'); await p.clock.runFor(5200); await everyScreen(p, '2-count-in');
  await p.clock.runFor(8000 - 5200 + 26000); await everyScreen(p, '3-playing');
  await p.keyboard.press('End'); await p.clock.runFor(300); await everyScreen(p, '4-song-done');
  await p.clock.resume(); await p.setViewportSize(PAD);
  await toCard(p, 2); await everyScreen(p, '5-set-break'); await toCard(p, 3); await everyScreen(p, '6-no-lyrics');
  await toCard(p, 0);
}

if (!BEFORE) {
  test('SF2 one tap leaves only the words, larger sideways; the button brings it all back and a double tap closes nothing; Back leaves full screen, then Gig mode; kept for next time', { timeout: 300000 }, async () => {
    const p = kit.page; await openStage(p); await toCard(p, 0);
    const size = () => p.$eval(SM + ' .sl-line.ready', (e) => parseFloat(getComputedStyle(e).fontSize)), was = await size();
    assert.equal(await p.innerText(FS), 'Full screen'); assert.match(await p.$eval(FS, (e) => getComputedStyle(e).fontFamily), /^"?Exo 2/, 'in the app\'s own type');
    await p.tap(FS);
    assert.match(await p.innerText(SM + ' .sm-long'), /^While a song plays, tap the words, then hold Next song\.$/);
    assert.equal(await p.getAttribute(FS, 'aria-label'), 'Exit full screen');
    for (const q of ['.sm-x', '.sm-menu', '.sc-box', '.sm-saved', '.sm-next']) assert.equal(await p.locator(SM + ' ' + q + ':visible').count(), 0, q + ' is gone');
    for (const q of ['.sl-start', '.sm-back', '.sm-fwd', '.sm-where', '.sl-even']) assert.ok(await p.isVisible(SM + ' ' + q), q + ' stays at Ready');
    assert.match(await p.innerText(SM + ' .sl-even'), /^Not set to scroll yet/); assert.match(await p.innerText(SM + ' .sm-fwd'), /^Next song/);
    const now = await size(); assert.ok(now > was * 1.25, 'larger words sideways: ' + was + ' to ' + now);
    await p.tap(FS); assert.ok(await p.isVisible(SM + ' .sm-x')); assert.equal(await size(), was);
    // Close and the dots come back under a finger tapping twice: the second tap does nothing; half a second later they work.
    const x = await box(p, SM + ' .sm-x'), m = await box(p, SM + ' .sm-menu');
    for (const q of [x, m]) { await p.tap(FS); await p.tap(FS); await p.touchscreen.tap(q.cx, q.cy); assert.ok(await p.isVisible(SM), 'a double tap never closes Gig mode'); assert.equal(await p.locator('#oot-stageset').count(), 0, 'nor opens its settings'); }
    await p.waitForTimeout(600); await p.touchscreen.tap(m.cx, m.cy); await p.click('#oot-stageset .ss-done');
    await p.tap(FS);
    // Back: full screen first, then Stage mode, and Setlists underneath.
    await p.goBack(); await p.waitForFunction(() => !document.querySelector('#oot-stagemode').classList.contains('sm-full')); await p.tap(FS);
    await p.keyboard.press('Escape'); assert.equal((await st(p)).full, false); await p.tap(FS);
    await p.goBack(); await p.waitForFunction(() => !document.querySelector('#oot-stagemode').classList.contains('sm-full'));
    await p.goBack(); await p.waitForSelector(SM, { state: 'detached' });
    // Kept: on when closed from full screen the long way (the app closed), and for the next song.
    await openStage(p); assert.equal((await st(p)).full, false, 'left off, stays off'); await p.tap(FS);
    await p.tap(SM + ' .sm-fwd'); assert.deepEqual([(await st(p)).i, (await st(p)).full], [1, true], 'the next song too');
    await p.reload(); await J.homeShows(p, BAND); await openStage(p); assert.deepEqual([(await st(p)).i, (await st(p)).full], [1, true], 'and the next time');
    assert.deepEqual(pageErrors, []);
  });

  test('SF3 while it plays: a tap only shows the buttons; Next song has to be held; they go by themselves; two or three taps never move the line; a drag then a tap catches up; in and out keeps the place', { timeout: 300000 }, async () => {
    const p = kit.page; await toCard(p, 0); await p.clock.install();
    await play(p, 26000); let s = await st(p); assert.equal(s.phase, 'run'); const cur = s.cur; assert.ok(cur >= 2);
    for (const q of ['.sm-nav', '.sm-where', '.sm-x', '.sl-evenrun', '.sl-even', '.sl-hint']) assert.equal(await p.locator(SM + ' ' + q + ':visible').count(), 0, q + ' is away');
    assert.ok(await p.isVisible(FS)); assert.equal(await p.locator(SM + ' .sc-box:visible').count(), 2, 'the click stays');
    const L = await box(p, SM + ' .sm-cue-l .sc-box'), R = await box(p, SM + ' .sm-cue-r .sc-box'); assert.ok(Math.abs(L.x - (PAD.width - R.r)) < 1, 'the two boxes sit the same distance from each side: ' + L.x + ' and ' + (PAD.width - R.r));
    assert.ok((await box(p, SM + ' .sm-prog i')).w > 20, 'how far through');
    // A tap on a line three on: only the buttons, and the way out in words. Any more taps: only the buttons again, never the line.
    const at = (i) => box(p, SM + ' .sl-line[data-i="' + i + '"]'), nav = SM + ' .sm-nav', FWD = SM + ' .sm-fwd';
    assert.equal(await p.locator(FS + ' span:visible').count(), 0, 'the way out is only its icon while you sing');
    const c = await at(cur + 3); await p.touchscreen.tap(c.x + 60, c.cy);
    assert.equal((await st(p)).cur, cur, 'the line stays'); assert.ok(await p.isVisible(nav));
    assert.deepEqual([await p.innerText(FS), await p.$eval(FS, (e) => getComputedStyle(e).opacity)], ['Exit full screen', '1']);
    assert.equal(await p.innerText(FWD), 'Hold for next song\nLate Ferry'); assert.equal(await p.innerText(SM + ' .sm-back'), 'Hold for previous song');
    await p.touchscreen.tap(c.x + 60, c.cy); assert.ok(await p.isHidden(nav), 'a tap puts them away'); assert.equal((await st(p)).cur, cur);
    for (const taps of [2, 3, 5]) { const from = (await st(p)).cur; for (let k = 0; k < 80 && (await st(p)).cur === from; k++) await p.clock.runFor(100);   // a line just begun: it won't move by itself for a while
     for (const d of [3, 1, -1]) {
      const was = (await st(p)).cur, q = await at(was + d), shown = await p.isVisible(nav);
      for (let k = 0; k < taps; k++) { await p.touchscreen.tap(q.x + 60, q.cy); await p.clock.runFor(k < taps - 1 ? 100 : 0); }
      assert.equal((await st(p)).cur, was, taps + ' quick taps on the line ' + d + ' on');
      assert.equal(await p.isVisible(nav), taps % 2 ? !shown : shown);
    } }
    if (await p.isHidden(nav)) await p.touchscreen.tap(c.x + 60, c.cy);
    await p.clock.runFor(5100); assert.ok(await p.isHidden(nav), 'away by themselves after 5 s');
    s = await st(p); const c1 = s.cur, sung = await at(c1 - 1);
    await p.mouse.move(sung.x + 60, sung.cy); await p.mouse.down(); await p.clock.runFor(700); await p.mouse.up();
    assert.ok((await st(p)).cur >= c1, 'a resting hand never goes back a line'); assert.ok(await p.isVisible(nav));
    await p.clock.runFor(5100);
    await p.touchscreen.tap(PAD.width / 2, 24); assert.ok(await p.isVisible(nav), 'the empty top bar too'); assert.ok(await p.isVisible(SM));
    // Quick taps on Next song: nothing. A 0.6 s hold: the next song, once, at Ready.
    const f = await box(p, FWD); for (let k = 0; k < 4; k++) await p.touchscreen.tap(f.cx, f.cy);
    assert.deepEqual([(await st(p)).i, (await st(p)).phase], [0, 'run'], 'quick taps change nothing');
    await p.mouse.move(f.cx, f.cy); await p.mouse.down(); await p.clock.runFor(300); await p.mouse.up(); await p.clock.runFor(500);
    assert.equal((await st(p)).i, 0, 'let go early: nothing');
    // Catching up: drag to find the line, then tap it.
    await p.clock.resume(); await toCard(p, 0); await play(p, 26000); s = await st(p); assert.ok(await p.isHidden(nav));   // the song again, so it can't end meanwhile
    let to = await at(s.cur + 1); await p.mouse.move(to.x + 60, to.cy); await p.mouse.down(); await p.mouse.move(to.x + 60, to.cy - 40, { steps: 4 }); await p.mouse.up();
    assert.deepEqual([(await st(p)).looking, (await st(p)).cur], [true, s.cur]); to = await at(s.cur + 2);
    await p.touchscreen.tap(to.x + 60, to.cy); assert.equal((await st(p)).cur, s.cur + 2, 'found by dragging, then tapped');
    await p.touchscreen.tap(to.x + 60, to.cy); assert.equal((await st(p)).cur, s.cur + 2, 'and a second tap moves nothing'); await p.clock.runFor(5100);
    // Out and in: same line, still playing.
    s = await st(p); await p.tap(FS); assert.deepEqual([(await st(p)).cur, (await st(p)).phase, (await st(p)).full], [s.cur, 'run', false]); assert.ok(await p.isVisible(SM + ' .sm-x'));
    await p.tap(FS); assert.deepEqual([(await st(p)).cur, (await st(p)).phase, (await st(p)).full], [s.cur, 'run', true]);
    await p.keyboard.press('PageDown'); assert.equal((await st(p)).cur, s.cur + 1, 'the pedal still moves a line, not the button just tapped'); await p.keyboard.press('Enter'); assert.deepEqual([(await st(p)).cur, (await st(p)).full], [s.cur + 2, true]);
    await p.touchscreen.tap(PAD.width / 2, 500); const g = await box(p, SM + ' .sm-fwd'); await p.mouse.move(g.cx, g.cy); await p.mouse.down(); await p.clock.runFor(650); await p.mouse.up();
    assert.deepEqual([(await st(p)).i, (await st(p)).phase, (await st(p)).full], [1, 'ready', true], 'held: the next song, one only');
    await p.clock.resume(); assert.deepEqual(pageErrors, []);
  });

  test('SF4 count-in and Cancel, the end of the song and the next, a set break, a song without lyrics, the pedal and the pinch', { timeout: 300000 }, async () => {
    const p = kit.page; await toCard(p, 1);
    await freeze(p); await p.click(SM + ' .sl-start'); await p.clock.runFor(2500);
    assert.ok(await p.isVisible(SM + ' .sl-count')); assert.ok(await p.isVisible(SM + ' .sl-cancel')); await p.touchscreen.tap(PAD.width / 2, 600); assert.ok(await p.isHidden(SM + ' .sm-nav'), 'nothing extra during the count');
    await p.click(SM + ' .sl-cancel'); assert.equal((await st(p)).phase, 'ready'); await p.clock.resume();
    // Two fingers: bigger words, never the buttons.
    await play(p, 3000); const cdp = await kit.ctx.newCDPSession(p), t = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    const before = await st(p);
    await t('touchStart', [[500, 400], [640, 400]]); await t('touchMove', [[470, 400], [670, 400]]); await t('touchMove', [[450, 400], [690, 400]]); await t('touchEnd', []);
    assert.ok((await st(p)).scale > before.scale, 'bigger'); assert.equal((await st(p)).cur, before.cur); assert.ok(await p.isHidden(SM + ' .sm-nav'), 'a pinch is not a tap');
    await t('touchStart', [[450, 400], [690, 400]]); await t('touchMove', [[480, 400], [660, 400]]); await t('touchMove', [[500, 400], [640, 400]]); await t('touchEnd', []);
    assert.ok(Math.abs((await st(p)).scale - before.scale) < 0.03, 'and back: one size for every song from now on');
    // To its end by itself, and on with a tap.
    await p.clock.runFor(60000); assert.equal((await st(p)).phase, 'done'); assert.ok(await p.isVisible(SM + ' .sl-again')); assert.ok(await p.isVisible(SM + ' .sm-fwd')); await p.clock.resume();
    await p.tap(SM + ' .sm-fwd'); assert.equal((await st(p)).i, 2); assert.match(await p.innerText(SM + ' .sm-body'), /SET BREAK/); assert.ok(await p.isVisible(FS)); assert.equal((await st(p)).full, true);
    await p.keyboard.press('PageDown'); assert.match(await p.innerText(SM + ' .sm-title'), /Northbound Train/); await p.tap(SM + ' .sm-fwd'); assert.equal((await st(p)).i, 4, 'one tap between songs');
    // A song with no tempo says so at Ready, in full screen too, and not while it plays.
    const says = SM + ' .st-notempo'; assert.equal((await st(p)).full, true);
    assert.match(await p.innerText(says), /^No tempo saved: no click or count-in; the words move at an even pace/); assert.ok(await p.isVisible(says + ' .st-tap')); assert.equal(await p.locator(SM + ' .sl-even').count(), 0, 'one line, not two');
    for (const [k, v] of Object.entries(SCREENS)) { await p.setViewportSize(v); await p.waitForTimeout(250); assert.equal(await startClear(p), '', k); await pic(p, 'n-no-tempo-' + k); } await p.setViewportSize(PAD);
    await freeze(p); await p.click(SM + ' .sl-start'); await p.clock.runFor(6000); assert.equal((await st(p)).phase, 'run'); assert.ok(await p.isHidden(says), 'gone while it plays');
    await p.keyboard.press('End'); await p.clock.resume();
    await toCard(p, 0); assert.deepEqual(pageErrors, []);
  });

  test('SF5 the browser\'s own full screen: used and closed again on Android; never asked for on an iPad, whose Gig setup say how to lose the browser\'s bars; a refusal changes nothing', { timeout: 300000 }, async () => {
    const real = () => { window.__asked = 0; const E = Element.prototype, was = E.requestFullscreen; E.requestFullscreen = function () { window.__asked++; return was.apply(this, arguments); }; };
    const an = await sign('SF-android', { viewport: { width: 800, height: 1280 }, userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' }, real), a = an.page;
    await a.tap(FS); await a.waitForFunction(() => !!document.fullscreenElement); assert.ok(await a.isVisible(SM + ' .sl-start')); assert.match(await a.innerText(SM + ' .sm-long'), /^While a song plays, tap the words, then hold Next song\.$/);
    await a.tap(FS); await a.waitForFunction(() => !document.fullscreenElement); await a.tap(FS); await a.waitForFunction(() => !!document.fullscreenElement);
    await a.evaluate(() => document.exitFullscreen()); await a.waitForFunction(() => !document.fullscreenElement); assert.equal((await st(a)).full, true, 'the browser ending it (a call, the Back gesture) never changes the words view');
    await a.tap(FS); await a.tap(FS); await a.waitForFunction(() => !!document.fullscreenElement);
    await a.evaluate(() => OOT_STAGE_MODE.close()); await a.waitForFunction(() => !document.fullscreenElement && !document.querySelector('#oot-stagemode'));
    await an.ctx.close();
    const ipad = await sign('SF-ipad', { viewport: UP, userAgent: IPAD },
      ipadPage), i = ipad.page;
    await i.tap(FS); assert.match(await i.innerText(SM + ' .sm-long'), /^While a song plays, tap the words, then hold Next song\.$/, 'the Home Screen is for Gig setup'); await pic(i, 'x-first-time-ipad-upright');
    assert.equal(await i.evaluate(() => window.__asked), 0); await i.waitForSelector(SM + ' .sm-long', { state: 'hidden', timeout: 9000 });
    await i.tap(FS); await i.tap(FS); assert.ok(await i.isHidden(SM + ' .sm-long'), 'once'); await i.tap(FS);
    await i.waitForTimeout(600); await i.tap(SM + ' .sm-menu');   // past the half second that ignores a double tap
    assert.match(await i.innerText('#oot-stageset .ss-bars'), /Add to Home Screen/); await ipad.ctx.close();
    const no = await sign('SF-refuses', { viewport: PHONE }, () => { Element.prototype.requestFullscreen = function () { return Promise.reject(new TypeError('no')); }; }), n = no.page;
    await n.tap(FS); assert.equal((await st(n)).full, true); await n.tap(FS); assert.equal((await st(n)).full, false); await no.ctx.close();
    assert.deepEqual(pageErrors, []);
  });

  test('SF6 every size: each button at least 44 px, on screen and uncovered, never over the line being sung', { timeout: 300000 }, async () => {
    const p = kit.page, bad = [];
    const look = (name, qs) => p.evaluate(([name, qs]) => { const out = [], o = document.querySelector('#oot-stagemode'); for (const q of qs) { const e = o.querySelector(q), r = e && e.getBoundingClientRect();
      if (!r || !r.width) { out.push(name + ' ' + q + ' missing'); continue; } const min = q === '.sm-x' ? 40 : 44; if (r.width < min || r.height < min) out.push(name + ' ' + q + ' small ' + r.width + 'x' + r.height);
      if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(name + ' ' + q + ' off screen'); const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!at || !e.contains(at)) out.push(name + ' ' + q + ' covered'); }
      const pv = o.querySelector('.sm-back'); if (pv.offsetWidth) { const g = document.createRange(); g.selectNodeContents(pv); const t = g.getBoundingClientRect(), r = pv.getBoundingClientRect(); if (t.left - r.left < 9 || r.right - t.right < 9) out.push(name + ' Previous touches its edge ' + Math.round(t.left - r.left)); }
      const c = o.querySelector('.sl-line.cur'), nv = o.querySelector('.sm-nav'), v = o.querySelector('.sl-view'); if (c && v) { const r = c.getBoundingClientRect(), b = v.getBoundingClientRect(); if (r.top < b.top - 1 || r.bottom > b.bottom + 1) out.push(name + ' the line is cut'); if (o.classList.contains('sm-ctls') && r.bottom > nv.getBoundingClientRect().top) out.push(name + ' buttons over the line'); }
      return out; }, [name, qs]);
    const ALL = Object.assign({ 'ipad-13': { width: 1366, height: 1024 }, 'ipad-mini': { width: 744, height: 1133 }, 'small-phone': { width: 360, height: 640 } }, SCREENS), sizes = {};
    const gauge = () => p.evaluate(() => { const o = document.querySelector('#oot-stagemode'), v = o.querySelector('.sl-view').getBoundingClientRect(), L = [...o.querySelectorAll('.sl-line')], w = o.querySelector('.sm-where'), f = o.querySelector('.sm-fs').getBoundingClientRect();
      const c = o.querySelector('.sl-line.cur'), n = L.find((e) => !e.classList.contains('cur') && !e.classList.contains('ready')), whole = L.filter((e) => { const r = e.getBoundingClientRect(); return r.top >= v.top - 1 && r.bottom <= v.bottom + 1; });
      return { text: parseFloat(getComputedStyle(n).fontSize).toFixed(1), gold: c ? parseFloat(getComputedStyle(c).fontSize).toFixed(1) : '', goldRows: c ? Math.round((c.getBoundingClientRect().height) / (parseFloat(getComputedStyle(c).lineHeight))) : '', wholeLines: whole.length, title: Math.round(w.getBoundingClientRect().width), fits: w.scrollWidth <= w.clientWidth + 1, exitGap: Math.round(innerWidth - f.right) }; });
    // The first-time note never lies over the first line (or the line being sung) or the one after it.
    const note = async (name) => { await p.evaluate(() => localStorage.removeItem('oot_stage_full_tip')); await p.tap(FS); await p.tap(FS); await settle(p);
      const hit = await p.evaluate(() => { const o = document.querySelector('#oot-stagemode'), t = o.querySelector('.sm-long'), r = t.getBoundingClientRect(), a = o.querySelector('.sl-line.cur') || o.querySelector('.sl-line.ready'), i = Number(a.dataset.i), out = t.hidden ? ['no note'] : [];
        for (const e of [a, o.querySelector('.sl-line[data-i="' + (i + 1) + '"]'), o.querySelector('.sl-start'), o.querySelector('.sm-fs'), o.querySelector('.sm-fwd')]) { const q = e && e.getBoundingClientRect(); if (q && q.width && q.top < r.bottom && q.bottom > r.top && q.left < r.right && q.right > r.left) out.push('note over ' + e.className); } return out; });
      bad.push(...hit.map((h) => name + ' ' + h)); };
    await toCard(p, 0); assert.equal((await st(p)).full, true);
    for (const on of [false, true]) { if ((await st(p)).full !== on) await p.tap(FS); for (const [k, v] of Object.entries(ALL)) { await p.setViewportSize(v); await p.waitForTimeout(250); bad.push(...await look(k + ' ready ' + on, ['.sm-fs', '.sl-start', '.sm-fwd'].concat(on ? [] : ['.sm-x', '.sm-menu']))); const clip = await startClear(p); if (clip) bad.push(k + ' ' + clip); const phone = v.width <= 600 || v.height <= 500, idle = await p.locator(SM + ' .sc-box:visible').count(); if (idle !== (on || phone ? 0 : 2)) bad.push(k + ' ready ' + on + ' idle boxes: ' + idle);
        const g = await gauge(); sizes[k + (on ? ' full ready' : ' today ready')] = g; if (on && g.exitGap > 21) bad.push(k + ' the way out is ' + g.exitGap + ' px from the edge'); if (on) { await note(k + ' ready'); await pic(p, '9-note-' + k); } } }
    await p.setViewportSize(PAD); await play(p, 27000);
    for (const [k, v] of Object.entries(ALL)) { await p.setViewportSize(v); await p.waitForTimeout(250); await settle(p); bad.push(...await look(k + ' playing', ['.sm-fs'])); sizes[k + ' full playing'] = await gauge(); await p.touchscreen.tap(v.width / 2, v.height * 0.6); bad.push(...await look(k + ' buttons', ['.sm-fs', '.sm-back:not(:disabled), .sm-fwd']));
      bad.push(...(await p.evaluate(() => [...document.querySelectorAll('#oot-stagemode .sm-nav button, #oot-stagemode .sm-fs')].filter((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map((b) => b.className + ' words cut: ' + b.innerText))).map((x) => k + ' ' + x));
      await p.clock.runFor(5100); await note(k + ' playing');}
    // iPad sideways: a long gold line keeps to one row, in the app's own letters.
    await p.setViewportSize(PAD); for (let k = 0; k < 12 && !/^The gulls/.test(await p.$eval(SM + ' .sl-line.cur', (e) => e.textContent)); k++) await p.keyboard.press((await st(p)).cur > 8 ? 'PageUp' : 'PageDown');
    assert.match(await p.$eval(SM + ' .sl-line.cur', (e) => e.textContent), /^The gulls go home before the rain/); await settle(p); sizes['ipad-sideways long gold line'] = await gauge(); assert.equal(sizes['ipad-sideways long gold line'].goldRows, 1);
    for (const [k, v] of Object.entries(sizes)) console.log('SIZE ' + k + ' ' + JSON.stringify(v));
    await p.keyboard.press('End'); await p.clock.resume(); await p.setViewportSize(PAD); assert.deepEqual(bad, []);
    assert.deepEqual(pageErrors, []);
  });

  if (OUT) test('SF7 the pictures', { timeout: 300000 }, async () => {
    const p = kit.page;
    console.log('BUTTON FONTS ' + JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('#oot-stagemode button')].map((b) => [b.className, getComputedStyle(b).fontFamily]))));
    { await p.evaluate(() => localStorage.removeItem('oot_stage_full_tip')); await walk(p);
      await toCard(p, 1); await p.tap(SM + ' .sm-back'); await freeze(p); await p.click(SM + ' .sl-start'); await p.clock.runFor(8000 + 26000);
      for (const [k, v] of Object.entries(SCREENS)) { await p.setViewportSize(v); await p.waitForTimeout(250); await p.touchscreen.tap(v.width / 2, v.height * 0.6); await pic(p, '7-tapped-' + k); await p.clock.runFor(5100); }
      await p.tap(FS); for (const [k, v] of Object.entries(SCREENS)) { await p.setViewportSize(v); await p.waitForTimeout(250); await pic(p, '8-button-while-playing-' + k); }
      await p.clock.resume(); await p.keyboard.press('End'); await p.setViewportSize(PAD); await toCard(p, 1); await toCard(p, 0); await everyScreen(p, '0-button-at-ready'); }
    assert.deepEqual(pageErrors, []);
  });
}
