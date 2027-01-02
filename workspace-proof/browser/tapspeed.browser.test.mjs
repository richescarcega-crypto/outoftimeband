// Browser tests TAP-SPEED (the bandleader, Dec 31: "tapping in the android app has a bit of a delay… particularly moving
// tab to tab"). A tab change drew the new tab, the whole Contacts list and the look of all seven tabs before anything
// showed; a clock on Home measured the page every 1.5 seconds on every tab. These count work, not time.
// TS1: going round the tabs draws only the tab that was tapped, never the Contacts list behind it, and the browser
//      works out the look of little more than that tab.
// TS2: a tab lights as the finger comes down and is on screen before the tab is drawn; of several quick taps only the last
//      tab is drawn; a finger that slides away changes nothing.
// TS2d: a quick tap while the page is busy is never taken for a hold (which would start moving the tabs); a real hold still is.
// TS3: what changed while a tab was hidden is there right after it opens (a song, a contact, Chat's red count); a new
//      contact is drawn once.
// TS4: hidden tabs take no part in styling, and keep their scroll place; Mates' search text and Contacts work as before.
// TS5: the lines on Home ("New here?", the set-up steps) are measured when something changes, never on a clock.
// TS6: a tablet turned while a tab was hidden: each tab is laid out exactly as on a tablet that was held that way all along.
// TS7: on a tablet, Back closes the payout or Contacts that is open, not the song left open beside Songs.
// TS8: Back pressed just after a tab is tapped is obeyed. TS9: a song picture that failed with no signal comes back with it.
// TS10: a reaction strip left open closes when the conversation is opened again. TS11: an alert or link wins over a tap just made.
// TS12: Songs scrolled while its rows are still arriving stays put, and every song comes.
// TS13: a tap or a key in the moment after a tab is tapped comes after that tab, never under it.
// Local emulators, a fictional band.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the band's past and its bandmates are written straight to the local database (big-band.mjs), and so are the changes a
//     bandmate makes in TS3;
//   - a song with no picture to load is made by the test refusing it (TS9); two things in one moment are done by code (TS2, TS11);
//   - TS13 makes the moment after a tap last 0.3 s by keeping the page's next frame back, as on a tablet too busy to draw;
//   - draws, frames and measurements are counted by code added to the page (page.evaluate, addInitScript).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, seed } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { fillBand, BIG } from './big-band.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const BAND = 'Harbor Street Band', TABS = ['cal', 'songs', 'sets', 'chat', 'band', 'pay', 'home'];
let testEnv, server, browser, S, bandId, uid;
const J = journeys(() => server);

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  S = await J.phone('ts-pat', [], count, CTX);
  await J.startBand(S, 'Pat Rivera', 'pat.ts@example.test', BAND);
  ({ bandId, uid } = await S.page.evaluate(() => ({ bandId: _ootBandIdNow(), uid: firebase.auth().currentUser.uid })));
  await fillBand(testEnv, bandId, uid);
  await S.page.waitForFunction((N) => library.length === N.songs && contacts.length === N.contacts && sets.length === N.sets && msgs.length >= 100, BIG, { timeout: 120000 });
}, { timeout: 180000 });
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

/** In the page: how many elements each tab was given, the order of taps, frames and draws, and who was measured. */
function count() {
  const C = window.__count = { added: {}, order: [], measured: 0, who: [] };
  const rect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () { if (/^oot-(newhere|setup)$/.test(this.id)) C.measured++; return rect.call(this); };
  document.addEventListener('DOMContentLoaded', () => {
    new MutationObserver((ms) => ms.forEach((m) => {
      if (!m.addedNodes.length || !m.target.closest) return;
      const sc = m.target.closest('.sc'), k = m.target.closest('#contacts-list') ? 'contacts-list' : sc ? sc.id : 'other';
      if (C.who && sc && !sc.classList.contains('on')) C.who.push(k + ': ' + (m.target.id || m.target.className) + ' + ' + Array.from(m.addedNodes).map((n) => n.id || n.className || n.nodeName));
      m.addedNodes.forEach((n) => { if (n.nodeType === 1) C.added[k] = (C.added[k] || 0) + 1 + n.querySelectorAll('*').length; });
    })).observe(document.body, { childList: true, subtree: true });
    ['rLib', 'rSets', 'rBand', 'rPay', 'rCal', 'rHome', 'rChatThreads', 'rChat', 'showSongInfo', 'openDayDrawer'].forEach((n) => { const f = window[n]; window[n] = function () { C.order.push(n); return f.apply(this, arguments); }; });
    document.addEventListener('click', (e) => { if (!e.target.closest('#tabs')) return; C.order.push('tap'); requestAnimationFrame(() => C.order.push('frame ' + document.querySelector('.sc.on').id)); }, true);
  });
}
const reset = (page) => page.evaluate(() => { __count.added = {}; __count.order = []; __count.measured = 0; __count.who = []; });
const counted = (page) => page.evaluate(() => JSON.parse(JSON.stringify(__count)));
/** Tap a tab, and wait until it is showing and whatever was to be drawn after its first frame has been. */
async function tab(page, id) {
  await page.tap('#tb-' + id);
  await page.waitForSelector('#sc-' + id + '.on');
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => setTimeout(r, 0)), 50))));
}

test('TS1 a tab change draws that tab only', { timeout: 120000 }, async () => {
  const { page } = S, cdp = await S.ctx.newCDPSession(page);
  /** How many elements the browser worked out the look of while f ran (its own trace). */
  const styled = async (f) => {
    const ev = [], on = (e) => ev.push(...e.value); cdp.on('Tracing.dataCollected', on);
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } });
    await f(); const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done; cdp.off('Tracing.dataCollected', on);
    return ev.filter((e) => e.name === 'UpdateLayoutTree').reduce((n, e) => n + (e.args.elementCount || 0), 0);
  };
  for (const t of TABS) await tab(page, t);
  await page.waitForFunction(() => document.getElementById('library-list')._whole, null, { timeout: 30000 });   // the rest of the songs follow the first screenful (TS2b)
  await page.waitForTimeout(1500);
  const said = {}, at = {}; for (const t of TABS) { const b = await page.locator('#tb-' + t).boundingBox(); at[t] = { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
  // The finger alone, and nothing of the test's in the page until the tab is up: a look at the page from the test (its tap, its waiting,
  // and the harness reading all its words on every frame, app-page.mjs) has the browser work the page out at once, which now and then added a whole pass of the tab to what was counted as the app's.
  const press = async (t) => { cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at[t]] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await new Promise((r) => setTimeout(r, 900)); };
  const words = await page.evaluate(() => { const w = window.__forbiddenMarkers; window.__forbiddenMarkers = []; return w; });
  for (const t of TABS.filter((x) => x !== 'band')) {
    await reset(page);
    said[t] = await styled(() => press(t)); assert.equal(await page.locator('.sc.on').getAttribute('id'), 'sc-' + t); const { added, who } = await counted(page);
    assert.deepEqual(Object.keys(added).filter((k) => /^sc-|^contacts/.test(k) && k !== 'sc-' + t && added[k] > (k === 'contacts-list' ? 0 : 40)), [], t + ' alone is drawn: ' + who.slice(0, 5).join(' | '));
  }
  await page.evaluate((w) => { window.__forbiddenMarkers = w; }, words);
  console.log('elements styled a change', JSON.stringify(said));
  // (The live app before this: every tab's elements, 15 to 23 times over.)
  const own = await page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll('#cnt > .sc')).map((x) => [x.id.slice(3), x.querySelectorAll('*').length])));
  const all = Object.values(own).reduce((a, b) => a + b, 0), from = { cal: 'home', songs: 'cal', sets: 'songs', chat: 'sets', pay: 'chat', home: 'pay' };
  for (const t of Object.keys(said)) assert.ok(said[t] < 2 * (own[t] + own[from[t]]) + 1600 && said[t] < 2 * all, `${t}: the look of ${said[t]} elements worked out for a tab of ${own[t]}, from one of ${own[from[t]]}`);
  await reset(page); await tab(page, 'band');
  assert.ok(((await counted(page)).added['contacts-list'] || 0) === 0, 'Mates opens with Contacts closed, and it has not changed');
  for (const [id, sel, n] of [['songs', '#library-list .song-lib-card', BIG.songs], ['sets', '#sll .slc', 12], ['band', '#ml .mc', 8]]) { await tab(page, id); assert.equal(await page.locator(sel + ':visible').count(), n, id + ' shows everything'); }
  // A conversation in which nothing changed is not drawn again; the reader's place in it stays.
  await tab(page, 'chat'); if (await page.locator('.chat-band-row .chat-thread-open:visible').count()) await page.locator('.chat-band-row .chat-thread-open').click();
  await page.waitForSelector('#cmsgs .chat-line:visible');
  assert.equal(await page.evaluate(() => { const m = document.getElementById('cmsgs'), was = m.firstChild, top = m.scrollTop = 300; rChat(); const same = m.firstChild === was && m.scrollTop === top; msgs[msgs.length - 1].txt += ' (edited)'; rChat(); return [same, m.firstChild !== was, /\(edited\)/.test(m.textContent), m.scrollTop].join(); }), 'true,true,true,300');
});

test('TS2 the light comes first, and quick taps draw only the last', { timeout: 60000 }, async () => {
  const { page } = S, cdp = await S.ctx.newCDPSession(page), lit = () => page.evaluate(() => Array.from(document.querySelectorAll('#tabs .tb.on')).map((b) => b.id).join());
  await tab(page, 'home'); await page.waitForTimeout(500);
  const b = await page.locator('#tb-songs').boundingBox(), at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await reset(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  await page.waitForFunction(() => document.getElementById('tb-songs').classList.contains('on'));
  assert.equal(await lit(), 'tb-songs', 'lit, alone, while the finger is down');
  assert.equal(await page.locator('.sc.on').getAttribute('id'), 'sc-home', 'and Home is still the page');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y - 300 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForFunction(() => document.getElementById('tb-home').classList.contains('on'), null, { timeout: 3000 });
  assert.equal(await lit(), 'tb-home', 'the finger slid away: Home is lit again');
  await reset(page); await tab(page, 'songs');
  let { order } = await counted(page);
  assert.deepEqual(order.slice(0, 3), ['tap', 'frame sc-home', 'rLib'], 'a frame with the light, then the drawing');
  await reset(page);
  await page.evaluate(() => { for (const t of ['sets', 'pay', 'band']) _ootTabTap(t, document.getElementById('tb-' + t)); });   // (shortcut: three taps in one moment, by code; TS2c does it with touches)
  await page.waitForTimeout(500);
  ({ order } = await counted(page));
  assert.deepEqual(order.filter((x) => /^r[A-Z]/.test(x)), ['rBand'], 'Setlists and Pay were passed by');
  assert.equal(await page.locator('.sc.on').getAttribute('id'), 'sc-band'); assert.equal(await lit(), 'tb-band');
  // Real touches: a second tab touched soon after the first is let go keeps its light while the finger is down.
  const c = await page.locator('#tb-pay').boundingBox(), at2 = { x: c.x + c.width / 2, y: c.y + c.height / 2 };
  await tab(page, 'home'); await page.waitForTimeout(600); await page.evaluate(() => { window.__lits = []; new MutationObserver(() => __lits.push(Array.from(document.querySelectorAll('#tabs .tb.on')).map((x) => x.id.slice(3)).join('+'))).observe(document.getElementById('tabs'), { attributes: true, subtree: true, attributeFilter: ['class'] }); });
  await page.touchscreen.tap(at.x, at.y); await page.waitForSelector('#sc-songs.on'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at2] });
  await page.waitForTimeout(460); assert.equal(await lit(), 'tb-pay', 'still lit under the finger'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForSelector('#sc-pay.on');
  const lits = await page.evaluate(() => __lits.filter((x) => x)); assert.equal(lits.lastIndexOf('songs') < lits.indexOf('pay'), true, 'the light never went back: ' + lits.join(' > '));
  // The app's own tap opens its tab in the same moment.
  assert.equal(await page.evaluate(() => { document.getElementById('tb-home').click(); return document.querySelector('.sc.on').id; }), 'sc-home');
});

test('TS2d a tap on a busy page is never taken for a hold; a real hold still moves the tabs', { timeout: 60000 }, async () => {
  const { page } = S, cdp = await S.ctx.newCDPSession(page), editing = () => page.evaluate(() => _tabEdit.active);
  await tab(page, 'home'); await page.waitForTimeout(500);
  const b = await page.locator('#tb-songs').boundingBox(), at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  const down = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }), up = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  // The page is busy for 700 ms from just after the finger comes down, as when another tab is being drawn.
  await page.evaluate(() => { window.__busy = 0; window.addEventListener('pointerdown', () => setTimeout(() => { const t = performance.now(); while (performance.now() - t < 700); __busy = 1; }, 20), { once: true, capture: true }); });
  await down(); await page.waitForFunction(() => __busy === 1); assert.equal(await editing(), false, 'not a hold'); await up();
  await page.waitForTimeout(700); assert.equal(await editing(), false);
  await tab(page, 'home'); await page.waitForTimeout(300);
  await down(); await page.waitForFunction(() => _tabEdit.active, null, { timeout: 5000 }); await up();
  await page.evaluate(() => _tabEditExit()); assert.equal(await page.locator('.sc.on').getAttribute('id'), 'sc-home', 'a hold opens nothing');
});

test('TS2c tap one tab and then another, every pair, on a slow tablet: the last one tapped always wins, and the first is passed over', { timeout: 400000 }, async () => {
  const { page } = S, cdp = await S.ctx.newCDPSession(page), at = {}, seenFirst = [], undelivered = [];
  for (const t of TABS) { const b = await page.locator('#tb-' + t).boundingBox(); at[t] = { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
  const touch = async (t) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at[t]] }); cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => {}); };
  for (const t of TABS) await tab(page, t);
  // What each picture on the screen showed: read at the end of every frame.
  await page.evaluate(() => { window.__downs = []; window.addEventListener('pointerdown', (e) => { const t = e.target.closest && e.target.closest('.tb'); if (t) __downs.push(t.id.slice(3)); }, true); window.__seen = []; const f = () => { const on = document.querySelector('.sc.on').id.slice(3), lit = Array.from(document.querySelectorAll('#tabs .tb.on')).map((x) => x.id.slice(3)).join('+'), k = on + '/' + lit; if (__seen[__seen.length - 1] !== k) __seen.push(k); requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  for (const a of TABS) for (const b of TABS) { if (a === b) continue;
    for (let again = 0; ; again++) {
    const from = TABS.find((t) => t !== a && t !== b); await tab(page, from); await page.waitForTimeout(700); await page.evaluate(() => { __seen.length = 0; __downs.length = 0; });
    const one = touch(a); await new Promise((r) => setTimeout(r, 120)); await Promise.all([one, touch(b)]);
    const won = await page.waitForFunction((x) => document.querySelector('.sc.on').id === 'sc-' + x, b, { timeout: 15000 }).then(() => true, () => false); await page.waitForTimeout(600);
    // On a busy machine the browser under test now and then never hands the page the second touch (about 1 in 60): nothing the
    // app could act on. That pair is named and tapped again; a touch the page did get must win.
    const downs = await page.evaluate(() => __downs.slice());
    if (!won && !downs.includes(b) && again < 2) { undelivered.push(`${a} then ${b}`); continue; }
    assert.ok(won, `${a} then ${b}: the last one tapped never opened; the page got ${downs.join(', ')}`);
    const seen = await page.evaluate(() => __seen.slice());
    assert.equal(seen[seen.length - 1], b + '/' + b, `${a} then ${b}: ${seen.join(' > ')}`);
    assert.equal(seen.filter((x) => x.startsWith(b + '/')).length, 1, `${a} then ${b}: it stays: ${seen.join(' > ')}`);
    if (seen.some((x) => x.startsWith(a + '/'))) seenFirst.push(`${a} then ${b}: ${seen.join(' > ')}`);
    break; }
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('the first tab was seen on the way in ' + seenFirst.length + ' of 42', JSON.stringify(seenFirst)); console.log('second touch never handed to the page', undelivered.length, JSON.stringify(undelivered));
});

test('TS2b the first time Songs opens, the songs on the screen come first, and all of them follow in order', { timeout: 120000 }, async () => {
  const { page } = S;
  await page.goto(server.origin + '/?accounts=1'); await J.homeShows(page, BAND);
  await page.waitForFunction((N) => library.length === N.songs, BIG, { timeout: 60000 }); await page.waitForTimeout(1500);
  const first = await page.evaluate(() => new Promise((done) => { const f = rVotes; window.rVotes = function () { window.rVotes = f; done(document.querySelectorAll('#library-list .song-lib-card').length); return f.apply(this, arguments); }; document.getElementById('tb-songs').click(); }));
  assert.ok(first * 44 > 915 && first < 60, 'more than a screenful, far from all: ' + first);
  await page.waitForFunction((n) => document.querySelectorAll('#library-list .song-lib-card').length === n, BIG.songs, { timeout: 15000 });
  const t = await page.evaluate(() => Array.from(document.querySelectorAll('#library-list .song-card-title')).map((e) => e.textContent));
  assert.deepEqual(t, [...t].sort((a, b) => a.localeCompare(b)));
  assert.equal(await page.evaluate(() => { const l = document.getElementById('library-list'); return l.scrollTop; }), 0);
});

test('TS3 what changed while a tab was hidden is there as it opens', { timeout: 90000 }, async () => {
  const { page } = S, P = 'bands/' + bandId;
  await tab(page, 'home');
  const song = Date.now(), ct = song + 1;
  await seed(testEnv, [
    [`${P}/library/${song}`, { id: song, title: 'Aaa Brand New Song', artist: 'The Lights' }],
    [`${P}/contacts/${ct}`, { id: ct, name: 'Aaron Newcomer', role: 'Sound', ph: '5550300', em: '', note: '', org: '' }],
    [`${P}/messages/ts3`, { who: 'mate0', to: 'band', txt: 'Load-in moved to six', time: '7:00 PM', day: 'Wed', notificationId: 'ts3', ts: new Date(), seenBy: ['mate0'] }]
  ]);
  await page.waitForFunction((N) => library.length === N.songs + 1 && contacts.length === N.contacts + 1 && msgs.some((m) => /moved to six/.test(m.txt)), BIG, { timeout: 15000 });
  await tab(page, 'songs');
  assert.match(await page.innerText('#library-list .song-lib-card >> nth=0'), /Aaa Brand New Song/);
  await tab(page, 'chat');
  assert.match(await page.innerText('#chat-threads .chat-band-row'), /moved to six/);
  await reset(page);
  await tab(page, 'band');
  await page.tap('#contacts-pill');
  await page.waitForSelector('#contacts-list [data-contact-id="' + ct + '"]', { state: 'visible' });
  await page.waitForTimeout(600);
  const once = (await counted(page)).added['contacts-list'];
  assert.ok(once > 0 && once < 2600, 'the list was drawn once: ' + once + ' elements');   // about 30 a card
});

test('TS4 hidden tabs are left out of styling and keep their place', { timeout: 60000 }, async () => {
  const { page } = S;
  await tab(page, 'sets');
  await page.evaluate(() => { const l = Array.from(document.querySelectorAll('#sc-sets, #sc-sets *')).find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 60); l.id = l.id || 'ts4'; l.scrollTop = 60; window.__ts4 = l; });
  await tab(page, 'home');
  assert.deepEqual(await page.evaluate(() => Array.from(document.querySelectorAll('#cnt > .sc')).filter((s) => !s.classList.contains('on')).map((s) => getComputedStyle(s).contentVisibility)), Array(6).fill('hidden'));
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sc-home')).contentVisibility), 'visible');
  await tab(page, 'sets');
  assert.equal(await page.evaluate(() => __ts4.scrollTop), 60);
  await tab(page, 'band');
  await page.tap('#contacts-pill');
  await page.fill('#ct-search-input', 'Copper'); await page.waitForTimeout(100);
  assert.equal(await page.locator('#contacts-list [data-contact-id]:visible').count(), 4);
  await tab(page, 'home'); await tab(page, 'band');
  assert.equal(await page.locator('#contacts-list').isVisible(), false, 'Contacts is closed again after leaving Mates');
  await page.tap('#contacts-pill');
  assert.equal(await page.inputValue('#ct-search-input'), 'Copper', 'and its search is as it was left');
  assert.equal(await page.locator('#contacts-list [data-contact-id]:visible').count(), 4);
});

test('TS5 the lines on Home are measured on a change, never on a clock', { timeout: 60000 }, async () => {
  const { page } = S;
  await tab(page, 'home');
  await page.waitForSelector('#oot-newhere, #oot-setup', { state: 'visible' });
  await page.waitForTimeout(1000); await reset(page);
  await page.waitForTimeout(4000);
  assert.equal((await counted(page)).measured, 0, 'Home at rest');
  await tab(page, 'songs'); await page.waitForTimeout(4000);
  assert.equal((await counted(page)).measured, 0, 'another tab');
  await tab(page, 'home');
  await page.setViewportSize({ width: 360, height: 780 });
  await page.waitForFunction(() => __count.measured > 0, null, { timeout: 3000 });
  const clear = await page.evaluate(() => { const l = document.querySelector('#oot-newhere, #oot-setup').getBoundingClientRect(), r = document.getElementById('home-social-row').getBoundingClientRect(); return l.top >= r.top - 1 && l.bottom <= r.bottom + 1; });
  assert.ok(clear, 'and they are inside the photo panel at the new size');
});

/** A tablet of this size, signed in, with the band's Home showing. */
const open = async (w, h) => {
  const T = await J.phone('ts-tab' + w, [], count, { viewport: { width: w, height: h }, screen: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), { page } = T;
  await page.goto(server.origin + '/?accounts=1'); await J.waitOnb(page, 'welcome');
  await page.evaluate(([e, p]) => firebase.auth().signInWithEmailAndPassword(e, p), ['pat.ts@example.test', PW]);   // (shortcut: signed in by code)
  await page.goto(server.origin + '/?accounts=1'); await J.waitOnb(page, 'none', 30000);
  for (let i = 0; ; i++) try { await J.homeShows(page, BAND); break; } catch (e) { if (i > 2) throw e; }   // two tablets at once on a busy machine
  await page.waitForFunction((N) => library.length >= N.songs && contacts.length >= N.contacts && sets.length === N.sets && msgs.length >= 100, BIG, { timeout: 30000 });
  return T;
};

test('TS7 Back closes what is open on this tab, never a song left open beside Songs', { timeout: 120000 }, async () => {
  const T = await open(1280, 800), { page } = T, song = () => page.evaluate(() => { const m = document.querySelector('#song-pane > #song-info-modal.on'); return m ? m.querySelector('#si-title').textContent : ''; });
  await tab(page, 'songs'); await page.waitForSelector('#song-pane > #song-info-modal.on'); const was = await song(); assert.ok(was);
  await tab(page, 'pay'); await page.tap('#pay-log-btn'); await page.locator('#pl .pay-log-row').nth(1).tap(); await page.waitForSelector('#pay-pane > #oot-pay-split'); await page.waitForTimeout(500);
  await page.goBack(); await page.waitForFunction(() => !document.querySelector('#pay-pane > #oot-pay-split'), null, { timeout: 5000 });
  assert.deepEqual([await page.locator('.sc.on').getAttribute('id'), await song()], ['sc-pay', was], 'the payout closed, still on Pay, and the song is still open in Songs');
  await page.waitForTimeout(500); await page.goBack(); await page.waitForSelector('#sc-home.on', { timeout: 5000 });
  await page.setViewportSize({ width: 800, height: 1280 }); await page.waitForTimeout(800);
  await tab(page, 'songs'); await tab(page, 'band'); await page.tap('#contacts-pill'); await page.waitForFunction(() => OOT_TABLET_PANES.matesIsOpen()); await page.waitForTimeout(500);
  await page.goBack(); await page.waitForFunction(() => !OOT_TABLET_PANES.matesIsOpen(), null, { timeout: 5000 }); assert.equal(await page.locator('.sc.on').getAttribute('id'), 'sc-band', 'held upright: Contacts closed, still on Mates');
  await T.ctx.close();
});

test('TS6 a tablet turned while a tab was hidden lays that tab out as if it had always been held that way', { timeout: 240000 }, async () => {
  /** Where everything that shows in this tab is: every element with an id, a class or words of its own. */
  const laid = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.sc.on *')).filter((e) => (e.id || e.className) && e.getClientRects().length && e.checkVisibility({ visibilityProperty: true })).slice(0, 700)
    .map((e) => { const r = e.getBoundingClientRect(); return (e.id || String(e.className.baseVal ?? e.className).split(' ')[0]) + ' ' + [r.x, r.y, r.width, r.height].map((v) => Math.round(v / 2) * 2).join(','); }));
  for (const [w, h] of [[1280, 800], [800, 1280]]) {
    const A = await open(w, h), B = await open(h, w);   // B is held this way all along
    for (const t of TABS) { await tab(A.page, t); await tab(B.page, t); await A.page.waitForTimeout(150); }   // drawn held the other way
    await A.page.setViewportSize({ width: h, height: w }); await A.page.waitForTimeout(1200);
    for (const t of TABS) {
      await tab(A.page, t); await tab(B.page, t); await A.page.waitForTimeout(500);
      const a = await laid(A.page), b = await laid(B.page), off = a.filter((x, i) => x !== b[i]);
      assert.ok(a.length > 10, t + ' shows something'); assert.deepEqual(off.slice(0, 6), [], `${t}, turned from ${w}x${h}: ${off.length} of ${a.length} differ, wanted ${JSON.stringify(b.filter((x, i) => x !== a[i]).slice(0, 6))}`);
    }
    await tab(A.page, 'band'); assert.equal(await A.page.innerText('#contacts-add-btn button'), '+ Add contact', 'beside the word Contacts it has its full name');
    // News while Chat is hidden is there as it opens, and counts as read once it has been in front for a moment.
    const { page } = A, mid = 'ts6' + w;
    await tab(page, 'home');
    await seed(testEnv, [[`bands/${bandId}/messages/${mid}`, { who: 'mate1', to: 'band', txt: 'Parking is behind ' + w, time: '8:00 PM', day: 'Wed', notificationId: mid, ts: new Date(), seenBy: ['mate1'] }]]);
    await page.waitForFunction((x) => msgs.some((m) => String(m.id) === x) && unreadCounts.band > 0, mid, { timeout: 15000 });
    await tab(page, 'chat');
    assert.match(await page.innerText('#cmsgs'), new RegExp('Parking is behind ' + w));
    await page.waitForFunction(() => !unreadCounts.band, null, { timeout: 5000 });
    await A.ctx.close(); await B.ctx.close();
  }
});

test('TS8 Back pressed just after a tab is tapped is obeyed: the tab does not open after it', { timeout: 120000 }, async () => {
  const { page } = S, cdp = await S.ctx.newCDPSession(page);
  for (const t of TABS) await tab(page, t);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 }); const wrong = [];
  for (const to of ['pay', 'sets', 'chat', 'band']) for (const gap of [0, 40, 120]) {
    await tab(page, 'songs'); await page.waitForTimeout(600);
    await page.evaluate(([to, gap]) => document.getElementById('tb-' + to).addEventListener('click', () => setTimeout(() => history.back(), gap), { once: true }), [to, gap]);
    await page.tap('#tb-' + to); await page.waitForTimeout(3000);
    const on = await page.locator('.sc.on').getAttribute('id'); if (on !== 'sc-home') wrong.push(`${to}, Back after ${gap} ms: ${on}`);
  }
  // From Home; and Back pressed twice (0.4 s apart): Home, and still in the app. (Twice within about 60 ms: BACK-TWICE-AT-ONCE in the checklist.)
  for (const [from, backs] of [['home', 1], ['home', 2], ['songs', 2]]) for (const gap of [0, 120]) {
    await tab(page, from); await page.waitForTimeout(600);
    await page.evaluate(([gap, backs]) => document.getElementById('tb-pay').addEventListener('click', () => { for (let i = 0; i < backs; i++) setTimeout(() => history.back(), gap + i * 400); }, { once: true }), [gap, backs]);
    await page.tap('#tb-pay'); await page.waitForTimeout(3500);
    const on = page.url().startsWith(server.origin) ? await page.locator('.sc.on').getAttribute('id') : 'left the app: ' + page.url(); if (on !== 'sc-home') wrong.push(`${from}, then Pay, Back x${backs} after ${gap} ms: ${on}`);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); assert.deepEqual(wrong, [], 'live ends on Home every time');
});

test('TS9 a song picture that could not load with no signal comes back once there is one', { timeout: 90000 }, async () => {
  const { page } = S, id = 'tr' + Date.now(), png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  let signal = false; await S.ctx.route(/ytimg\.com/, (r) => signal ? r.fulfill({ contentType: 'image/png', body: png }) : r.abort());
  await seed(testEnv, [[`bands/${bandId}/library/${id}`, { id, title: 'Aaa Porch Light', artist: 'The Lamps' }], [`bands/${bandId}/songdetails/${id}`, { yt: 'https://www.youtube.com/watch?v=abcdefghijk' }]]);
  await page.waitForFunction((x) => library.some((s) => String(s.id) === x) && songDetails[x], id, { timeout: 15000 });
  await tab(page, 'songs'); const img = `[data-song="${id}"] .song-video-thumb`; await page.waitForFunction((q) => { const i = document.querySelector(q); return i && i.hidden; }, img, { timeout: 10000 });
  signal = true; await tab(page, 'home'); await tab(page, 'songs');
  assert.equal(await page.evaluate((q) => document.querySelector(q).hidden, img), false, 'live shows it on the next opening of Songs');
});

test('TS10 a reaction strip left open is closed when the conversation is opened again', { timeout: 60000 }, async () => {
  const { page } = S; await tab(page, 'chat'); await page.tap('.chat-band-row .chat-thread-open'); await page.waitForTimeout(1200);
  await page.locator('#cmsgs .chat-words > div').last().scrollIntoViewIfNeeded(); await page.evaluate(() => { const r = document.querySelector('#cmsgs .chat-line:last-child'); showEmojiPicker(r.getAttribute('data-msg-id')); });
  await tab(page, 'home'); await tab(page, 'chat'); await page.tap('.chat-band-row .chat-thread-open'); await page.waitForTimeout(600);
  assert.equal(await page.locator('[id^="emoji-picker-"]').count(), 0);
});

test('TS11 an alert or link that opens a tab in the moment after a tap is where the app stays', { timeout: 30000 }, async () => {
  const { page } = S; await tab(page, 'songs');
  // (shortcut: both by code, in one moment)
  await page.evaluate(() => { _ootTabTap('pay', document.getElementById('tb-pay')); go('chat', document.getElementById('tb-chat')); }); await page.waitForTimeout(900);
  assert.deepEqual(await page.evaluate(() => [document.querySelector('.sc.on').id, Array.from(document.querySelectorAll('#tabs .tb.on')).map((x) => x.id).join()]), ['sc-chat', 'tb-chat']);
});

test('TS12 Songs scrolled while its rows are still arriving: the list stays where the finger left it, and every song comes', { timeout: 120000 }, async () => {
  const { page } = S, cdp = await S.ctx.newCDPSession(page);
  await page.goto(server.origin + '/?accounts=1'); await J.homeShows(page, BAND); await page.waitForFunction((n) => library.length >= n, BIG.songs, { timeout: 60000 }); await page.waitForTimeout(1500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 12 });
  await page.evaluate(() => { window.__top = []; const f = () => { const l = document.getElementById('library-list'), b = [l, document.getElementById('sc-songs')].find((x) => x.scrollTop > 0); if (b && document.getElementById('sc-songs').classList.contains('on')) { const y = b.getBoundingClientRect().top + 4, c = Array.from(l.children).find((x) => x.getBoundingClientRect().bottom > y); __top.push([Math.round(b.scrollTop), c && c.querySelector('.song-card-title') && c.querySelector('.song-card-title').textContent, l.children.length, !!l._whole, Math.round(l.scrollHeight)]); } requestAnimationFrame(f); }; f(); });
  await page.tap('#tb-songs'); await page.waitForSelector('#library-list .song-lib-card');
  const m = (y, type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] });
  await m(700, 'touchStart'); for (let y = 660; y >= 380; y -= 40) await m(y, 'touchMove'); await m(380, 'touchMove'); await new Promise((f) => setTimeout(f, 250)); await m(0, 'touchEnd');
  await page.waitForFunction(() => document.getElementById('library-list')._whole, null, { timeout: 60000 }); await page.waitForTimeout(1500); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const top = await page.evaluate(() => __top), early = top.filter((x) => !x[3]), end = top[top.length - 1];
  console.log('scrolled while rows were arriving: ' + early.length + ' frames, from ' + (early[0] || [])[2] + ' rows; ends at ' + end.slice(0, 3).join(', '));
  assert.ok(early.length > 0, 'it was scrolled before all the rows were there'); assert.ok(end[0] > 100, 'it did scroll');
  for (let i = 1; i < top.length; i++) assert.ok(top[i][0] >= top[i - 1][0] - 1, 'it never jumps back: ' + JSON.stringify(top.slice(i - 1, i + 1)));
  assert.equal(end[2], await page.evaluate(() => library.length)); const t = await page.evaluate(() => Array.from(document.querySelectorAll('#library-list .song-card-title')).map((e) => e.textContent)); assert.deepEqual(t, [...t].sort((a, b) => a.localeCompare(b)));
});

test('TS13 a tap or a key in the moment after a tab is tapped comes after that tab: a menu stays, nothing opens over the wrong tab, nothing out of sight is pressed', { timeout: 240000 }, async () => {
  const { page } = S, cdp = await S.ctx.newCDPSession(page), at = async (q) => { const b = await page.locator(q).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const tap = (p) => { cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); return cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const watch = () => page.evaluate(() => { window.__seen = []; const g = window.__go = window.__go || window.go; window.go = function (id) { __seen.push('opens ' + id); return g.apply(this, arguments); };
    if (!window.__ob) { window.__ob = new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains('oot-action-backdrop')) __seen.push('menu ' + n.id); }))); __ob.observe(document.body, { childList: true }); window.addEventListener('click', (e) => { if (e.isTrusted && !e.target.closest('#tabs')) __seen.push('pressed ' + (e.target.closest('[id]') || {}).id); }); } });
  const busy = () => page.evaluate(() => { const r = window.__raf = window.__raf || window.requestAnimationFrame; window.requestAnimationFrame = () => 0; setTimeout(() => { window.requestAnimationFrame = r; }, 900); });
  const now = () => page.evaluate(() => ({ tab: document.querySelector('.sc.on').id, rows: document.querySelectorAll('#home-menu-popup .songs-sheet-btn').length, other: document.querySelectorAll('.oot-action-backdrop:not(#home-menu-popup)').length, seen: __seen.slice() })), out = {};
  const reset = async () => { await page.evaluate(() => { _ootCloseAllPopMenus(); document.activeElement && document.activeElement.blur(); document.getElementById('tb-home').click(); }); await page.waitForSelector('#sc-home.on'); await page.waitForTimeout(700); };
  for (const again of ['', ' after a reload']) {
    if (again) { await page.reload(); await J.homeShows(page, BAND); await page.waitForTimeout(3500); } await reset(); await watch();
    const home = await at('#tb-home'), cal = await at('#tb-cal'), dots = await at('#home-menu-btn'); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    for (const [name, first] of [['home', home], ['cal', cal]]) { await watch(); await busy(); tap(first); await tap(dots); await page.waitForTimeout(2500); out[name + again] = await now(); await reset(); }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  console.log('TS13 ' + JSON.stringify(out));
  for (const again of ['', ' after a reload']) { const h = out['home' + again], c = out['cal' + again];
    assert.equal(h.tab, 'sc-home'); assert.ok(h.rows > 8, 'Home, then ⋮: the menu is there with its rows' + again); assert.deepEqual(h.seen.filter((x) => !/^pressed/.test(x)), ['opens home', 'menu home-menu-popup'], 'Home first, then its menu' + again);
    assert.equal(c.tab, 'sc-cal'); assert.equal(c.rows + c.other, 0, 'Calendar, then where Home’s ⋮ was: no menu over Calendar' + again); assert.deepEqual(c.seen, ['opens cal'], 'and nothing pressed' + again); }
  // The same tab tapped twice: opened once.
  await reset(); const twice = await at('#tb-cal'); await watch(); await busy(); tap(twice); await tap(twice); await page.waitForTimeout(1500); assert.deepEqual((await now()).seen, ['opens cal'], 'a double tap opens it once');
  // The band's bar, over every tab: its tap is kept, with the tab open.
  await reset(); const bar = await page.locator('#oot-band-bar').boundingBox(); console.log('TS13 band bar ' + JSON.stringify(bar)); if (bar && bar.height > 20) { await watch(); await busy(); tap(twice); await tap({ x: bar.x + bar.width / 2, y: bar.y + bar.height / 2 }); await page.waitForTimeout(1500); const b = await now(); assert.deepEqual([b.seen[0], /^pressed oot-band-bar/.test(b.seen[1])], ['opens cal', true], JSON.stringify(b.seen)); await page.evaluate(() => document.querySelectorAll('.oot-sheet-ov, .oot-action-backdrop').forEach((x) => x.remove())); }
  // A key: the tab first, then the key. The bar over every tab: pressed, and the tab is open.
  await reset(); await page.focus('#tb-cal'); await watch(); await busy(); const keys = page.evaluate(() => new Promise((f) => window.addEventListener('keydown', function k(e) { if (e.key !== 'Escape') return; window.removeEventListener('keydown', k); f(document.querySelector('.sc.on').id); })));
  page.keyboard.press('Enter'); await page.keyboard.press('Escape'); assert.equal(await keys, 'sc-cal', 'the tab is open when the next key comes');
  await reset(); await page.evaluate(() => { const b = document.createElement('button'); b.id = 'zz-shared'; b.style.cssText = 'position:fixed;left:150px;top:300px;width:90px;height:60px;z-index:9'; b.onclick = () => { b.textContent = document.querySelector('.sc.on').id; }; document.body.appendChild(b); });   // (shortcut: a button outside the tabs, added by the test)
  const cal = await at('#tb-cal'), shared = await at('#zz-shared'); await busy(); tap(cal); await tap(shared); await page.waitForTimeout(1200); assert.equal(await page.textContent('#zz-shared'), 'sc-cal', 'a button over every tab is pressed, with the tab open');
  // A scroll begun on the tab before in that moment is given up by the browser, with no click. The next press with no finger before it
  // (a screen reader's or a switch's; here Enter's own press without the key going down) is kept. (Shortcut: the browser is told to cancel the touch.)
  await reset(); await page.evaluate(() => { document.getElementById('zz-shared').textContent = ''; window.__cancels = 0; window.addEventListener('pointercancel', () => __cancels++, true); }); await busy(); await tap(cal); await page.waitForFunction(() => _ootTabWaiting === 'cal', null, { polling: 5, timeout: 2000 });
  const at2 = { x: 200, y: 520 }; cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at2] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: 470 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  assert.equal(await page.evaluate(() => document.querySelector('.sc.on').id), 'sc-cal', 'the scroll opened the tab'); await page.waitForTimeout(1200); assert.ok(await page.evaluate(() => __cancels) > 0, 'the browser gave the touch up'); await page.focus('#zz-shared'); await cdp.send('Input.dispatchKeyEvent', { type: 'char', text: '\r', key: 'Enter' });
  assert.equal(await page.textContent('#zz-shared'), 'sc-cal', 'a press with no finger before it is kept after a scroll'); await page.evaluate(() => document.getElementById('zz-shared').remove());
});

test('TS14 a page opened as an update goes out, with js/oot-app.js still the one before it: every tab opens', { timeout: 120000 }, async () => {
  const { page } = S;   // (shortcut: the file before the update is this one without _ootTabTap, given to the page by the test)
  await page.route('**/js/oot-app.js*', async (r) => { const a = await r.fetch(), t = await a.text(); assert.ok(t.includes('function _ootTabTap(')); await r.fulfill({ response: a, body: t.replace('function _ootTabTap(', 'function _ootTabTapNotYet(') }); });
  try { await page.reload(); await J.homeShows(page, BAND); assert.equal(await page.evaluate(() => typeof window._ootTabTap), 'undefined');
    for (const t of TABS) { await page.tap('#tb-' + t); await page.waitForSelector('#sc-' + t + '.on', { timeout: 8000 }); }
  } finally { await page.unroute('**/js/oot-app.js*'); await page.reload(); await J.homeShows(page, BAND); }
});

// The opening logo has gone first: taking it away has the browser look at the whole page once, as it has since long before (a slow machine measured just then).
test('TS15 after a note, one small change still has the browser look at a few things, not the whole page', { timeout: 120000 }, async () => {
  const { page } = S, cdp = await S.ctx.newCDPSession(page);
  await page.reload(); await page.waitForSelector('#oot-splash', { state: 'detached', timeout: 20000 }); await page.waitForFunction((N) => library.length >= N.songs && contacts.length >= N.contacts, BIG, { timeout: 30000 }); await tab(page, 'songs');   // (or more: TS3 adds one of each)
  const one = async () => { await page.waitForTimeout(1500); const ev = [], on = (e) => ev.push(...e.value); cdp.on('Tracing.dataCollected', on); await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } });
    await page.evaluate(() => new Promise((r) => { const n = document.querySelectorAll('#library-list .song-cover-box')[3]; n.style.backgroundImage = n.style.backgroundImage ? '' : "url('ts15.png')"; n.classList.toggle('has-art'); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))); }));   // as a song's picture arriving
    const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done; cdp.off('Tracing.dataCollected', on); return Math.max(...ev.filter((e) => e.name === 'UpdateLayoutTree').map((e) => e.args.elementCount || 0)); };
  const words = await page.evaluate(() => { const w = window.__forbiddenMarkers; window.__forbiddenMarkers = []; return w; });
  try {
    const before = await one(); await page.evaluate(() => toast('Saved', { tone: 'success' })); await page.waitForFunction(() => document.getElementById('app-toast').style.display === 'none', null, { timeout: 15000, polling: 200 });
    const after = await one(); console.log('elements styled for one change', before, 'after a note', after); assert.ok(before > 0 && after > 0 && before < 200 && after < 200, `${before} before a note, ${after} after`);
  } finally { await page.evaluate((w) => { window.__forbiddenMarkers = w; }, words); }
  // And what the styles did by themselves before, and the note's classes do now, still holds: it keeps clear of a window that opens under it. (Not a proof of the change: the version before passes this part.)
  const place = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => { const b = document.getElementById('app-toast').getBoundingClientRect(); r(b.top < innerHeight / 2 ? 'top' : 'bottom'); })));
  await page.evaluate(() => toast('Saved', { duration: 9000 })); const was = [await place()];
  await page.evaluate(() => { const o = document.createElement('div'); o.className = 'oot-sheet-ov'; o.id = 'ts15'; document.body.appendChild(o); }); was.push(await place()); await page.evaluate(() => document.getElementById('ts15').remove()); was.push(await place());
  await page.evaluate(() => _toastArm(0)); assert.deepEqual(was, ['bottom', 'top', 'bottom']);
});

// WINDOW-HAS: the same wearing off, through another door. Shortcuts: the windows are opened by the app's own functions, closed with Back; the
// signal is cut by the test; the proposals list is shown by the test.
test('TS16 after a gig, a setlist to publish, Invite, no signal and the rest were opened and closed, small changes and Songs are as quick as before', { timeout: 400000 }, async () => {
  const { page } = S, cdp = await S.ctx.newCDPSession(page);
  await page.reload(); await page.waitForSelector('#oot-splash', { state: 'detached', timeout: 20000 }); await page.waitForFunction((N) => library.length >= N.songs && sets.length >= N.sets && events.length > 20, BIG, { timeout: 30000 }); await page.evaluate(() => { window._ootLater && _ootLater(); window.__forbiddenMarkers = []; });
  const styled = async (f) => { const ev = [], on = (e) => ev.push(...e.value); cdp.on('Tracing.dataCollected', on); await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } }); await f(); const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done; cdp.off('Tracing.dataCollected', on); return ev.filter((e) => e.name === 'UpdateLayoutTree').map((e) => e.args.elementCount || 0); };
  // Opening Songs, and then one small change in it. Before any window: the least of three (something else can be arriving during one). After each
  // window: its first opening, as it comes, so a slowdown that lasts one tab change counts too.
  const look = async () => {
    const open = (await styled(async () => { await tab(page, 'songs'); await page.waitForTimeout(600); })).reduce((a, b) => a + b, 0);
    const one = Math.max(0, ...await styled(() => page.evaluate(() => new Promise((r) => { const n = document.querySelectorAll('#library-list .song-cover-box')[3]; n.style.backgroundImage = n.style.backgroundImage ? '' : "url('ts16.png')"; n.classList.toggle('has-art'); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))); })))); return { one, open }; };
  const gig = 'events.filter((e) => e.type === "gig").sort((a, b) => a.date < b.date ? 1 : -1)[0]', shown = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].some((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0), sel);
  const doors = [['the gig page', `_r366OpenGigReadOnly(${gig})`, '#gig-detail-modal.on'], ['editing a gig', `_r366OpenGigEdit(${gig})`, '#gig-detail-modal.on'], ['changing a gig', `_ootOpenGigChange(${gig})`, '#oot-gc'], ['the Tonight page', `_ootOpenShow(String((${gig}).id))`, '#oot-show'], ['publishing a setlist', '_ootOpenPublish(sets[0])', '#oot-pub'],
    ['Invite', '_ootOpenInviteSheet()', '#oot-invite'], ['Help', 'OOT_HELP.open()', '#oot-help'], ['Gig mode', '_ootOpenStageMode(sets[0])', '#oot-stagemode'], ['a rehearsal', '_ootRehOpenForm(null)', '#reh-sheet'], ['no signal', '', '#oot-offline-note'], ['the proposals', '', '#proposals-list']];
  // The Calendar once first: it writes where its pills go on the page itself, and the tab change after that has one wider pass (CAL-PLACES-PASS).
  await tab(page, 'cal'); await page.waitForTimeout(700);
  const firsts = []; for (let i = 0; i < 3; i++) { await tab(page, 'songs'); await page.waitForTimeout(700); await tab(page, 'home'); await page.waitForTimeout(400); firsts.push(await look()); }
  const fresh = { one: Math.min(...firsts.map((x) => x.one)), open: Math.min(...firsts.map((x) => x.open)) }, wrong = [], seen = []; assert.ok(fresh.one > 0 && fresh.one < 200 && fresh.open > 0 && fresh.open < 1500, 'before any window: ' + JSON.stringify(fresh));
  for (const [what, js, sel] of doors) { await tab(page, what === 'the proposals' ? 'cal' : 'home');
    if (what === 'no signal') { await S.ctx.setOffline(true); await page.waitForSelector(sel, { timeout: 5000 }); await S.ctx.setOffline(false); await page.waitForSelector(sel, { state: 'detached', timeout: 15000 }); await page.waitForTimeout(1500); }
    else if (what === 'the proposals') { await page.evaluate(() => { document.getElementById('proposals-list').style.display = 'block'; _ootRehOpenForm(null); }); await page.waitForTimeout(400); assert.ok(await shown('#reh-sheet')); await page.evaluate(() => { _ootRehCloseSheet(); document.getElementById('proposals-list').style.display = 'none'; }); assert.equal(await page.evaluate(() => document.getElementById('sc-cal').classList.contains('reh-over')), false, 'the Calendar forgets the sheet'); await page.waitForTimeout(500); }
    else { await page.evaluate((j) => { (0, eval)(j); }, js); await page.waitForTimeout(900); assert.ok(await shown(sel), what + ' opened'); for (let b = 0; b < 4 && await page.evaluate(() => _ootBackLevels() > 0); b++) { await page.evaluate(() => history.back()); await page.waitForTimeout(500); } assert.equal(await shown(sel), false, what + ' closed'); }
    // The proposals move the Calendar's pills, so that one known pass (about 980) may come once: then the next opening has to be an ordinary one.
    const props = what === 'the proposals', check = (now, more) => { seen.push(what + ' ' + now.one + '/' + now.open); if (!(now.one > 0 && now.one < 200 && now.open > 0 && now.open < fresh.open * 1.5 + more)) wrong.push(what + ': a small change ' + now.one + ' (was ' + fresh.one + '), opening Songs ' + now.open + ' (was ' + fresh.open + ')'); };
    check(await look(), props ? 1000 : 0); if (props) { await tab(page, 'home'); await page.waitForTimeout(500); check(await look(), 0); } }
  await page.evaluate(() => { window.__forbiddenMarkers = []; }); console.log('# TS16 before ' + fresh.one + '/' + fresh.open + '; ' + seen.join(', ')); assert.deepEqual(wrong, []);
});
