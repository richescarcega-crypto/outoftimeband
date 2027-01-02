// DB-CRASH: the database library dies on a page. The app must notice, reconnect by itself, finish the save without
// doubling it, keep typed words, and say plainly what happened (js/oot-db-guard.js).
//
// SHORTCUT a person can't take: kill() makes the crash happen, by throwing the library's own error inside its own work
// queue (the same place, message and after-effects as the real one: every later save on that page fails). DBG1 uses no
// kill: it causes the real crash, by stopping and restarting a refused read, and shows it happens without the guard.
// Accounts, bands and joining go through the app's own screens. Local emulators and made-up people only.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, shot, assertCleanRun, expectDbCrash, pageErrors, blockedHosts } from './app-page.mjs';
import { journeys, homeMenuItem, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });
beforeEach(async () => { await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); });

/** A phone whose crash is meant (the helper fails any other test that has one). Counts its page loads. */
async function phone(label) {
  expectDbCrash(label);
  // Every sign-up screen shown, across reloads: the shared helper taps Agree by itself, which would hide a second question.
  const s = await J.phone(label, [], () => { const t = setInterval(() => { const o = document.getElementById('oot-onboard'); if (!o) return; clearInterval(t);
    const note = () => { const a = JSON.parse(sessionStorage.getItem('__screens') || '[]'), n = o.style.display === 'none' ? 'none' : o.getAttribute('data-onb'); if (a[a.length - 1] !== n) { a.push(n); sessionStorage.setItem('__screens', JSON.stringify(a)); } };
    note(); new MutationObserver(note).observe(o, { attributes: true, attributeFilter: ['data-onb', 'style'] }); }, 5); });
  s.screens = () => s.page.evaluate(() => JSON.parse(sessionStorage.getItem('__screens') || '[]'));
  s.loads = 0; s.page.on('load', () => { s.loads++; });
  return s;
}
const KILL = "db._delegate._queue.enqueueAndForget(() => Promise.reject(new Error('FIRESTORE (10.7.1) INTERNAL ASSERTION FAILED: Unexpected state')));";
const kill = (page, then = '') => page.evaluate(KILL + then);
const reloaded = async (s, was) => { const t = Date.now(); while (s.loads <= was) { if (Date.now() - t > 15000) throw new Error('the app did not reconnect by itself'); await s.page.waitForTimeout(50); } };
const say = async (page, text) => { await page.fill('#cin', text); await page.click('#send-btn'); };
const seesInChat = (page, text) => page.waitForFunction((x) => document.getElementById('cmsgs').innerText.includes(x), text, { timeout: 15000 });
// Pictures only, in both themes (the light one is switched with body.classList; nothing is asserted from it).
/** The opening logo is over the page for up to 6 seconds after a load. */
const splashGone = (page) => page.waitForSelector('#oot-splash', { state: 'detached', timeout: 15000 });
const both = async (page, name) => { await splashGone(page); for (const t of ['dark', 'light']) { await page.evaluate((l) => document.body.classList.toggle('light', l), t === 'light'); await page.waitForTimeout(300); await shot(page, name + '-' + t); } await page.evaluate(() => document.body.classList.remove('light')); };
const bandId = async () => Object.keys(await listDocs(testEnv, 'bands'))[0];

// 30 refused reads, each stopped and started again before the refusal arrives (what a quick screen or band change does).
// The gaps are timed from how long a refusal takes on this machine just now, so a busy one is tested as hard as an idle one.
const race = (page) => page.evaluate(async () => {
  const nap = (ms) => new Promise((r) => setTimeout(r, ms)), id = Math.random().toString(36).slice(2);
  const listen = (i, no) => db.collection('bands/not-my-band-' + id + i + '/events').onSnapshot(() => {}, no || (() => {}));
  const t0 = performance.now(); await new Promise((r) => listen('t', r)); const trip = Math.max(4, performance.now() - t0);
  for (let i = 0; i < 30; i++) { let off = listen(i); await nap(Math.random() * trip); off(); off = listen(i); await nap(Math.random() * trip * 1.5); off(); off = listen(i); await nap(trip * 3); off(); }
  await nap(300);
});
/** The words said after the reload; when they are others, why the guard asked. */
const toastLike = (p, re) => waitForToast(p, (t) => re.test(t.text), 25000).catch(async (e) => { throw new Error(e.message + ' because: ' + await p.evaluate(() => OOT_DB_GUARD.asked)); });
/** Starts the band, then waits until nothing tapped is still being done: a crash in the first 3 seconds after asks them to check. */
const startBand = async (s, ...a) => { await J.startBand(s, ...a); await s.page.waitForTimeout(3200); };
test('DBG1 the real trigger: a refused read stopped and started again kills the library without the guard, and not with it', async () => {
  const phoneOn = async (label, name, email, band) => {
    const s = await phone(label); s.died = false;
    s.page.on('console', (m) => { if (/INTERNAL ASSERTION/.test(m.text())) s.died = true; });
    await startBand(s, name, email, band);
    return s;
  };
  // First with the guard left out: how many rounds until it dies.
  let rounds = 0;
  server.useBuild({ files: { '/js/oot-db-guard.js': '' } });
  try {
    const c = await phoneOn('DBG1-without', 'Sam Reed', 'sam.dbg1@example.test', 'Copper Moon Band');
    while (!c.died && rounds < 6) { rounds++; await race(c.page).catch(() => {}); }
    assert.equal(c.died, true, 'the page without the guard did crash');
    await c.ctx.close();
  } finally { server.useBuild(null); }
  // Then with it, for longer.
  const s = await phoneOn('DBG1-guarded', 'Pat Lane', 'pat.dbg1@example.test', BAND), loads = s.loads;
  for (let i = 0; i < rounds + 2; i++) await race(s.page);
  assert.equal(s.died, false, 'the library never crashed');
  assert.equal(s.loads, loads, 'so the app had no need to reconnect');
  await J.openBandChat(s.page); await say(s.page, 'Still here'); await seesInChat(s.page, 'Still here');
  await s.page.waitForFunction(() => OOT_DB_GUARD._stats().pending === 0);   // the server has it
  await s.ctx.close();
});

test('DBG2 Create my band, with the library dead before the tap, at the tap, and just after it: one band each time, opened, no message to act on', async () => {
  for (const [when, email] of [['before', 'a'], ['tap', 'b'], ['after', 'c']]) {
    await testEnv.clearFirestore();
    const s = await phone('DBG2-' + when), p = s.page;
    await p.goto(J.appUrl());
    await J.waitOnb(p, 'welcome'); await p.click('#oot-onboard .onb-go-create');
    await J.waitOnb(p, 'create-account'); await J.createAccount(p, 'Pat Lane', email + '.dbg2@example.test');
    await J.waitOnb(p, 'create-band');
    await p.fill('#oot-onboard .onb-band-name', BAND); await p.fill('#oot-onboard .onb-my-name', 'Patty Lane');
    const was = s.loads;
    if (when === 'before') {
      await kill(p); await reloaded(s, was);
      await J.waitOnb(p, 'create-band');
      assert.equal(await p.inputValue('#oot-onboard .onb-band-name'), BAND, 'the band name typed is still there');
      assert.equal(await p.inputValue('#oot-onboard .onb-my-name'), 'Patty Lane');
      await p.click('#oot-onboard .onb-create-band');
    } else if (when === 'tap') {
      await kill(p, "document.querySelector('#oot-onboard .onb-create-band').click();");
      await reloaded(s, was);
    } else {
      // Dead once the band is on its way but not yet answered (the network is held so there is a moment between).
      await p.evaluate(() => { const real = firebase.firestore.WriteBatch.prototype.commit; firebase.firestore.WriteBatch.prototype.commit = function () { db.disableNetwork(); const r = real.apply(this, arguments); setTimeout(() => { window.__sent = 1; }, 300); return r; }; });
      await p.click('#oot-onboard .onb-create-band');
      await p.waitForFunction(() => window.__sent === 1);
      await kill(p); await reloaded(s, was);
    }
    await J.waitOnb(p, 'none', 25000);
    await J.homeShows(p, BAND);
    assert.equal(Object.keys(await listDocs(testEnv, 'bands')).length, 1, when + ': one band, never two');
    assert.equal(s.loads, was + 1, when + ': it reconnected once');
    await s.ctx.close();
  }
});

test('DBG3 a message sent just as the library dies arrives once on the bandmate\'s phone; an idle phone that dies gets new messages again', async () => {
  const pat = await phone('DBG3-pat'), sam = await phone('DBG3-sam');
  await startBand(pat, 'Pat Lane', 'pat.dbg3@example.test', BAND);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Reed', 'sam.dbg3@example.test', BAND);
  await J.openBandChat(sam.page); await J.openBandChat(pat.page);
  await say(pat.page, 'Soundcheck at five'); await seesInChat(sam.page, 'Soundcheck at five');
  // Pat's library dies as Send is tapped, on a quick page and on a slow one (Chrome runs it six times slower).
  const cdp = await pat.ctx.newCDPSession(pat.page); let was;
  for (const [text, slow] of [['Bring the spare amp', 1], ['Bring the long cable', 6]]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
    was = pat.loads;
    await pat.page.fill('#cin', text);
    await kill(pat.page, "document.getElementById('send-btn').click();");
    await reloaded(pat, was);
    await toastLike(pat.page, /^Reconnected\. Your last change is saved\.$/);
    // "Saved" is only said when it is: the server has it at that moment, once.
    const msgs = Object.values(await listDocs(testEnv, 'bands/' + await bandId() + '/messages')).filter((m) => JSON.stringify(m).includes(text));
    assert.equal(msgs.length, 1, text + ': sent once, not twice');
    await seesInChat(sam.page, text);
    await pat.page.waitForSelector('#sc-chat.on');   // back on the tab they were on
    assert.equal(pat.loads, was + 1); await pat.page.waitForSelector('#cin', { state: 'visible' });
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  // Sam's phone is only looking at the calendar when its library dies: it comes back alone, and hears from Pat again.
  await J.openTab(sam.page, 'cal', '#sc-cal');
  await sam.page.waitForTimeout(3200);   // just looking: nothing they tapped is still being done
  was = sam.loads; await kill(sam.page); await reloaded(sam, was);
  await waitForToast(sam.page, (t) => /^Reconnected\.$/.test(t.text), 20000);
  await sam.page.waitForSelector('#sc-cal.on');
  await J.openBandChat(pat.page); await say(pat.page, 'Doors at seven');
  await J.openBandChat(sam.page); await seesInChat(sam.page, 'Doors at seven');
  await pat.ctx.close(); await sam.ctx.close();
});

test('DBG4 never under someone typing: a plain notice waits, their words stay, and after Reconnect they are shown to copy; a Save finishes itself', async () => {
  const s = await phone('DBG4-pat'), p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg4@example.test', BAND);
  const editMe = async () => {
    await J.openTab(p, 'band', '#band-roster-menu-btn');
    await p.locator('#ml [data-mid]', { hasText: 'Pat Lane' }).first().locator('.oot-pop-kebab').click();
    await p.click('.cal-ev-menu .mbr-edit'); await p.waitForSelector('#oot-mbr-edit .me-inst');
  };
  await editMe();
  await p.locator('#oot-mbr-edit .me-inst').pressSequentially('Pedal steel');
  let was = s.loads;
  await kill(p);
  await p.waitForSelector('#oot-dbg button');
  await p.waitForTimeout(2500);
  assert.equal(s.loads, was, 'it did not reload under the typing');
  assert.equal(await p.inputValue('#oot-mbr-edit .me-inst'), 'Pedal steel');
  assert.match(await p.innerText('#oot-dbg'), /^The app has stopped saving\. Reconnect to carry on\. What you typed is kept\.\s*Reconnect$/);
  await both(p, 'dbg4-notice');
  await p.click('#oot-dbg button'); await reloaded(s, was);
  await p.waitForSelector('#oot-kept .kp-row', { timeout: 20000 });
  const seen = await p.locator('#oot-kept .kp-row span').boundingBox();
  assert.ok(seen && seen.width > 60 && seen.height > 10 && seen.height < 60, 'the words can be read, on a line: ' + JSON.stringify(seen));
  assert.match(await p.innerText('#oot-kept'), /What you typed[\s\S]*Instrument\s*Pedal steel/);
  await p.waitForSelector('#sc-band.on');
  await both(p, 'dbg4-what-you-typed');
  await p.click('#oot-kept .kp-row button');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'Pedal steel');
  await p.click('#oot-kept .kp-close');
  // Again, but this time they tap Save: that is finished for them, and nothing is left to copy.
  await editMe();
  await p.locator('#oot-mbr-edit .me-inst').pressSequentially('Pedal steel');
  was = s.loads; await kill(p); await p.waitForSelector('#oot-dbg button');
  await p.click('#oot-mbr-edit .me-save'); await reloaded(s, was);
  await toastLike(p, /Reconnected\. Please check your last change\./);
  assert.equal(Object.values(await listDocs(testEnv, 'bands/' + await bandId() + '/members'))[0].inst, 'Pedal steel');
  assert.equal(await p.locator('#oot-kept').count(), 0);
  await s.ctx.close();
});

test('DBG6 the library dies as the account is made (what the server test hit): the person still lands on Create my band, their name kept, and gets one band', async () => {
  for (const [ms, email] of [[0, 'a'], [150, 'b'], [400, 'c']]) {
    await testEnv.clearFirestore();
    const s = await phone('DBG6-' + ms), p = s.page;
    await p.goto(J.appUrl());
    await J.waitOnb(p, 'welcome'); await p.click('#oot-onboard .onb-go-create'); await J.waitOnb(p, 'create-account');
    // A slow answer to "set the account's name" is still on its way when the library dies: the reload must wait for it.
    await p.route(/accounts:update/, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
    await p.evaluate(`(() => { const off = firebase.auth().onAuthStateChanged((u) => { if (u) { setTimeout(off, 0); setTimeout(() => { ${KILL} }, ${ms}); } }); })()`);
    const was = s.loads;
    await J.createAccount(p, 'Pat Lane', email + '.dbg6@example.test');
    await reloaded(s, was);
    await J.waitOnb(p, 'create-band');
    assert.equal(await p.inputValue('#oot-onboard .onb-my-name'), 'Pat Lane', 'the name given at sign-up is on the account');
    await p.fill('#oot-onboard .onb-band-name', BAND); await p.click('#oot-onboard .onb-create-band');
    await J.waitOnb(p, 'none'); await J.homeShows(p, BAND);
    assert.equal(Object.keys(await listDocs(testEnv, 'bands')).length, 1, 'one band');
    assert.ok(Object.values(await listDocs(testEnv, 'users'))[0].termsV, 'their agreement to the terms is stored');
    assert.doesNotMatch((await s.screens()).join(), /terms/, 'and never asked for twice');
    await p.waitForTimeout(1500);
    assert.equal(await p.locator('#oot-kept').count(), 0, 'their name and email are not shown back as unsaved');
    assert.equal(s.loads, was + 1);
    await s.ctx.close();
  }
});

test('DBG7 dying again after every reload: it stops after three, says so, keeps the message through all of them, and sends it once when things work again', async () => {
  expectDbCrash('DBG7-pat');
  // SHORTCUT: while localStorage has 'kill', every load of the page kills the library as soon as the person is signed in.
  const s = await J.phone('DBG7-pat', [], `(() => { if (!localStorage.getItem('kill')) return; const t = setInterval(() => { try { if (!firebase.auth().currentUser || !window.db) return; clearInterval(t); ${KILL} } catch (e) {} }, 5); })()`);
  s.loads = 0; s.page.on('load', () => { s.loads++; });
  const p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg7@example.test', BAND);
  await J.openBandChat(p);
  await p.fill('#cin', 'Van leaves at noon');
  const was = s.loads;
  await kill(p, "localStorage.setItem('kill', '1'); document.getElementById('send-btn').click();");
  await p.waitForFunction(() => /Try again/.test((document.getElementById('oot-dbg') || {}).innerText || ''), null, { timeout: 60000 });
  const stopped = s.loads;
  assert.equal(stopped, was + 3, 'three tries, then it stops');
  assert.match(await p.innerText('#oot-dbg'), /^The app still can't save\. Your last change isn't saved yet\. Check your signal, then try again\.\s*Try again$/);
  await p.waitForTimeout(6000);
  assert.equal(s.loads, stopped, 'no more by itself');
  await both(p, 'dbg7-stopped');
  await p.evaluate(() => localStorage.removeItem('kill'));
  await p.click('#oot-dbg button'); await reloaded(s, stopped);
  await toastLike(p, /^Reconnected\. Your last change is saved\.$/);
  const msgs = Object.values(await listDocs(testEnv, 'bands/' + await bandId() + '/messages')).filter((m) => /Van leaves/.test(JSON.stringify(m)));
  assert.equal(msgs.length, 1, 'the message survived four reloads and was sent once');
  await s.ctx.close();
});

test('DBG8 Stage mode is never interrupted, even with a save waiting; closing it reconnects and finishes the save', async () => {
  const s = await phone('DBG8-pat'), p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg8@example.test', BAND);
  await J.openBandChat(p);   // the conversation the message below is for
  await J.openTab(p, 'songs', '#library-list');
  for (const t of ['Harbor Lights', 'Northbound Train']) {
    await p.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
    await p.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
    await p.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
    await p.fill('#si-title-edit', t); await p.fill('#si-artist-edit', 'Mira Holt'); await p.click('#si-save-btn');
    await p.waitForFunction((x) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(x)), t);
  }
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', 'Pier Set'); await p.click('#r636-create-save');
  await p.click('#r639-empty-add-songs'); await p.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['Harbor Lights', 'Northbound Train']) await p.locator('#picker-list > div', { hasText: t }).first().click();
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 2);
  await p.click('.setlist-edit-x-r886');
  const card = p.locator('#sll .slc', { hasText: 'Pier Set' }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await p.waitForTimeout(3200);   // the setlist save is done with: a crash right after one asks them to check it
  await p.locator('#sc-sets .sl-stage-go').first().click(); await p.waitForSelector('#oot-stagemode');
  const was = s.loads;
  // SHORTCUT: a chat message sent from under Stage mode (page.evaluate), so a save is waiting while the song is up.
  await kill(p, "document.getElementById('cin').value = 'Two more songs'; document.getElementById('send-btn').click();");
  await p.waitForTimeout(5000);
  assert.ok(await p.evaluate(() => OOT_DB_GUARD._stats().pending) > 0, 'a save is waiting');
  assert.equal(s.loads, was, 'no reload in Stage mode');
  assert.equal(await p.locator('#oot-dbg').count(), 0, 'and no notice over the song');
  await p.click('#oot-stagemode .sm-fwd');
  assert.match(await p.innerText('#oot-stagemode'), /Northbound Train/, 'the setlist still turns');
  await p.click('#oot-stagemode .sm-x');
  await reloaded(s, was);
  await toastLike(p, /^Reconnected\. Your last change is saved\.$/);
  assert.equal(Object.values(await listDocs(testEnv, 'bands/' + await bandId() + '/messages')).filter((m) => /Two more songs/.test(JSON.stringify(m))).length, 1);
  await s.ctx.close();
});

test('DBG9 no signal: with the app kept on the phone it opens again offline and the save goes when the signal is back; without that copy it waits instead of showing an error page', async () => {
  // SHORTCUT: "no signal" is Playwright's setOffline. The app's service worker runs without the push part.
  expectDbCrash('DBG9-kept');
  const s = await J.phone('DBG9-kept', [], null, { serviceWorkers: 'allow' }), p = s.page;
  s.loads = 0; p.on('load', () => { s.loads++; });
  await startBand(s, 'Pat Lane', 'pat.dbg9@example.test', BAND);
  await p.reload(); await J.homeShows(p, BAND);
  await p.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 20000 });
  await J.openBandChat(p);
  await s.ctx.setOffline(true);
  await say(p, 'Running ten late'); await p.waitForTimeout(500);
  let was = s.loads; await kill(p); await reloaded(s, was);
  await J.homeShows(p, BAND);
  await p.waitForFunction(() => OOT_DB_GUARD._stats().dead === false);
  await s.ctx.setOffline(false);
  await waitForToast(p, (t) => /Reconnected\. Your last change is saved\./.test(t.text), 40000);
  assert.equal(Object.values(await listDocs(testEnv, 'bands/' + await bandId() + '/messages')).filter((m) => /ten late/.test(JSON.stringify(m))).length, 1);
  await s.ctx.close();

  const c = await phone('DBG9-nocopy');   // the helper's usual phone: no service worker
  await startBand(c, 'Sam Reed', 'sam.dbg9@example.test', 'Copper Moon Band');
  await c.ctx.setOffline(true);
  was = c.loads; await kill(c.page);
  await c.page.waitForFunction(() => /It reconnects when your signal is back\. Keep it open\./.test((document.getElementById('oot-dbg') || {}).innerText || ''), null, { timeout: 15000 });
  await c.page.waitForTimeout(5000);
  assert.equal(c.loads, was, 'no reload into an error page');
  assert.match(await c.page.innerText('#sc-home .hero-tagline'), /Copper Moon Band/, 'what was on screen is still there');
  await c.ctx.setOffline(false);
  await reloaded(c, was); await J.homeShows(c.page, 'Copper Moon Band');
  await c.ctx.close();
});

test('DBG10 two tabs of the app: one dying reloads only itself; both dying reload once each', async () => {
  const s = await phone('DBG10-pat');
  await startBand(s, 'Pat Lane', 'pat.dbg10@example.test', BAND);
  const two = { page: await s.ctx.newPage(), loads: 0 };
  two.page.on('load', () => { two.loads++; });
  await two.page.goto(J.appUrl()); await J.homeShows(two.page, BAND);
  let a = s.loads, b = two.loads;
  await kill(s.page); await reloaded(s, a); await J.homeShows(s.page, BAND); await s.page.waitForTimeout(4000);
  assert.deepEqual([s.loads, two.loads], [a + 1, b], 'only the one that died');
  a = s.loads; b = two.loads;
  await Promise.all([kill(s.page), kill(two.page)]);
  await Promise.all([reloaded(s, a), reloaded(two, b)]);
  await J.homeShows(s.page, BAND); await J.homeShows(two.page, BAND); await s.page.waitForTimeout(5000);
  assert.deepEqual([s.loads, two.loads], [a + 1, b + 1], 'once each, and neither sets the other off');
  await J.openBandChat(s.page); await J.openBandChat(two.page);
  await say(s.page, 'From tab one'); await seesInChat(two.page, 'From tab one');
  await s.ctx.close();
});

test('DBG12 taking something away is finished too: a reaction taken back is gone; pay taken off a player is gone, and the person is asked to check it', async () => {
  const s = await phone('DBG12-pat'), p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg12@example.test', BAND);
  const b = await bandId();
  await J.openBandChat(p); await say(p, 'Hello all'); await seesInChat(p, 'Hello all');
  await p.waitForFunction(() => OOT_DB_GUARD._stats().pending === 0);
  const mid = Object.keys(await listDocs(testEnv, 'bands/' + b + '/messages'))[0];
  // SHORTCUT: the picker's own function (toggleReaction) and the gig form's own save (a direct write of its terms) are called, not tapped.
  await p.evaluate((m) => toggleReaction(m, '🔥'), mid);
  await p.waitForFunction(() => OOT_DB_GUARD._stats().pending === 0);
  assert.match(JSON.stringify(await listDocs(testEnv, 'bands/' + b + '/reactions')), /🔥/);
  // SHORTCUT: this one's error carries the stack a real one had (the control run, Jan 1), so what is noted about it can be checked.
  let was = s.loads; await p.evaluate(KILL.replace("new Error('", "Object.assign(new Error('").replace("state'))", "state'), { stack: 'Error: FIRESTORE (10.7.1) INTERNAL ASSERTION FAILED: Unexpected state\\n    at Pr (http://x/firebase-firestore-compat.js:1:59590)\\n    at Ud.su (http://x/firebase-firestore-compat.js:1:291725)' }))") + "toggleReaction('" + mid + "', '🔥');"); await reloaded(s, was);
  await toastLike(p, /^Reconnected\. Your last change is saved\.$/);
  assert.doesNotMatch(JSON.stringify(await listDocs(testEnv, 'bands/' + b + '/reactions')), /🔥/, 'taken back');
  const kept = await p.evaluate(() => localStorage.getItem(OOT_ERROR_LOG.KEY) || '');
  assert.match(kept, /Database library stopped; the app reconnected at 19za<693h/, 'where in the library it failed is noted, and not: ' + kept);
  await J.addGig(p, { months: 1, day: 14, name: 'Pier Night', venue: 'The Anchor' });
  const id = Object.keys(await listDocs(testEnv, 'bands/' + b + '/events'))[0], terms = "db.doc('bands/" + b + "/gigTerms/" + id + "').set({ terms: OOT_PAY_TERMS.normalize({ fee: 'flat', cents: 50000, own: ";
  await p.evaluate(terms + '{ pat: 20000, sam: 10000 } }) })');
  was = s.loads; await kill(p, terms + '{ pat: 20000 } }) }); void 0;'); await reloaded(s, was);
  await toastLike(p, /^Reconnected\. Please check (your last change|the gig you just saved)\.$/);   // the players' own lines are a second step it can't see; the gig is named when it was saved in the last 3 seconds
  assert.deepEqual(Object.values(await listDocs(testEnv, 'bands/' + b + '/gigTerms'))[0].terms.own, { pat: 20000 });
  await s.ctx.close();
});

test('DBG13 storage refused: it never reloads by itself, says the change can\'t be kept, and Reconnect still works', async () => {
  expectDbCrash('DBG13-pat');
  // SHORTCUT: while localStorage has 'full' this tab's own storage refuses writes, as a full or blocked one does; 'kill' as in DBG7.
  const s = await J.phone('DBG13-pat', [], `(() => { const r = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (this === sessionStorage && localStorage.getItem('full')) throw new DOMException('full', 'QuotaExceededError'); return r.call(this, k, v); };
    if (!localStorage.getItem('kill')) return; const t = setInterval(() => { try { if (!firebase.auth().currentUser || !window.db) return; clearInterval(t); ${KILL} } catch (e) {} }, 5); })()`);
  s.loads = 0; s.page.on('load', () => { s.loads++; });
  const p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg13@example.test', BAND);
  await J.openBandChat(p); await p.fill('#cin', 'Load in at six');
  const was = s.loads;
  await kill(p, "localStorage.setItem('full', '1'); localStorage.setItem('kill', '1'); document.getElementById('send-btn').click();");
  await p.waitForFunction(() => /can't be kept/.test((document.getElementById('oot-dbg') || {}).innerText || ''), null, { timeout: 15000 });
  assert.match(await p.innerText('#oot-dbg'), /^The app has stopped saving\. Your last change isn't saved and can't be kept: copy it before you reconnect\.\s*Reconnect$/);
  await p.waitForTimeout(10000);
  assert.equal(s.loads, was, 'no reload by itself');
  await p.evaluate(() => { localStorage.removeItem('kill'); });
  await p.click('#oot-dbg button'); await reloaded(s, was); await J.homeShows(p, BAND);
  await p.waitForTimeout(3000);
  assert.equal(s.loads, was + 1);
  await s.ctx.close();
});

test('DBG14 writing in chat: it asks first, and after Reconnect the same conversation is open with the words in the box', async () => {
  const s = await phone('DBG14-pat'), p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg14@example.test', BAND);
  await J.openBandChat(p); await p.click('#cin');
  await p.locator('#cin').pressSequentially('Can everyone get to', { delay: 30 });
  await p.waitForTimeout(3200);
  const was = s.loads; await kill(p);
  await p.waitForSelector('#oot-dbg button');
  await p.locator('#cin').pressSequentially(' the pier', { delay: 30 });
  await p.waitForTimeout(3000);
  assert.equal(s.loads, was, 'not under the typing');
  await p.click('#oot-dbg button'); await reloaded(s, was);
  await toastLike(p, /^Reconnected\.$/);
  await p.waitForSelector('#chat-thread-screen', { state: 'visible' });
  assert.equal(await p.inputValue('#cin'), 'Can everyone get to the pier');
  assert.equal(await p.locator('#oot-kept').count(), 0, 'and not shown a second time');
  await s.ctx.close();
});

test('DBG15 a form with words in it is never closed by a save that isn\'t those words: the app\'s own records, or another change', async () => {
  const s = await phone('DBG15-pat'), p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg15@example.test', BAND);
  await J.openTab(p, 'cal', '#sc-cal .dc'); await J.toMonth(p, 1);
  await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: /^14$/ }) }).first().click(); await p.waitForSelector('#evm.on');
  await p.locator('#evm button', { hasText: 'Show, performance' }).click(); await p.waitForSelector('#gd-name');
  await p.fill('#gd-name', 'Pier Night'); await p.fill('#gd-notes', 'Bring the small PA');
  await p.locator('#gig-detail-modal #gd-body button:visible', { hasText: 'On hold' }).first().click();   // the last thing done is a tap, not typing
  const was = s.loads; await kill(p);
  // SHORTCUT: the beta's usage record and another save are sent by calling them, as the app does by itself.
  await p.evaluate(() => { _ootBetaRun.uid = firebase.auth().currentUser.uid; _ootBetaRun.band = 'x'; _ootBetaSend({ k: 'a', n: 1, id: 'a-1', ct: 1, sc: 'home' }); });
  assert.equal(await p.evaluate(() => OOT_DB_GUARD._stats().pending), 0, 'a usage record is not the person\'s save');
  await p.evaluate(() => { db.doc('users/' + firebase.auth().currentUser.uid).set({ x: 1 }, { merge: true }); });
  await p.waitForSelector('#oot-dbg button'); await p.waitForTimeout(4000);
  assert.equal(s.loads, was); assert.equal(await p.inputValue('#gd-name'), 'Pier Night');
  await s.ctx.close();
});

test('DBG16 no longer sharing a personal event: if the library dies at Save, bandmates still stop seeing the busy time', async () => {
  const s = await phone('DBG16-pat'), p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg16@example.test', BAND);
  const b = await bandId(), busy = async () => Object.keys(await listDocs(testEnv, 'bands/' + b + '/busy')).length;
  // SHORTCUT: the sheet is opened by its own function; filling it, the ticks and Save are the person's.
  const open = (id) => p.evaluate((x) => _ootOpenPersonalSheet('2027-02-14', x ? _ootPersonal.find((e) => e.id === x) : null), id);
  await open(); await p.fill('#oot-personal .ps-title', 'Dentist'); await p.check('#oot-personal .ps-band'); await p.click('#oot-personal .ps-save');
  await toastLike(p, /^Saved/); assert.equal(await busy(), 1);
  const uid = await p.evaluate(() => firebase.auth().currentUser.uid), id = Object.keys(await listDocs(testEnv, 'users/' + uid + '/personal'))[0];
  await open(id); await p.uncheck('#oot-personal .ps-band');
  const was = s.loads; await kill(p, "document.querySelector('#oot-personal .ps-save').click();"); await reloaded(s, was);
  await toastLike(p, /^Reconnected\. Your last change is saved\.$/);
  assert.equal(await busy(), 0, 'the busy time is gone from the band');
  assert.deepEqual((await listDocs(testEnv, 'users/' + uid + '/personal'))[id].shareWith, []);
  // and Delete, the same way
  await open(id); await p.check('#oot-personal .ps-band'); await p.click('#oot-personal .ps-save'); await p.waitForFunction(() => !document.getElementById('oot-personal')); assert.equal(await busy(), 1);
  await open(id); await p.click('#oot-personal .ps-delete'); await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  const then = s.loads; await kill(p, "document.getElementById('app-confirm-ok').click();"); await reloaded(s, then);
  await toastLike(p, /^Reconnected\. Your last change is saved\.$/);
  assert.equal(await busy(), 0); assert.deepEqual(await listDocs(testEnv, 'users/' + uid + '/personal'), {});
  await s.ctx.close();
});

/** Opens the app (or an invitation) and fills in Create your account up to the button. */
async function signUpForm(p, url) {
  await p.goto(url || J.appUrl());
  await J.waitOnb(p, url ? 'invite' : 'welcome'); await p.click('#oot-onboard .onb-go-create'); await J.waitOnb(p, 'create-account');
}
// SHORTCUT: the app's own "store the agreement" is wrapped, so the library dies exactly there.
const AT_TERMS = { dead: `const real = OOT_LEGAL.record; OOT_LEGAL.record = function () { ${KILL} return real.apply(this, arguments); };`,
  sent: `const real = OOT_LEGAL.record; OOT_LEGAL.record = function () { db.disableNetwork(); const r = real.apply(this, arguments); setTimeout(() => { ${KILL} }, 300); return r; };` };

test('DBG17 the library dies while the agreement is being stored: it is stored, never asked for twice, and one tap makes the band', async () => {
  for (const when of ['dead', 'sent']) {
    await testEnv.clearFirestore();
    const s = await phone('DBG17-' + when), p = s.page;
    await signUpForm(p); await p.evaluate(AT_TERMS[when]);
    const was = s.loads;
    await J.createAccount(p, 'Pat Lane', when + '.dbg17@example.test'); await reloaded(s, was);
    await p.waitForFunction(() => document.getElementById('oot-onboard').getAttribute('data-onb') === 'create-band', null, { timeout: 15000 });
    assert.doesNotMatch((await s.screens()).join(), /terms/, when + ': not asked to agree again');
    assert.equal(await p.inputValue('#oot-onboard .onb-my-name'), 'Pat Lane');
    await p.fill('#oot-onboard .onb-band-name', BAND); await p.click('#oot-onboard .onb-create-band');
    await J.waitOnb(p, 'none'); await J.homeShows(p, BAND);
    assert.ok(Object.values(await listDocs(testEnv, 'users'))[0].termsV, when + ': the agreement is on the server');
    assert.equal(Object.keys(await listDocs(testEnv, 'bands')).length, 1);
    assert.equal(s.loads, was + 1);
    await s.ctx.close();
  }
});

test('DBG18 the library dies at each step of an invitation: as it opens, while the agreement is stored, at Join band, and with the join on its way: they end up in the band under the name they typed', async () => {
  const pat = await phone('DBG18-pat');
  await startBand(pat, 'Pat Lane', 'pat.dbg18@example.test', BAND);
  const b = await bandId();
  for (const when of ['open', 'terms', 'tap', 'sent']) {
    const link = await J.inviteLink(pat.page);
    const s = await phone('DBG18-' + when), p = s.page;
    await signUpForm(p, link);
    let was = s.loads;
    if (when === 'open') { await kill(p); await reloaded(s, was); await J.waitOnb(p, 'invite'); await p.click('#oot-onboard .onb-go-create'); await J.waitOnb(p, 'create-account'); was = s.loads; }
    if (when === 'terms') await p.evaluate(AT_TERMS.dead);
    await J.createAccount(p, 'Sam Cole', when + '.dbg18@example.test');
    if (when === 'terms') await reloaded(s, was);
    await p.waitForFunction(() => document.getElementById('oot-onboard').getAttribute('data-onb') === 'join', null, { timeout: 15000 });
    await p.fill('#oot-onboard .onb-my-name', 'Sammy ' + when);
    was = s.loads;
    if (when === 'tap') await kill(p, "document.querySelector('#oot-onboard .onb-join').click();");
    else {
      // SHORTCUT: the network is held, so there is a moment between sending the join and its answer (as in DBG2).
      if (when === 'sent') await p.evaluate(() => { const real = firebase.firestore.WriteBatch.prototype.commit; firebase.firestore.WriteBatch.prototype.commit = function () { db.disableNetwork(); const r = real.apply(this, arguments); setTimeout(() => { window.__sent = 1; }, 300); return r; }; });
      await p.click('#oot-onboard .onb-join');
      if (when === 'sent') { await p.waitForFunction(() => window.__sent === 1); await kill(p); }
    }
    if (when === 'tap' || when === 'sent') await reloaded(s, was);
    await J.waitOnb(p, 'none', 25000); await J.homeShows(p, BAND);
    await waitForToast(p, (t) => t.text === 'You joined ' + BAND + '.', 15000);
    const uid = await p.evaluate(() => firebase.auth().currentUser.uid);
    const m = (await listDocs(testEnv, 'bands/' + b + '/memberships'))[uid];
    assert.equal(m.status, 'active'); assert.equal(m.displayName, 'Sammy ' + when);
    assert.ok((await listDocs(testEnv, 'users'))[uid].termsV, when + ': the agreement is stored');
    assert.doesNotMatch((await s.screens()).join(), /terms|create-band/, when + ': no second question, and never sent to make a band');
    assert.equal(await p.locator('#oot-kept').count(), 0, 'nothing to type again');
    await s.ctx.close();
  }
  assert.equal(Object.keys(await listDocs(testEnv, 'bands')).length, 1);
  // Someone who already has a band of their own lands in the one they were invited to.
  const link = await J.inviteLink(pat.page), lee = await phone('DBG18-lee');
  await startBand(lee, 'Lee Park', 'lee.dbg18@example.test', 'Copper Moon Band');
  await lee.page.goto(link); await J.waitOnb(lee.page, 'join');
  const was = lee.loads; await kill(lee.page, "document.querySelector('#oot-onboard .onb-join').click();"); await reloaded(lee, was);
  await J.waitOnb(lee.page, 'none', 25000); await J.homeShows(lee.page, BAND);
  await waitForToast(lee.page, (t) => t.text === 'You joined ' + BAND + '.', 15000);
  assert.equal(Object.keys(await listDocs(testEnv, 'bands')).length, 2);
  await lee.ctx.close(); await pat.ctx.close();
});

test('DBG19 no crash, but the server doesn\'t answer as the agreement is stored: Create account doesn\'t hang, and the agreement is stored when it does', async () => {
  const s = await phone('DBG19-pat'), p = s.page;
  await signUpForm(p);
  // SHORTCUT: the database's network is switched off and on by its own functions, as a signal that comes and goes.
  await p.evaluate(() => { const real = OOT_LEGAL.record; OOT_LEGAL.record = function () { db.disableNetwork(); return real.apply(this, arguments); }; });
  await J.createAccount(p, 'Pat Lane', 'pat.dbg19@example.test');
  await p.waitForFunction(() => document.getElementById('oot-onboard').getAttribute('data-onb') === 'create-band', null, { timeout: 15000 });
  // Going on isn't the same as agreed: with nothing on the server yet, this phone hasn't noted it, and another phone is asked.
  assert.deepEqual(await listDocs(testEnv, 'users'), {});
  assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter((k) => /^oot_terms_ok/.test(k))), []);
  const other = await J.phone('DBG19-other'), q = other.page;
  await q.goto(J.appUrl()); await J.waitOnb(q, 'welcome'); await q.click('#oot-onboard .onb-go-signin'); await J.waitOnb(q, 'sign-in');
  await q.fill('#oot-onboard .onb-email', 'pat.dbg19@example.test'); await q.fill('#oot-onboard .onb-password', PW); await q.click('#oot-onboard .onb-submit');
  await J.waitOnb(q, 'terms'); await other.ctx.close();
  await p.evaluate(() => db.enableNetwork());
  await p.waitForFunction(() => Object.keys(localStorage).some((k) => /^oot_terms_ok/.test(k)), null, { timeout: 15000 });   // noted once the server has it
  await p.fill('#oot-onboard .onb-band-name', BAND); await p.click('#oot-onboard .onb-create-band');
  await J.waitOnb(p, 'none'); await J.homeShows(p, BAND);
  assert.ok(Object.values(await listDocs(testEnv, 'users'))[0].termsV);
  assert.doesNotMatch((await s.screens()).join(), /terms/);
  assert.equal(s.loads, 1);
  await s.ctx.close();
});

test('DBG20 a real crash, not a made one: with only the prevention taken out, the app notices it on a page nobody is touching, reconnects, and works', async () => {
  const src = fs.readFileSync(new URL('../../js/oot-db-guard.js', import.meta.url), 'utf8'), hold = 'patchListen(fs.DocumentReference.prototype); patchListen(fs.Query.prototype);';
  assert.ok(src.includes(hold));
  server.useBuild({ files: { '/js/oot-db-guard.js': src.replace(hold, '') } });
  try {
    const s = await phone('DBG20-pat'), p = s.page; let real = '';
    p.on('console', (m) => { if (!real && /INTERNAL ASSERTION/.test(m.text())) real = m.text(); });
    await startBand(s, 'Pat Lane', 'pat.dbg20@example.test', BAND);
    const was = s.loads;
    for (let i = 0; i < 8 && s.loads === was; i++) await race(p).catch(() => {});   // SHORTCUT: the refused reads are started and stopped by the test
    await reloaded(s, was);
    assert.match(real, /Unexpected state/, 'the library itself crashed');
    await J.homeShows(p, BAND);
    await p.waitForFunction(() => /reconnected.* at [0-9a-z]+</.test(localStorage.getItem(OOT_ERROR_LOG.KEY) || ''), null, { timeout: 15000 });
    await J.openBandChat(p); await say(p, 'Back again'); await seesInChat(p, 'Back again');
    await p.waitForFunction(() => OOT_DB_GUARD._stats().pending === 0);
    await s.ctx.close();
  } finally { server.useBuild(null); }
});

// SHORTCUT: the library dies just after the page's nth look-up following the next tap (read; once: counted from when the phone keeps that mark), and the place it died is kept.
const killAtRead = (page, n = 1, once = '') => page.evaluate(([K, nth, from]) => {
  let left = nth; sessionStorage.removeItem('__killed');
  for (const X of [firebase.firestore.DocumentReference.prototype, firebase.firestore.Query.prototype]) { const real = X.get; X.get = function () { const r = real.apply(this, arguments); if ((!from || localStorage.getItem(from)) && --left === 0) { sessionStorage.setItem('__killed', this.path || 'list'); eval(K); } return r; }; }
}, [KILL, n, once]);
/** It reconnects by itself, or (a window is open) offers Reconnect, and the person taps it. */
const reconnects = async (s, was) => { const t = Date.now(); while (s.loads <= was) { if (Date.now() - t > 20000) throw new Error('it never reconnected'); await s.page.locator('#oot-dbg button').click({ timeout: 200 }).catch(() => {}); } };

test('DBG21 removing a bandmate, a new role, handing over and deleting the band look something up first: the library dies during that look-up, nothing changed, and the person is asked to check; done again, it works', async () => {
  const pat = await phone('DBG21-pat'), p = pat.page;
  await startBand(pat, 'Pat Lane', 'pat.dbg21@example.test', BAND);
  const sam = await J.phone('DBG21-sam');
  await J.join(sam, await J.inviteLink(p), 'Sam Reed', 'sam.dbg21@example.test', BAND); await sam.ctx.close();
  const b = await bandId(), members = async () => Object.values(await listDocs(testEnv, 'bands/' + b + '/memberships')).map((m) => m.role + ' ' + m.status).sort().join(', ');
  const mateMenu = async () => { await J.openTab(p, 'band', '#band-roster-menu-btn'); await p.locator('#ml [data-mid]', { hasText: 'Sam Reed' }).first().locator('.oot-pop-kebab').click(); };
  const roles = async () => { await mateMenu(); await p.locator('.cal-ev-menu button', { hasText: 'Change role' }).click(); await p.waitForSelector('#oot-roles .roles-set'); };
  const handOver = async () => { await roles(); await p.click('#oot-roles .roles-handover'); await p.click('#oot-handover .ho-pick'); await p.waitForSelector('#app-confirm-ok', { state: 'visible' }); };
  const dies = async (what, n, tap) => {
    const before = await members(), was = pat.loads;
    await p.waitForTimeout(3200);   // what was tapped before is done with
    await killAtRead(p, n); await tap(); await reconnects(pat, was);
    await toastLike(p, /^Reconnected\. Please check your last change\.$/).catch((e) => { throw new Error(what + ' ' + n + ': ' + e.message); });
    assert.match(await p.evaluate(() => sessionStorage.getItem('__killed')), /^bands\//, what + ': it died during a look-up');
    assert.match(await p.evaluate(() => OOT_DB_GUARD.asked), /^read /, what);
    assert.equal(await members(), before, what + ': nothing had changed');
    await p.locator('#oot-kept .kp-close').click({ timeout: 1000 }).catch(() => {});
  };
  // Remove: as the band is opened for it, and as Sam's own record is looked up.
  for (const n of [1, 2]) { await mateMenu(); await p.click('.cal-ev-menu .mbr-remove'); await p.waitForSelector('#app-confirm-ok', { state: 'visible' }); await dies('remove', n, () => p.click('#app-confirm-ok')); }
  for (const n of [1, 2]) { await roles(); await dies('role', n, () => p.locator('#oot-roles .roles-row', { hasText: 'Sam Reed' }).locator('[data-role="admin"]').click()); }
  await roles(); await p.locator('#oot-roles .roles-row', { hasText: 'Sam Reed' }).locator('[data-role="admin"]').click();
  await waitForToast(p, (t) => t.text === 'Role updated'); assert.equal(await members(), 'admin active, owner active');
  await handOver(); await dies('hand over', 2, () => p.click('#app-confirm-ok'));
  // Delete band: Privacy & data, its name typed.
  await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuItem(p, 'Privacy')).click();
  await p.waitForSelector('#privacy-modal .ol-owner'); await p.locator('#privacy-modal .ol-owner button', { hasText: 'Delete band' }).click();
  await p.fill('#oot-close-band .cb-name', BAND);
  await dies('delete band', 2, () => p.click('#oot-close-band .cb-go'));
  assert.equal((await listDocs(testEnv, 'bands'))[b].closedAt, undefined);
  await pat.ctx.close();
});

test('DBG22 only looking: the library dies as a gig just opened is being read, or as a tab is tapped on a dead page, and nobody is asked to check anything', async () => {
  const s = await phone('DBG22-pat'), p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg22@example.test', BAND);
  await J.addGig(p, { months: 1, day: 14, name: 'Pier Night', venue: 'The Anchor' });
  await J.closeOverlays(p); await p.waitForTimeout(3200);
  const day = p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: /^14$/ }) }).first();
  let was = s.loads; await killAtRead(p); await day.click();
  await p.locator('#cal-drawer', { hasText: 'Pier Night' }).first().waitFor({ timeout: 3000 }).catch(() => {});
  if (!(await p.evaluate(() => sessionStorage.getItem('__killed')))) await p.locator('#cal-drawer button:visible', { hasText: /Details|Open|Pier Night/ }).first().click();
  await reconnects(s, was);
  await toastLike(p, /^Reconnected\.$/);
  assert.ok(await p.evaluate(() => sessionStorage.getItem('__killed')), 'it did die during a look-up');
  await p.waitForTimeout(3200);
  was = s.loads; await kill(p, "document.getElementById('tb-band').click();"); await reconnects(s, was);
  await toastLike(p, /^Reconnected\.$/);
  await s.ctx.close();
});

test('DBG23 a new gig with its booking contact, saved as the library dies: all of it is there, the contact too, and they are asked to check the gig by name', async () => {
  const s = await phone('DBG23-pat'), p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg23@example.test', BAND);
  const b = await bandId();
  await J.openTab(p, 'cal', '#sc-cal .dc'); await J.toMonth(p, 1);
  await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: /^14$/ }) }).first().click(); await p.waitForSelector('#evm.on');
  await p.locator('#evm button', { hasText: 'Show, performance' }).click(); await p.waitForSelector('#gd-name');
  await p.fill('#gd-name', 'Pier Night'); await p.fill('#gd-venue', 'The Anchor'); await p.fill('#gd-contact', 'Lou 555-0100');
  const was = s.loads; await kill(p, "document.querySelector('#gig-detail-modal #gd-body button.sb').click();"); await reloaded(s, was);
  await toastLike(p, /^Reconnected\. Please check the gig you just saved\.$/);
  const one = async (n) => { const d = Object.values(await listDocs(testEnv, 'bands/' + b + '/' + n)); assert.equal(d.length, 1, n); return d[0]; };
  assert.equal((await one('events')).title, 'Pier Night');
  const det = await one('gigdetails'); assert.equal(det.venue, 'The Anchor'); assert.equal(det.contact, '', 'the contact is never on the band\'s copy');
  assert.equal((await one('gigPrivate')).contact, 'Lou 555-0100');
  await s.ctx.close();
});

test('DBG24 agreed on this phone but it never got saved: asked once more, and told why, not that the Terms are new', async () => {
  const s = await phone('DBG24-pat'), p = s.page;
  await signUpForm(p);
  await p.evaluate(() => { OOT_LEGAL.record = () => new Promise(() => {}); });   // SHORTCUT: the save is lost for good
  await J.createAccount(p, 'Pat Lane', 'pat.dbg24@example.test'); await J.waitOnb(p, 'create-band');
  await p.reload(); await J.waitOnb(p, 'terms');
  const card = await p.innerText('#oot-onboard');
  assert.match(card, /You agreed on this phone, but it wasn't saved\. Please agree once more to keep using the app\./);
  assert.doesNotMatch(card, /added Terms/);
  await both(p, 'dbg24-terms-again');
  await p.click('#oot-onboard .onb-terms-agree'); await J.waitOnb(p, 'create-band');
  assert.ok(Object.values(await listDocs(testEnv, 'users'))[0].termsV);
  await s.ctx.close();
});

// SHORTCUT: the other way the library dies, seen online Jan 1: the error is thrown before its work queue can note it. From then
// on the queue does nothing, yet no later call says so.
const QUIET_KILL = "db._delegate._queue.enqueueAndForget(() => { throw new Error('FIRESTORE (10.7.1) INTERNAL ASSERTION FAILED: Unexpected state'); });";

test('DBG25 the library dies without noting it itself: the page doesn\'t freeze, and the app reconnects, at sign-up from an invitation and on a page nobody is touching', async () => {
  const s = await phone('DBG25-pat'), sam = await phone('DBG25-sam'), p = sam.page; let noted = 0;
  p.on('console', (m) => { if (/INTERNAL UNHANDLED/.test(m.text())) noted++; });
  await startBand(s, 'Pat Lane', 'pat.dbg25@example.test', BAND);
  const link = await J.inviteLink(s.page);
  await p.addInitScript(() => { window.addEventListener('unhandledrejection', () => { sessionStorage.setItem('__errors', Number(sessionStorage.getItem('__errors') || 0) + 1); }); });
  await signUpForm(p, link);
  await p.evaluate(`(() => { const off = firebase.auth().onAuthStateChanged((u) => { if (u) { setTimeout(off, 0); setTimeout(() => { ${QUIET_KILL} }, 35); } }); })()`);
  let was = sam.loads;
  await J.createAccount(p, 'Sam Reed', 'sam.dbg25@example.test');
  await reloaded(sam, was); await J.waitOnb(p, 'join');
  const errors = await p.evaluate(() => Number(sessionStorage.getItem('__errors')));
  assert.ok(errors > 0 && errors < 50, 'the page was not kept busy by its own errors: ' + errors);
  assert.doesNotMatch((await sam.screens()).join(), /terms/, 'not asked to agree twice');
  await p.click('#oot-onboard .onb-join'); await J.waitOnb(p, 'none'); await J.homeShows(p, BAND);
  await p.waitForTimeout(3200);
  was = sam.loads; await p.evaluate(QUIET_KILL); await reloaded(sam, was);
  await toastLike(p, /^Reconnected\.$/);
  await J.openBandChat(p); await say(p, 'In the band now'); await J.openBandChat(s.page); await seesInChat(s.page, 'In the band now');
  assert.equal(sam.loads, was + 1); assert.equal(noted, 0, 'it was the kind the library does not note');
  await s.ctx.close(); await sam.ctx.close();
});

test('DBG26 the app open twice on one phone: the copy left in the background comes back, reconnects once, keeps a message sent at that moment, and the two never set each other off', async () => {
  const s = await phone('DBG26-pat'), one = s.page;
  // SHORTCUT: a page put to sleep is one whose timers stop (a phone does that to a page left in the background). They run on waking.
  await s.ctx.addInitScript(() => {
    const real = window.setTimeout, every = window.setInterval, held = []; let asleep = false;
    const wrap = (f) => (typeof f !== 'function' ? f : function (...a) { if (asleep) held.push(() => f.apply(this, a)); else f.apply(this, a); });
    window.setTimeout = (f, ms, ...a) => real(wrap(f), ms, ...a); window.setInterval = (f, ms, ...a) => every(wrap(f), ms, ...a);
    window.__sleep = (on) => { asleep = on; if (!on) { document.dispatchEvent(new Event('visibilitychange')); held.splice(0).forEach((f) => real(f, 0)); } };
  });
  await startBand(s, 'Pat Lane', 'pat.dbg26@example.test', BAND);
  const sam = await phone('DBG26-sam'); await J.join(sam, await J.inviteLink(one), 'Sam Reed', 'sam.dbg26@example.test', BAND); await J.openBandChat(sam.page);   // a bandmate, on a phone of their own
  await J.openBandChat(one);
  // DBG11 lets this page's "exclusive access" errors through, so what matters is shown here: after them, each copy's saves reach Sam.
  const TAKEN = /^Failed to obtain exclusive access to the persistence layer\./, lost = { one: 0, two: 0 }; one.on('pageerror', (e) => { if (TAKEN.test(e.message)) lost.one++; });
  const freeze = (on, page = one) => page.evaluate((x) => window.__sleep(x), on);
  // A page's hold on the phone's saved copy runs out 5 seconds after it last renewed it. The sleep above stops its timers but not the network, as a real
  // phone would, and each thing that arrives renews the hold: a fixed wait failed once online. So wait until the hold itself is old (SHORTCUT: read from the phone's storage).
  const holdAge = (page) => page.evaluate(async () => { let age = Infinity; for (const d of await indexedDB.databases()) { if (!/^firestore/.test(d.name)) continue;
    const db = await new Promise((r, j) => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
    const o = await new Promise((r, j) => { const q = db.transaction('owner').objectStore('owner').getAll(); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); }); db.close();
    for (const x of o) age = Math.min(age, Date.now() - x.leaseTimestampMs); } return age; });
  const holdGone = async (page) => { const t = Date.now(); while (await holdAge(page) < 6000) { if (Date.now() - t > 60000) throw new Error('the sleeping page never let go of the saved copy'); await new Promise((r) => setTimeout(r, 250)); } };
  await one.fill('#cin', 'From the first one');
  await freeze(true); await holdGone(one);
  const two = { page: await s.ctx.newPage(), loads: 0 }; two.page.on('load', () => { two.loads++; }); two.page.on('pageerror', (e) => { if (TAKEN.test(e.message)) lost.two++; });
  await two.page.goto(J.appUrl()); await J.homeShows(two.page, BAND);
  assert.equal(await two.page.evaluate(() => OOT_OFFLINE._state.persist), 'on', 'the second one has the phone\'s saved copy now');
  let a = s.loads; const b = two.loads;
  // They go back to the first one: the phone puts the second to sleep. The signal is weak (SHORTCUT: the page takes 6 seconds to come), so by the
  // time the first has reconnected, the second's hold has run out too. If the first took the saved copy back, the second would have to reconnect next.
  let slow = 0; const weak = async (route) => { if (route.request().resourceType() === 'document' && !slow++) { await new Promise((r) => setTimeout(r, 6000)); await holdGone(two.page); } await route.fallback(); };
  await one.route('**/*', weak); await freeze(true, two.page);
  await one.evaluate(() => { document.getElementById('send-btn').click(); window.__sleep(false); });   // the first thing they do as it wakes
  await reloaded(s, a); assert.equal(slow, 1, 'its page came slowly');   // `weak` stays on and lets everything else by: taken off while a request passes through it, Playwright answers that one twice
  await toastLike(one, /^Reconnected\. Your last change is saved\.$/);
  assert.ok(lost.one > 0, 'the first one did lose the saved copy');
  await seesInChat(sam.page, 'From the first one');
  // Straight over to the second: it carries on, no reconnect there.
  await one.waitForTimeout(3000); await freeze(true); await freeze(false, two.page); await two.page.waitForTimeout(6000); assert.equal(two.loads, b, 'the second did not have to reconnect because the first had'); await freeze(false);
  await J.openBandChat(two.page); await seesInChat(two.page, 'From the first one');
  const count = async (x) => Object.values(await listDocs(testEnv, 'bands/' + await bandId() + '/messages')).filter((m) => JSON.stringify(m).includes(x)).length;
  await one.waitForTimeout(9000);   // two rounds of the library's own check of who has the copy
  assert.deepEqual([s.loads, two.loads], [a + 1, b], 'one reconnect, and the other copy never noticed');
  await J.openBandChat(one); let errs = lost.one; await say(one, 'Back on the first'); await seesInChat(sam.page, 'Back on the first'); await seesInChat(two.page, 'Back on the first');
  await say(sam.page, 'Sam to both'); await seesInChat(one, 'Sam to both'); await seesInChat(two.page, 'Sam to both'); assert.equal(lost.one, errs, 'no more of them once it reconnected');
  await say(two.page, 'And the second'); await seesInChat(one, 'And the second');
  // Nobody touching it: put away and brought back again, it has nothing to lose.
  a = s.loads; await freeze(true); await new Promise((r) => setTimeout(r, 6500)); await freeze(false); await one.waitForTimeout(5000);
  assert.deepEqual([s.loads, two.loads], [a, b]);
  // The other way round: the second is put away, the first is opened afresh and has the saved copy again. The second reconnects once too.
  await freeze(true, two.page); await holdGone(two.page);
  await one.reload(); await J.homeShows(one, BAND); assert.equal(await one.evaluate(() => OOT_OFFLINE._state.persist), 'on'); a = s.loads;
  await freeze(false, two.page); await reloaded(two, b);
  await one.waitForTimeout(9000);
  assert.deepEqual([s.loads, two.loads], [a, b + 1], 'once, and it goes no further');
  await J.openBandChat(two.page); await J.openBandChat(one); assert.ok(lost.two > 0, 'this time the second one lost it'); errs = lost.two;
  await say(two.page, 'Still both here'); await seesInChat(sam.page, 'Still both here'); await seesInChat(one, 'Still both here'); assert.equal(lost.two, errs);
  for (const x of ['From the first one', 'Back on the first', 'Sam to both', 'And the second', 'Still both here']) assert.equal(await count(x), 1, x + ': once');
  await s.ctx.close(); await sam.ctx.close();
});

test('DBG27 Delete my account, with the library dead at each look-up: they are told the account isn\'t deleted yet, and finishing it there deletes it', { timeout: 600000 }, async () => {
  const pat = await phone('DBG27-pat'), s = await phone('DBG27-sam'), p = s.page;
  await startBand(pat, 'Pat Lane', 'pat.dbg27@example.test', BAND);
  await J.join(s, await J.inviteLink(pat.page), 'Sam Reed', 'sam.dbg27@example.test', BAND);
  const b = await bandId(), uid = await p.evaluate(() => firebase.auth().currentUser.uid);
  await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuItem(p, 'Privacy')).click();
  await p.click('#privacy-modal .oot-delacct .ol-btn');
  const title = () => p.innerText('#app-confirm-title');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' }); assert.equal(await title(), 'Delete your account?');
  const at = []; let gone = false;
  for (let n = 1; !gone && n < 30; n++) {
    await p.click('#app-confirm-ok'); await p.waitForSelector('#oot-del-reauth .ra-pw', { state: 'visible' });
    await p.fill('#oot-del-reauth .ra-pw', PW);
    const was = s.loads; await killAtRead(p, n, '__pw_ok');
    // Counted from the moment the password is accepted, which is when the deletion starts.
    await p.evaluate(() => { localStorage.removeItem('__pw_ok'); const u = firebase.auth().currentUser, real = u.reauthenticateWithCredential; u.reauthenticateWithCredential = function () { return real.apply(u, arguments).then((r) => { localStorage.setItem('__pw_ok', '1'); return r; }); }; });
    await p.click('#oot-del-reauth .ra-go');
    await reconnects(s, was);
    await p.waitForFunction(() => { const o = document.getElementById('oot-onboard'), c = document.getElementById('app-confirm'); return (c && getComputedStyle(c).display !== 'none') || (!sessionStorage.getItem('oot_db_resume') && o && o.getAttribute('data-onb') === 'welcome'); }, null, { timeout: 30000 }).catch(async (e) => { throw new Error('never told the account is still there: ' + e.message + ' round ' + n + ' ' + await p.evaluate(() => JSON.stringify([sessionStorage.getItem('__killed'), localStorage.getItem('oot_account_deleting'), document.getElementById('oot-onboard').getAttribute('data-onb'), document.getElementById('oot-onboard').style.display, OOT_DB_GUARD._stats(), window.__toasts]))); });
    gone = !(await p.isVisible('#app-confirm-ok'));
    if (gone) break;
    at.push(await p.evaluate(() => sessionStorage.getItem('__killed')));
    assert.equal(await title(), 'Your account isn\u2019t deleted yet', 'after ' + at.at(-1));
    assert.match(await p.innerText('#app-confirm-message'), /Delete it again to finish\./);
    if (n === 1) { await both(p, 'dbg27-not-deleted-yet'); }
    // This tab's count of reconnects starts again (SHORTCUT): a person wouldn't meet this many in five minutes.
    await p.evaluate(() => sessionStorage.removeItem('oot_db_reloads'));
  }
  console.error('# DBG27 died at: ' + at.join(', '));
  assert.ok(at.some((x) => /^bands\//.test(x)) && at.some((x) => /^users\/|^beta/.test(x)), 'before and after they had left the band: ' + at.join(', '));
  assert.ok(gone, 'it was finished in the end');
  await toastLike(p, /^Your account is deleted\./);
  assert.notEqual((await listDocs(testEnv, 'bands/' + b + '/memberships'))[uid].status, 'active');
  assert.equal((await listDocs(testEnv, 'users'))[uid], undefined);
  await p.click('#oot-onboard .onb-go-signin'); await p.fill('#oot-onboard .onb-email', 'sam.dbg27@example.test'); await p.fill('#oot-onboard .onb-password', PW); await p.click('#oot-onboard .onb-submit');
  await p.waitForFunction(() => { const e = document.querySelector('#oot-onboard .onb-error'); return e && e.style.display !== 'none' && e.textContent; }, null, { timeout: 15000 });
  await p.waitForTimeout(2000); assert.equal(await p.isVisible('#app-confirm-ok'), false, 'and never asked about again');
  await pat.ctx.close(); await s.ctx.close();
});

test('DBG28 a musician in two bands who tapped nothing: the library dies as the app saves their busy time by itself; it is saved, and they are not asked to check anything', async () => {
  const pat = await phone('DBG28-pat'), sam = await phone('DBG28-sam'), p = pat.page;
  await startBand(pat, 'Pat Lane', 'pat.dbg28@example.test', BAND); const home = await bandId();
  await startBand(sam, 'Sam Reed', 'sam.dbg28@example.test', 'Copper Moon Band');
  await J.addGig(sam.page, { months: 1, day: 9, name: 'Moon Night', venue: 'The Anchor', settime: '8:00 PM' }); await J.closeOverlays(sam.page);
  await J.join(pat, await J.inviteLink(sam.page), null, null, 'Copper Moon Band');
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await p.waitForSelector('#oab-ask .oab-yes', { timeout: 20000 }); await p.click('#oab-ask .oab-yes');
  const busy = async () => Object.keys(await listDocs(testEnv, 'bands/' + home + '/busy')).length;
  for (const t = Date.now(); !(await busy()); await p.waitForTimeout(200)) assert.ok(Date.now() - t < 15000, 'the first busy time is shared');
  await p.waitForTimeout(3200);
  // Pat only has the app open. Sam books another gig; Pat's app shares the busy time, and the library dies right then.
  await p.evaluate(`(() => { const real = firebase.firestore.DocumentReference.prototype.set; firebase.firestore.DocumentReference.prototype.set = function () { if (/\\/busy\\//.test(this.path) && !window.__k) { window.__k = 1; ${KILL} } return real.apply(this, arguments); }; })()`);
  const was = pat.loads;
  await J.addGig(sam.page, { months: 1, day: 16, name: 'Moon Night Two', venue: 'The Anchor', settime: '8:00 PM' });
  await reloaded(pat, was);
  await toastLike(p, /^Reconnected/);
  const said = (await p.evaluate(() => window.__toasts.map((t) => t.text))).filter((t) => /^Reconnected/.test(t));
  assert.deepEqual([...new Set(said)], ['Reconnected.'], 'why: ' + await p.evaluate(() => OOT_DB_GUARD.asked));
  for (const t = Date.now(); (await busy()) < 2; await p.waitForTimeout(200)) assert.ok(Date.now() - t < 15000, 'the busy time is saved');
  assert.equal(pat.loads, was + 1);
  await pat.ctx.close(); await sam.ctx.close();
});

test('DBG29 an invitation made, then a message sent within 3 seconds as the library dies: the finished invitation is no reason to doubt the message', async () => {
  const s = await phone('DBG29-pat'), p = s.page;
  await startBand(s, 'Pat Lane', 'pat.dbg29@example.test', BAND);
  const link = await J.inviteLink(p); await J.openBandChat(p); await p.fill('#cin', 'Link is on its way');
  let was = s.loads; await kill(p, "document.getElementById('send-btn').click();"); await reloaded(s, was);
  await toastLike(p, /^Reconnected\. Your last change is saved\.$/);
  assert.equal(Object.keys(await listDocs(testEnv, 'bands/' + await bandId() + '/invites')).length, 1); assert.match(link, /join=/);
  await s.ctx.close();
});

test('DBG11 whole run: no production traffic, no unexpected hosts, no page errors', () => {
  // With no signal (DBG9) the database library itself asks www.google.com for a 1-pixel picture, to see if the phone is online.
  blockedHosts.delete('www.google.com');
  // The thrown errors this file causes on purpose are its own; anything else still fails.
  pageErrors.splice(0, pageErrors.length, ...pageErrors.filter((e) => !/^\[DBG\d[^\]]*\] (Uncaught )?(Error: )?FIRESTORE \(10\.7\.1\) INTERNAL ASSERTION FAILED/.test(e)
    && !/^\[DBG26-pat\] Failed to obtain exclusive access to the persistence layer\./.test(e)));   // DBG26 opens the app twice to cause this one; from any other page it still fails
  assertCleanRun();
});
