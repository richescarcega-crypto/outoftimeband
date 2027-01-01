// STAGE-TABLET (Dec 29, requests 534 and 538): Stage mode as a lyrics screen on a tablet, worked from a phone with the same login.
//   TS1 (setup, from nothing): Kit starts a band on a phone, adds five songs with their lyrics (one with long lines), sets
//       one to scroll and sends a setlist for tonight's gig.
//   TS2 (STAGE-TABLET-1): at every text size from 100% to 200%, on a phone and four tablet screens upright and sideways,
//       with short and long lines: Start is whole and takes the tap, and so do getting ready, READY SET 3 4, 1 2 3 4 and Play.
//   TS3 (STAGE-TABLET-2): words corrected on the phone reach the tablet: at Ready they swap in by themselves; a song that is
//       playing never changes until it is over; closed and opened again they're there; the device's words show at once
//       with a slow server; reads are counted, 40 songs included.
//   TS4 (STAGE-TABLET-3): "Saved for tonight" goes while a song or its words are still on the way and comes back when they
//       are here; then with no signal and the app opened again, the tablet has the new words and the new song's.
//   TS6 (STAGE-BEHIND): changes arriving mid-song don't draw the app behind; on close it is where it was, with the changes.
// Shortcuts a musician can't take: emulator accounts and the test build; tablets are screen sizes in desktop Chromium; the
// pedal is a key press; "no signal" is the browser's switch, a slow or silent server is a held promise (page.evaluate);
// reads are counted by wrapping Firestore's calls (page.evaluate); the 40-song setlist is written straight to the
// database; the gig is on the machine's own date; positions are read from the page.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors, dragSong } from './app-page.mjs';
import { journeys, songMenu, closeSongPage, PW } from './journeys.mjs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const OUT = process.env.OOT_TABLET_SHOTS || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let testEnv, server, browser, ph, tb, link;
const J = journeys(() => server);
const SM = '#oot-stagemode', SET = 'Pier Night Set', BAND = 'Tidewater Static', MAIL = 'kit@tidewater.example.test';
const pic = async (p, n) => { if (OUT) await p.screenshot({ path: path.join(OUT, n + '.png') }); };
const dev = (n) => { const d = Object.assign({}, devices[n]); delete d.defaultBrowserType; return d; };
const SIZES = { 'ipad11-up': [834, 1194], 'ipad11-side': [1194, 834], 'android-up': [800, 1280], 'android-side': [1280, 800], phone: [390, 844] };

const HARBOR = ['[Verse 1]', 'The harbor hums a quiet tune', 'Under a borrowed paper moon', 'Every rope is tied for night', 'Every window keeps a light', '',
  '[Chorus]', 'Copper lights on the water', 'Hold on, hold on', 'Every son and every daughter', 'Hold on till the dawn', '',
  '[Verse 2]', 'The gulls go home before the rain', 'I count the boats and count again', 'One is late and one is gone', 'And one is only holding on', '',
  '[Chorus]', 'Copper lights on the water', 'Hold on, hold on', 'Every son and every daughter', 'Hold on till the dawn', '',
  '[Bridge]', 'Let the tide do what it will', 'I am standing on the hill', '',
  '[Last chorus]', 'Copper lights on the water', 'Hold on till the dawn'].join('\n');
const LONG = ['[Verse 1]', 'I have been walking down the boardwalk since the lanterns lost their color in the rain', 'And every painted horse upon the carousel is asking me to say your name again',
  'You left a letter in the pocket of the coat I gave to someone at the station', 'And now I read it back from memory to strangers in the middle of a conversation', '',
  '[Chorus]', 'So tell me how the summer ended when we never even saw the summer start', 'Tell me how the ocean fits inside the smallest corner of a heart', '',
  '[Verse 2]', 'The ferry captain knows the story and he never charges me to cross the bay', 'He says that everyone who waits for someone always finds another thing to say',
  'I keep a ticket for the evening show although I know the theater is closing', 'And all the actors in the alley have forgotten what it was they were supposing', '',
  '[Chorus]', 'So tell me how the summer ended when we never even saw the summer start', 'Tell me how the ocean fits inside the smallest corner of a heart'].join('\n');
const NOTE = 'Kit starts alone, band in on line 3. Capo 2. Watch Dot for the ending, the last chorus slows down a lot.';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin, accountsBuild: true });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

async function addSong(page, title, key, bpm, note, cue) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title); await page.fill('#si-artist-edit', 'The Fictionals');
  await page.fill('#si-key', key); if (bpm) await page.fill('#si-bpm', String(bpm));
  if (note) await page.fill('#si-notes', note);
  if (cue) { await page.click('#si-notes-tab-mine'); await page.fill('#si-notes', cue); }
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().click();
  await page.waitForSelector('#song-info-modal.on');
}
async function putLyrics(page, title, text, edit) {
  await openSong(page, title); await songMenu(page, edit ? '.sd-lyr-edit' : '.sd-lyr-add');
  await page.waitForSelector('#oot-lyred .lyr-text'); await page.fill('#oot-lyred .lyr-text', text);
  await page.click('#oot-lyred .lyr-save');
  await waitForToast(page, (t) => t.text.startsWith('Lyrics saved for ' + title)); await closeSongPage(page);
}
async function openCard(page, label) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: SET }).first();
  if (!(await card.evaluate((e) => e.classList.contains('expanded-setlist-header')))) await card.click();
  if (label) { await page.locator('.setlist-expanded-kebab').first().click(); await page.locator('button.songs-sheet-btn', { hasText: label }).first().click(); }
}
async function publish(page) {
  await openCard(page, 'Publish for the gig'); await page.click('#oot-pub .pub-save');
  await page.waitForSelector('#oot-pub', { state: 'detached', timeout: 15000 });
}
async function openStage(page) { await openCard(page); await page.locator('#sll .sl-stage-go').first().click(); await page.waitForSelector(SM + ', #app-confirm.on', { timeout: 20000 }); }
const state = (p) => p.evaluate(() => { const o = document.querySelector('#oot-stagemode'); if (!o) return null; const c = o.querySelector('.sl-line.cur');
  return { where: o.querySelector('.sm-where').innerText.replace(/\n/g, ' | '), running: o.classList.contains('sm-running'), cur: c ? Number(c.dataset.i) : null, line: c ? c.textContent.slice(0, 50) : null, next: (o.querySelector('.sm-fwd') || {}).innerText, saved: (o.querySelector('.sm-saved') || {}).innerText, start: !!o.querySelector('.sl-start'), title: (o.querySelector('.sm-title') || {}).innerText || null, first: (o.querySelector('.sl-line') || {}).textContent || null }; });
const lines = (p) => p.$$eval(SM + ' .sl-line', (e) => e.map((x) => x.textContent));

async function setSize(page, pct) {   // Stage settings, tapped
  await page.click(SM + ' .sm-menu'); await page.waitForSelector('#oot-stageset');
  for (let i = 0; i < 25; i++) { const t = parseInt(await page.innerText('#oot-stageset .ss-size'), 10); if (t === pct) break; const b = t < pct ? '.ss-size-plus' : '.ss-size-minus'; if (await page.isDisabled('#oot-stageset ' + b)) break; await page.click('#oot-stageset ' + b); }
  const v = await page.innerText('#oot-stageset .ss-size'); await page.click('#oot-stageset .ss-done'); return v;
}

test('TS1 on the phone: songs, lyrics, saved scrolling, a setlist sent for tonight', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  ph = await J.phone('TS-phone', [], null, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const k = ph.page; k.setDefaultTimeout(15000);
  await J.startBand(ph, 'Kit Lane', MAIL, BAND);
  await addSong(k, 'Harbor Lights', 'G', 120, NOTE, 'Harmonica in G on the stand, breathe before the bridge');
  await addSong(k, 'Boardwalk Letter', 'Em', 120, '', '');
  await addSong(k, 'Northbound Train', 'A', 98, 'Straight in, no intro', 'Watch the drummer');
  await addSong(k, 'Copper Kettle', 'D', 120); await addSong(k, 'Late Ferry', 'C', 120);
  await putLyrics(k, 'Harbor Lights', HARBOR); await putLyrics(k, 'Boardwalk Letter', LONG);
  await putLyrics(k, 'Copper Kettle', 'Copper kettle on the fire\nSing it low and sing it higher');
  await putLyrics(k, 'Late Ferry', 'The late ferry leaves without a sound\nAnd nobody waves from the shore');
  await openSong(k, 'Harbor Lights'); await songMenu(k, '.sd-lyr-time'); await k.waitForSelector('#oot-lyrtime .lt-next');
  await k.click('#oot-lyrtime .lt-next');
  for (let i = 0; i < 40; i++) { if (await k.isVisible('#oot-lyrtime .lt-save')) break; await k.waitForTimeout(2000); if (await k.isVisible('#oot-lyrtime .lt-next')) await k.click('#oot-lyrtime .lt-next'); }
  await k.waitForTimeout(800); await k.click('#oot-lyrtime .lt-save'); await waitForToast(k, (t) => /^Lyrics set to scroll for Harbor Lights/.test(t.text));
  await k.waitForSelector('#oot-lyrtime', { state: 'detached' }); await closeSongPage(k);
  await J.addGig(k, { months: 0, day: new Date().getDate(), name: 'Pier Night', venue: 'The Copper Kettle Room', loadin: '6', settime: '8' });
  await J.openTab(k, 'sets', '#setlists-menu-btn'); await k.click('#setlists-menu-btn');
  await k.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click(); await k.fill('#r636-setlist-name', SET);
  const opt = await k.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Pier Night/.test(x[1])));
  await k.selectOption('#r636-setlist-gig', opt[0]); await k.click('#r636-create-save'); await k.click('#r639-empty-add-songs');
  await k.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['Harbor Lights', 'Boardwalk Letter', 'Northbound Train']) await k.locator('#picker-list > div', { hasText: t }).first().click();
  await k.click('#song-picker button[onclick="addPickedSongs()"]');
  await k.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 3); await k.click('.setlist-edit-x-r886');
  await publish(k);
});

const SCREENS = { 'phone-up': [390, 844], 'phone-side': [844, 390], 'ipad11-up': [834, 1194], 'ipad11-side': [1194, 834], 'android-up': [800, 1280], 'android-side': [1280, 800] };
async function signIn(label, ctxOpts) {
  const s = await J.phone(label, [], null, ctxOpts), p = s.page; p.setDefaultTimeout(15000);
  await p.goto(J.appUrl()); await J.waitOnb(p, 'welcome'); await p.click('#oot-onboard .onb-go-signin'); await J.waitOnb(p, 'sign-in');
  await p.fill('#oot-onboard .onb-email', MAIL); await p.fill('#oot-onboard .onb-password', PW); await p.click('#oot-onboard .onb-submit');
  await J.homeShows(p, BAND); return s;
}
const toSong = async (p, n) => { for (let i = 0; i < 8 && !(await state(p)).where.includes('Song ' + n + ' '); i++) { await p.click(SM + ' .sm-fwd'); await p.waitForTimeout(150); } assert.match((await state(p)).where, new RegExp('Song ' + n + ' ')); };
/** Everything in the panel above the words is whole: inside the panel, on screen and in front of the words. */
const panel = async (p) => {
  // The words slide to their place (0.18 s) when the screen or size changes: look once they're there.
  for (let i = 0, was = null, still = 0; i < 80 && still < 3; i++) {
    const t = await p.evaluate(() => { const c = document.querySelector('#oot-stagemode .sl-col'); return [c.getBoundingClientRect().top, c.style.transform, c.getAnimations().length].join(); });
    still = t === was && t.endsWith(',0') ? still + 1 : 0; was = t; await p.waitForTimeout(40);
  }
  return look(p);
};
const look = (p) => p.evaluate(() => {
  const q = (s) => document.querySelector('#oot-stagemode ' + s), o = q('.sl-over').getBoundingClientRect(), v = q('.sl-view').getBoundingClientRect(), bad = [];
  const kids = [...document.querySelectorAll('#oot-stagemode .sl-in, #oot-stagemode .sl-in > *')];
  if (!kids.length) bad.push('empty');
  kids.forEach((e) => { const r = e.getBoundingClientRect(); if (r.top < o.top - 1.5 || r.bottom > o.bottom + 1.5 || r.left < -1 || r.right > innerWidth + 1) bad.push(e.className + ' ' + [r.top, r.bottom].map(Math.round) + ' in ' + [o.top, o.bottom].map(Math.round)); });
  if (o.bottom > v.bottom + 1) bad.push('panel past the words');
  const line = q('.sl-ph') || q('.sl-line'), lr = line.getBoundingClientRect(); if (lr.top < o.bottom - 1) bad.push('words under the panel ' + Math.round(lr.top) + ' < ' + Math.round(o.bottom));
  const b = q('.sl-start') || q('.sl-count') || q('.sl-get') || q('.sl-slim'), r = b.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!h || !(b === h || b.contains(h))) bad.push(b.className + ' covered');
  if (b.className === 'sl-start' && r.height < 56) bad.push('Start ' + r.height);
  return bad;
});

// In whatever plain font the machine has, on purpose: a phone that hasn't got the app's letters yet shows one too, often wider.
test('TS2 Start and the whole count-in are on screen at every text size, both ways up, short and long lines', { timeout: 600000 }, async () => {
  const s = await signIn('TS-sizes', { viewport: { width: 834, height: 1194 } }), p = s.page, bad = [];
  await openStage(p);
  for (const [name, n] of [['short lines', 1], ['long lines', 2]]) {
    await toSong(p, n);
    for (let pct = 100; pct <= 200; pct += 10) {
      await p.setViewportSize({ width: 834, height: 1194 }); assert.equal(await setSize(p, pct), pct + '%');
      for (const [scr, [w, h]] of Object.entries(SCREENS)) {
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
        for (const x of await panel(p)) bad.push([name, pct, scr, 'Ready:', x].join(' '));
        if (pct % 50 === 0) await pic(p, ['ready', n === 1 ? 'short' : 'long', pct, scr].join('-'));
      }
    }
  }
  assert.deepEqual(bad, [], 'Start whole, at every size');
  await p.clock.install();
  for (const n of [1, 2]) for (const pct of [100, 130, 150, 170, 200]) {
    await p.setViewportSize({ width: 834, height: 1194 }); await toSong(p, n); await setSize(p, pct);
    await p.clock.pauseAt(await p.evaluate(() => Date.now() + 200));
    await p.click(SM + ' .sl-start');   // a tap, as anyone without a pedal would
    for (const [step, ms] of [['get ready', 300], ['READY', 1800], ['3', 1000], ['1', 1000], ['4', 5500], ['Play', 600]]) {
      await p.clock.runFor(ms);
      if (step === 'READY' || step === '3' || step === '1' || step === '4') assert.equal(await p.getAttribute(SM + ' .sl-count', 'data-n'), step, 'the count');
      for (const [scr, [w, h]] of Object.entries(SCREENS)) {
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(60);
        if (step === 'Play' && await p.isHidden(SM + ' .sl-over')) continue;   // the first line is on: no panel
        for (const x of await panel(p)) bad.push([n, pct, scr, step + ':', x].join(' '));
        if (step === '1' && pct % 50 === 0) await pic(p, ['count', n === 1 ? 'short' : 'long', pct, scr].join('-'));
      }
    }
    await p.clock.resume(); await p.setViewportSize({ width: 834, height: 1194 });
    await p.keyboard.press('End'); await p.waitForTimeout(150); await p.click(SM + ' .sm-fwd'); await p.waitForTimeout(150);
  }
  assert.deepEqual(bad, [], 'the count-in whole, at every size');
  await s.ctx.close();
});

const slow = (p) => p.evaluate(() => {   // a server that doesn't answer about lyrics until let go
  let go; const wait = new Promise((r) => { go = r; }); window.__letGo = go;
  const P = firebase.firestore.DocumentReference.prototype, was = P.get; window.__wasGet = was;
  P.get = function (o) { const a = arguments; return /\/lyrics\//.test(this.path) && !(o && o.source === 'cache') ? wait.then(() => was.apply(this, a)) : was.apply(this, a); };
});
test('TS3 words corrected on the phone reach the tablet: never while the song plays, by itself at Ready, and on opening again', { timeout: 420000 }, async () => {
  tb = await signIn('TS-tablet', { viewport: { width: 834, height: 1194 }, serviceWorkers: 'allow' });
  const p = tb.page, k = ph.page, first = async () => (await lines(p))[0];
  await openStage(p); await toSong(p, 2);
  await p.waitForSelector(SM + ' .sl-line', { timeout: 10000 });   // a tablet signed in a moment ago: Gig mode opens with the words it has, and the rest arrive
  assert.match(await first(), /^I have been walking/);
  await p.keyboard.press('PageDown'); await p.waitForFunction(() => document.querySelector('#oot-stagemode .sl-line.cur'), null, { timeout: 20000 });
  const fix = (w) => putLyrics(k, 'Boardwalk Letter', LONG.replace('I have been', w), true);
  await fix('CHANGED ONCE been'); await putLyrics(k, 'Harbor Lights', HARBOR.replace('The harbor', 'CHANGED harbor'), true);
  await p.waitForFunction(() => /^CHANGED ONCE/.test(OOT_STAGE_MODE._state().items[1].lyrics.parts[0].lines[0].t || OOT_STAGE_MODE._state().items[1].lyrics.parts[0].lines[0]), null, { timeout: 15000 });
  await p.waitForTimeout(1200);
  assert.match(await first(), /^I have been walking/, 'the song that is playing keeps its words'); assert.ok((await state(p)).cur >= 0, 'and keeps playing');
  await p.keyboard.press('End');
  await p.waitForFunction(() => /^CHANGED ONCE/.test(document.querySelector('#oot-stagemode .sl-line').textContent), null, { timeout: 5000 });
  assert.match(await p.innerText(SM + ' .sl-over'), /Song done/, 'still at Song done');
  await toSong(p, 1); assert.match(await first(), /^CHANGED harbor/); assert.equal(await p.evaluate(() => OOT_STAGE_MODE._state().lyr.state().timed), true, 'its timing kept');
  // At Ready, on screen: it swaps by itself, and Start stays.
  await toSong(p, 2); await fix('CHANGED TWICE been');
  await p.waitForFunction(() => /^CHANGED TWICE/.test(document.querySelector('#oot-stagemode .sl-line').textContent), null, { timeout: 15000 });
  assert.ok(await p.isVisible(SM + ' .sl-start')); assert.match((await state(p)).where, /Song 2 /);
  // Under a finger or a held pedal it waits, and the press still starts the song.
  await p.keyboard.down('PageDown'); await fix('CHANGED THREE been'); await p.waitForTimeout(1000); assert.match(await first(), /^CHANGED TWICE/);
  await p.keyboard.up('PageDown'); await p.waitForTimeout(200); assert.ok((await state(p)).running, 'the press started it');
  await p.click(SM + ' .sm-x'); await openStage(p); assert.match(await first(), /^CHANGED THREE/, 'closed and opened again');
  await p.click(SM + ' .sm-x');
  // The app opened again with a server that doesn't answer: the words this device has, at once.
  await p.goto('about:blank'); await p.waitForTimeout(6000); await p.goto(J.appUrl()); await J.homeShows(p, BAND); await slow(p);
  await openCard(p); const t0 = Date.now(); await p.locator('#sll .sl-stage-go').first().click(); await p.waitForSelector(SM); const ms = Date.now() - t0;
  assert.ok(ms < 2000, 'opened in ' + ms + ' ms'); await toSong(p, 2); assert.match(await first(), /^CHANGED THREE/);
  await p.evaluate(() => { firebase.firestore.DocumentReference.prototype.get = window.__wasGet; window.__letGo(); }); await p.click(SM + ' .sm-x');
  assert.deepEqual(pageErrors, []);
});

test('TS4 Saved for tonight only when every song\'s current words are on the tablet; then with no signal they are', { timeout: 420000 }, async () => {
  let p = tb.page; const k = ph.page, SAVED = 'Saved for tonight · no signal needed';
  const line = () => p.evaluate(() => { const e = document.querySelector('#oot-show .sv-saved'); return e ? e.innerText : ''; });
  const until = (t) => p.waitForFunction((x) => (document.querySelector('#oot-show .sv-saved') || {}).innerText === x, t, { timeout: 30000 }).catch(async () => {
    throw new Error('wanted "' + t + '", it says ' + await p.evaluate(() => JSON.stringify({ line: (document.querySelector('#oot-show .sv-saved') || {}).innerText, show: !!document.querySelector('#oot-show .sv-card'), online: navigator.onLine, saved: _ootSaved, cur: OOT_LYRICS.current(_ootSaved.ids) })));
  });
  await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#oot-twin .oot-pill-gig'); await until(SAVED);
  // A new song goes into tonight's set on the phone; its words are slow to arrive here.
  await slow(p);
  await openCard(k, 'Add song'); await k.waitForSelector('#song-picker', { state: 'visible' }); await k.locator('#picker-list > div', { hasText: 'Late Ferry' }).first().click(); await k.click('#song-picker button[onclick="addPickedSongs()"]');
  await k.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 4 || !document.querySelector('#song-picker.on')); await k.waitForTimeout(1500);
  if (await k.isVisible('.setlist-edit-x-r886')) await k.click('.setlist-edit-x-r886');
  await publish(k);
  await until('Saving for tonight…'); assert.match(await p.innerText('#oot-show .sv-songs'), /Late Ferry/);
  await pic(p, 'show-saving');
  // No signal before they came: it says so, and which.
  await tb.ctx.setOffline(true); await p.evaluate(() => window.__letGo());
  await J.closeOverlays(p); await openStage(p);
  await p.waitForFunction(() => /^No signal · the words for 1 song aren't saved on this tablet$/.test(document.querySelector('#oot-stagemode .sm-saved').innerText), null, { timeout: 20000 });
  await pic(p, 'stage-one-missing'); await p.click(SM + ' .sm-x');
  // Signal back: fetched, and it says Saved again. Then words corrected on the phone come along by themselves.
  await p.evaluate(() => { firebase.firestore.DocumentReference.prototype.get = window.__wasGet; }); await tb.ctx.setOffline(false);
  await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#oot-twin .oot-pill-gig'); await until(SAVED);
  await putLyrics(k, 'Harbor Lights', HARBOR.replace('The harbor', 'LATEST harbor'), true); await p.waitForTimeout(3000); assert.equal(await line(), SAVED);
  await tb.ctx.setOffline(true); await p.close(); p = tb.page = await tb.ctx.newPage(); p.setDefaultTimeout(20000);
  await p.goto(J.appUrl()); await J.homeShows(p, BAND); await openStage(p);
  assert.match((await lines(p))[0], /^LATEST harbor/); assert.match(await p.innerText(SM + ' .sm-saved'), /^No signal · showing what's saved on this tablet/);
  await toSong(p, 4); assert.match((await lines(p))[0], /^The late ferry leaves/, 'the new song\'s words, never opened here with a signal');
  await p.click(SM + ' .sm-x'); await tb.ctx.setOffline(false);
});

test('TS5 what it reads: 40 songs, once per device; after that one read when the app is opened, none when Stage is', { timeout: 300000 }, async () => {
  if (!tb) tb = await signIn('TS-reads', { viewport: { width: 834, height: 1194 }, serviceWorkers: 'allow' });
  await tb.ctx.setOffline(false);
  const BIG = 'Forty at the Pier', k = ph.page, bandId = await k.evaluate(() => _ootBandIdNow());
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const band = c.firestore().doc('bands/' + bandId), { linkedGigId, ...one } = (await band.collection('setlists').get()).docs[0].data(), songs = [], old = new Date(Date.now() - 864e5);
    for (let i = 1; i <= 40; i++) { const id = 990000 + i; await band.collection('library').doc(String(id)).set({ id, title: 'Pier Song ' + i, artist: 'The Fictionals' });
      await band.collection('lyrics').doc(String(id)).set({ songId: String(id), text: 'One line', parts: [{ label: 'Verse 1', lines: ['One line'] }], timing: null, updatedBy: '1', updatedAt: old }); songs.push({ t: 'Pier Song ' + i, libId: id }); }
    await band.collection('setlists').doc('880001').set(Object.assign(one, { id: 880001, name: BIG, songs }));
  });
  // Documents the server sends: each asked for by itself, plus what the "saved since" listener and its starting point bring.
  const COUNT = () => { const t = setInterval(() => { if (!window.firebase || !firebase.firestore || !firebase.firestore.DocumentReference || !firebase.firestore.Query) return; clearInterval(t);
    window.__r = { one: 0, list: 0, asks: 0 }; const D = firebase.firestore.DocumentReference.prototype, g = D.get; D.get = function (o) { if (/\/lyrics\//.test(this.path) && !(o && o.source === 'cache')) window.__r.one++; return g.apply(this, arguments); };
    const C = firebase.firestore.CollectionReference.prototype, w = C.where; C.where = function () { const q = w.apply(this, arguments); if (!/\/lyrics$/.test(this.path)) return q; const s = q.onSnapshot; q.onSnapshot = function (o, f, e) { window.__r.asks++; const seen = {}; return s.call(q, o, (qs) => { if (!qs.metadata.fromCache) qs.forEach((d) => { const v = d.id + JSON.stringify(d.data().updatedAt); if (!seen[v]) { seen[v] = 1; window.__r.list++; } }); f(qs); }, e); }; return q; }; }, 1); };
  await tb.ctx.addInitScript(COUNT); const p = tb.page;
  const reads = () => p.evaluate(() => { const r = Object.assign({}, window.__r); window.__r = { one: 0, list: 0, asks: 0 }; return r; });
  const again = async () => { await p.goto('about:blank'); await p.waitForTimeout(6000); await p.goto(J.appUrl()); await J.homeShows(p, BAND); await p.waitForTimeout(3000); };
  const stage = async () => { await J.openTab(p, 'sets', '#sll .slc:visible'); const card = p.locator('#sll .slc', { hasText: BIG }).first(); if (!(await card.evaluate((e) => e.classList.contains('expanded-setlist-header')))) await card.click(); await p.waitForTimeout(1500); const before = await reads(); await p.locator('#sll .sl-stage-go').first().click(); await p.waitForSelector(SM + ' .sl'); await p.waitForTimeout(2000); const r = await reads(); await p.click(SM + ' .sm-x'); return { before, r }; };
  await again(); const start1 = await reads(), a = await stage(), b = await stage(); await again(); const start2 = await reads(), c = await stage();
  console.log('LYRICS READS, 40 songs: app opened ' + JSON.stringify(start1) + ', setlist and Stage first time ' + JSON.stringify(a) + ', Stage again ' + JSON.stringify(b) + ', app opened again ' + JSON.stringify(start2) + ', Stage ' + JSON.stringify(c));
  assert.equal(a.before.one + a.r.one, 40, 'each song once on this device: opening the setlist and Stage together'); assert.deepEqual(b.r, { one: 0, list: 0, asks: 0 }); assert.deepEqual(c.r, { one: 0, list: 0, asks: 0 });
  assert.equal(start2.one, 0); assert.equal(start2.asks, 1, 'one question at the start of the app');
});

// STAGE-BEHIND (Dec 31): the app behind Gig mode isn't drawn while Gig mode is open, so a bandmate's change can't hold up the
// song, and it is back exactly as it was on close. Shortcuts: the changes are written straight to the database; the Gig mode
// button is pressed by script, because a tap would first scroll it into sight; the slowdown is simulated.
test('TS6 a band busy behind a song: its changes are not drawn until Gig mode closes, then they show, with the setlist open where it was', { timeout: 300000 }, async () => {
  const p = tb.page, bandId = await ph.page.evaluate(() => _ootBandIdNow()), cdp = await tb.ctx.newCDPSession(p); await cdp.send('Performance.enable');
  await J.openTab(p, 'sets', '#sll .slc:visible'); const card = p.locator('#sll .slc', { hasText: 'Forty at the Pier' }).first();
  if (!(await card.evaluate((e) => e.classList.contains('expanded-setlist-header')))) await card.click();
  await p.locator('#sll >> text=Pier Song 25').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  // Where song 25 is on the screen, not the scroll number: a line can come or go above it (34 px) and the song stays put.
  const song25 = p.locator('#sll >> text=Pier Song 25').first(), place = async () => ({ y: Math.round((await song25.boundingBox()).y), scrolled: await p.evaluate(() => [...document.querySelectorAll('#app *')].some((x) => x.scrollTop > 0)), open: await p.evaluate(() => !!document.querySelector('#sll .expanded-setlist-header')) });
  const was = await place(); assert.ok(was.scrolled, 'scrolled down: ' + JSON.stringify(was));
  await p.evaluate(() => document.querySelector('#sll .sl-stage-go').click()); await p.waitForSelector(SM); await p.click(SM + ' .sl-start');
  await p.waitForFunction(() => document.querySelector('#oot-stagemode .sl-line.cur'), null, { timeout: 30000 });
  const rename = (tag) => testEnv.withSecurityRulesDisabled(async (c) => { const lib = c.firestore().doc('bands/' + bandId).collection('library'); for (let i = 1; i <= 12; i++) { await lib.doc(String(990000 + i)).update({ artist: tag + ' ' + i }); await new Promise((r) => setTimeout(r, 120)); } });
  const cost = async (tag) => { const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); const a = await m(); await rename(tag); await p.waitForTimeout(700); const b = await m(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); return Math.round((b.LayoutDuration - a.LayoutDuration + b.RecalcStyleDuration - a.RecalcStyleDuration) * 1000); };
  const now = await cost('The New Name'), skipped = await p.evaluate(() => !document.querySelector('#sll .slc').checkVisibility({ contentVisibilityAuto: true }));
  await p.evaluate(() => document.body.classList.remove('oot-onstage')); const drawn = await cost('The Newer Name'); await p.evaluate(() => document.body.classList.add('oot-onstage'));
  console.log('STYLE AND LAYOUT while 12 changes arrive mid-song, slowed 4 times: ' + now + ' ms; with the app behind drawn as before: ' + drawn + ' ms');
  assert.ok(skipped, 'the app behind is not drawn'); assert.ok(now < drawn, now + ' ms, less than ' + drawn);
  await p.waitForTimeout(3000);   // the last changes are in: one that lands after closing draws the list again from its top, as ever (SETLIST-REDRAW-TOP)
  await p.click(SM + ' .sm-x'); await p.waitForSelector(SM, { state: 'detached' }); await p.waitForTimeout(300);
  const back = await place(); assert.equal(back.open, true); assert.ok(Math.abs(back.y - was.y) <= 2, 'song 25 in the same place: ' + was.y + ' then ' + back.y); assert.ok(await p.locator('#sll >> text=Pier Song 25').first().isVisible());
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#app')).contentVisibility), 'visible');
  await J.openTab(p, 'songs', '#library-list'); await p.waitForFunction(() => /The Newer Name 1\b/.test(document.querySelector('#library-list').innerText), null, { timeout: 10000 });
  assert.deepEqual(pageErrors, []);
});
