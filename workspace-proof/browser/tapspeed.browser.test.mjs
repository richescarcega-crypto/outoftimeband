// Browser tests TAP-SPEED (the bandleader, Dec 31: "tapping in the android app has a bit of a delay… particularly moving
// tab to tab"). A tab change drew the new tab, the whole Contacts list and the look of all seven tabs before anything
// showed; a clock on Home measured the page every 1.5 seconds on every tab. These count work, not time.
// TS1: once each tab has been seen, going round them again draws nothing again, and never the Contacts list.
// TS2: the tapped tab is on screen in the next frame, before it is drawn again; quick taps draw only the last tab.
// TS3: what changed while a tab was hidden is there right after it opens (a song, a contact, Chat's red count); a new
//      contact is drawn once.
// TS4: hidden tabs take no part in styling, and keep their scroll place; Mates' search text and Contacts work as before.
// TS5: the lines on Home ("New here?", the set-up steps) are measured when something changes, never on a clock.
// TS6: the same on a tablet, sideways and upright: each tab with what is beside it (the open song, setlist, conversation,
//      Contacts) is there in the first frame and nothing is drawn again; a conversation in front still counts as read.
// Local emulators, a fictional band.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the band's past and its bandmates are written straight to the local database (big-band.mjs), and so are the changes a
//     bandmate makes in TS3;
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
  await S.page.waitForFunction((N) => library.length === N.songs && contacts.length === N.contacts && sets.length === N.sets && msgs.length >= 100, BIG, { timeout: 30000 });
}, { timeout: 180000 });
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

/** In the page: how many elements each tab was given, the order of taps, frames and draws, and who was measured. */
function count() {
  const C = window.__count = { added: {}, order: [], measured: 0 };
  const rect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () { if (/^oot-(newhere|setup)$/.test(this.id)) C.measured++; return rect.call(this); };
  document.addEventListener('DOMContentLoaded', () => {
    new MutationObserver((ms) => ms.forEach((m) => {
      if (!m.addedNodes.length || !m.target.closest) return;
      const sc = m.target.closest('.sc'), k = m.target.closest('#contacts-list') ? 'contacts-list' : sc ? sc.id : 'other';
      m.addedNodes.forEach((n) => { if (n.nodeType === 1) C.added[k] = (C.added[k] || 0) + 1 + n.querySelectorAll('*').length; });
    })).observe(document.body, { childList: true, subtree: true });
    ['rLib', 'rSets', 'rBand', 'rPay', 'rCal', 'rHome', 'rChatThreads', 'rChat', 'showSongInfo', 'openDayDrawer'].forEach((n) => { const f = window[n]; window[n] = function () { C.order.push(n); return f.apply(this, arguments); }; });
    document.addEventListener('click', (e) => { if (!e.target.closest('#tabs')) return; C.order.push('tap'); requestAnimationFrame(() => C.order.push('frame ' + document.querySelector('.sc.on').id)); }, true);
  });
}
const reset = (page) => page.evaluate(() => { __count.added = {}; __count.order = []; __count.measured = 0; });
const counted = (page) => page.evaluate(() => JSON.parse(JSON.stringify(__count)));
/** Tap a tab, and wait until it is showing and whatever was to be drawn after its first frame has been. */
async function tab(page, id) {
  await page.tap('#tb-' + id);
  await page.waitForSelector('#sc-' + id + '.on');
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => setTimeout(r, 0)), 50))));
}
/** Nothing new from the band's data for a second and a half (the visits themselves are saved a moment later). */
async function quiet(page) {
  let was = -1;
  for (let i = 0; i < 20; i++) { const now = await page.evaluate(() => _ootTabs.rev); if (now === was) return; was = now; await page.waitForTimeout(1500); }
}

test('TS1 going round the tabs again draws nothing again', { timeout: 120000 }, async () => {
  const { page } = S;
  for (const t of TABS) await tab(page, t);
  await page.waitForTimeout(1000); await quiet(page);
  for (const t of TABS) await tab(page, t);   // each kept tab as it is now
  await reset(page);
  for (const t of TABS) await tab(page, t);
  const { added, order } = await counted(page);
  assert.equal(added['contacts-list'] || 0, 0, 'the Contacts list is not drawn');
  assert.deepEqual(order.filter((x) => /^r[A-Z]/.test(x)), [], 'no tab is drawn again: ' + JSON.stringify(added));
  for (const [id, sel, n] of [['songs', '#library-list .song-lib-card', BIG.songs], ['sets', '#sll .slc', 12], ['band', '#ml .mc', 8]]) { await tab(page, id); assert.equal(await page.locator(sel + ':visible').count(), n, id + ' shows everything'); }
});

test('TS2 the tapped tab shows before it is drawn again, and quick taps draw only the last', { timeout: 60000 }, async () => {
  const { page } = S;
  await tab(page, 'home');
  await page.evaluate(() => _ootTabHeard()); await reset(page);   // as after any news from the band
  await tab(page, 'songs');
  let { order } = await counted(page);
  assert.deepEqual(order.slice(0, 3), ['tap', 'frame sc-songs', 'rLib']);
  await page.evaluate(() => _ootTabHeard()); await reset(page);
  await page.evaluate(() => { for (const t of ['sets', 'pay', 'band']) document.getElementById('tb-' + t).click(); });
  await page.waitForTimeout(500);
  ({ order } = await counted(page));
  assert.deepEqual(order.filter((x) => /^r[A-Z]/.test(x)), ['rBand'], 'Setlists and Pay were passed by');
  assert.equal(await page.locator('.sc.on').getAttribute('id'), 'sc-band');
  assert.equal(await page.locator('#tabs .tb.on').count(), 1);
  // A tap inside a tab may have changed a setting: the next tab is drawn again too, once the finger has been still.
  await page.evaluate(() => _ootTabNews()); await tab(page, 'pay'); await reset(page); await tab(page, 'songs');
  assert.deepEqual((await counted(page)).order.slice(0, 2), ['tap', 'frame sc-songs']);
  await page.waitForFunction(() => __count.order.includes('rLib'), null, { timeout: 3000 });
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

test('TS6 a tablet: every tab is whole in its first frame, and nothing is drawn again', { timeout: 180000 }, async () => {
  for (const [w, h] of [[1280, 800], [800, 1280]]) {
    const wide = w > h, T = await J.phone('ts-tab' + w, [], count, { viewport: { width: w, height: h }, screen: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), { page } = T;
    await page.goto(server.origin + '/?accounts=1'); await J.waitOnb(page, 'welcome');
    await page.evaluate(([e, p]) => firebase.auth().signInWithEmailAndPassword(e, p), ['pat.ts@example.test', PW]);   // (shortcut: signed in by code)
    await J.homeShows(page, BAND);
    await page.waitForFunction((N) => library.length >= N.songs && contacts.length >= N.contacts && sets.length === N.sets && msgs.length >= 100, BIG, { timeout: 30000 });
    for (const t of TABS) await tab(page, t);
    await page.waitForTimeout(1000); await quiet(page);
    for (const t of TABS) await tab(page, t);
    await reset(page);
    for (const t of TABS) await tab(page, t);
    const { added, order } = await counted(page);
    assert.deepEqual(order.filter((x) => /^r[A-Z]|^show|^open/.test(x)), [], w + ': no tab is drawn again: ' + JSON.stringify(added));
    assert.equal(added['contacts-list'] || 0, 0, w + ': nor Contacts');
    // Beside each list, what was there before.
    await tab(page, 'songs'); assert.equal(await page.locator('#song-pane #song-info-modal').isVisible().catch(() => false), wide, w + ' the open song');
    await tab(page, 'sets'); assert.ok(await page.locator('#sl-pane .setlist-expanded-panel').isVisible(), w + ' the open setlist');
    await tab(page, 'band'); assert.equal(await page.locator('#contacts-pane').isVisible(), wide, w + ' Contacts');
    await tab(page, 'home');
    // News for the conversation while Chat is hidden: there as it opens, and read once it has been in front for a moment.
    const mid = 'ts6' + w, say = (id, txt) => seed(testEnv, [[`bands/${bandId}/messages/${id}`, { who: 'mate1', to: 'band', txt, time: '8:00 PM', day: 'Wed', notificationId: id, ts: new Date(), seenBy: ['mate1'] }]]);
    await say(mid, 'Parking is behind ' + w);
    await page.waitForFunction((x) => msgs.some((m) => String(m.id) === x) && unreadCounts.band > 0, mid, { timeout: 15000 });
    await tab(page, 'chat');
    assert.ok(await page.locator('#chat-list-screen').isVisible() && await page.locator('#cmsgs').isVisible(), w + ' the list and the conversation');
    assert.match(await page.innerText('#cmsgs'), new RegExp('Parking is behind ' + w));
    await page.waitForFunction(() => !unreadCounts.band, null, { timeout: 5000 });
    // Left and opened again with nothing new: the kept conversation, and the next message is read there too.
    await tab(page, 'home'); await page.waitForTimeout(1500); await tab(page, 'chat'); await page.waitForTimeout(1200);
    await say(mid + 'b', 'See you at ' + w);
    await page.waitForFunction((x) => document.getElementById('cmsgs').innerText.includes(x) && !unreadCounts.band, 'See you at ' + w, { timeout: 8000 });
    await T.ctx.close();
  }
});
