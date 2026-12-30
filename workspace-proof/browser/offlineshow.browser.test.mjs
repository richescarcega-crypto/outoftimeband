// OFFLINE-SHOW (SHOW-1, COM-4; phase 0 of the on-stage lyrics plan): the gig works with no signal.
// Jess leads Marigold Static (fictional); Theo plays keys. Jess adds three songs, tonight's gig and its setlist, and
// sends it. Theo's phone opens the app with a signal: the show view says "Saved for tonight · no signal needed". At the
// venue there's no signal: Theo's phone reloads and still opens the band, tonight's gig, its setlist and Stage mode,
// says plainly it has no signal, keeps a chat message he writes (even across another reload), and sends it when the
// signal is back; Jess's new song arrives too. Signing out clears the band's data from the phone.
// OS2: Stage mode on tablets (820 x 1180 upright, 1180 x 820 sideways) uses the screen; on a 412 px phone every size
// is exactly what it was before (the module from commit BEFORE, served side by side on the same page).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - emulator accounts and `?accounts=1` (the test build); the app's service worker runs without OneSignal's push
//     part, which can't load here (test-app-server.mjs);
//   - "no signal" is Playwright's context.setOffline (the phone losing signal, and navigator.onLine going false);
//   - the gig is on today's date (the test runs against the real clock);
//   - page.evaluate / waitForFunction read only: whether the service worker controls the page, computed font sizes,
//     and (after sign-out) what Firestore keeps in the browser's storage. Screenshots switch the app's theme with
//     toggleDarkMode (page.evaluate).
//   - OS2 serves the earlier js/oot-stage-mode.js (git show BEFORE) on the same test server for the "before" side.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess, pageErrors } from './app-page.mjs';
import { journeys, openHomeMenu } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const TODAY = new Date().getDate();
const SHOTS = process.env.OOT_OFFLINE_SHOTS || '';   // e.g. docs/audit/2026-11-29-app-audit/samples/offline-show
const BEFORE = '589a154';   // the last commit before tablet Stage mode
const PHONE = { width: 412, height: 915 };
const SW_ON = { serviceWorkers: 'allow', viewport: PHONE };

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin, accountsBuild: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

async function bandIdOf(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
async function addSong(page, title, artist, key, note) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  await page.fill('#si-key', key);
  if (note) await page.fill('#si-notes', note);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function setlistMenu(page, name, label) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  if (label === 'Stage mode') return page.locator('#sc-sets .sl-stage-go').first().click();   // its own button, under the setlist's title
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}
async function snap(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const mode of ['dark', 'light']) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); }, mode);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + mode + '.png') });
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
}
const offlineNote = (p) => p.locator('#oot-offline-note').innerText().catch(() => '');

/** Jess's band, tonight's gig and its sent setlist; Theo joins on a phone with the service worker on. */
async function bandWithTonight(prefix) {
  const jess = await J.phone(prefix + '-jess');
  await J.startBand(jess, 'Jess Arden', 'jess@marigoldstatic.example.test', 'Marigold Static');
  const theo = await J.phone(prefix + '-theo', [], null, SW_ON);
  await J.join(theo, await J.inviteLink(jess.page), 'Theo Lark', 'theo@marigoldstatic.example.test', 'Marigold Static');

  await J.openTab(jess.page, 'songs', '#library-list');
  await addSong(jess.page, 'Copper Sky', 'Nell Brightwater', 'A', 'Theo starts the intro alone');
  await addSong(jess.page, 'Lanterns Down', 'Nell Brightwater', 'E');
  await addSong(jess.page, 'Static Heart', 'The Fictionals', 'C');
  await J.addGig(jess.page, { months: 0, day: TODAY, name: 'Marigold at the Mill', venue: 'The Old Mill Room', street: '12 Wheel Lane', city: 'Port Fiction', loadin: '5:30', settime: '8' });
  await J.openTab(jess.page, 'sets', '#setlists-menu-btn');
  await jess.page.click('#setlists-menu-btn');
  await jess.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await jess.page.fill('#r636-setlist-name', 'Mill Night Set');
  const opt = await jess.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Marigold at the Mill/.test(x[1])));
  await jess.page.selectOption('#r636-setlist-gig', opt[0]);
  await jess.page.click('#r636-create-save');
  await waitForToast(jess.page, (t) => isSuccess(t) && t.text === 'Linked setlist created');
  await jess.page.click('#r639-empty-add-songs');
  await jess.page.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['Copper Sky', 'Lanterns Down', 'Static Heart']) await jess.page.locator('#picker-list > div', { hasText: t }).first().click();
  await jess.page.click('#song-picker button[onclick="addPickedSongs()"]');
  await jess.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 3, null, { timeout: 15000 });
  await jess.page.click('.setlist-edit-x-r886');
  await setlistMenu(jess.page, 'Mill Night Set', 'Publish for the gig');
  await jess.page.click('#oot-pub .pub-save');
  await waitForToast(jess.page, (t) => /^Published revision 1/.test(t.text));
  return { jess, theo };
}

test('OS1 no signal at the venue: the installed app reloads to tonight\'s gig, its setlist and Stage mode, keeps an edit, and syncs when the signal is back; sign-out clears it', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const { jess, theo } = await bandWithTonight('OS1');
  const p = theo.page;
  const band = await bandIdOf('Marigold Static');

  // With a signal: the app's service worker takes the page (it keeps the app's own files), and the show view says
  // tonight's gig is saved on the phone.
  await p.reload();
  await J.homeShows(p, 'Marigold Static');
  await p.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 20000 });
  assert.equal(await p.locator('#oot-offline-note').count(), 0, 'no offline line with a signal');
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || ''), null, { timeout: 20000 });
  await p.click('#oot-twin .oot-pill-gig');
  await p.waitForSelector('#oot-show .sv-card .sv-songs', { timeout: 20000 }).catch(async (e) => { if (process.env.OOT_DEBUG_DIR) { await p.screenshot({ path: process.env.OOT_DEBUG_DIR + '/fail.png' }); console.log('SHOW:', await p.locator('#oot-show').innerText().catch(() => 'none'), pageErrors); } throw e; });
  await p.waitForFunction(() => (document.querySelector('#oot-show .sv-saved') || {}).innerText === 'Saved for tonight · no signal needed', null, { timeout: 20000 });
  await snap(p, 'os1-online-show-saved-412');
  await J.closeOverlays(p);

  // No signal. Reload, as a phone does when the app was closed: it still opens the band and says it has no signal.
  await theo.ctx.setOffline(true);
  await p.reload();
  await J.homeShows(p, 'Marigold Static');
  assert.equal(await offlineNote(p), 'No signal · showing what\'s saved on this phone');
  await p.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || ''), null, { timeout: 20000 });
  assert.match((await p.innerText('#oot-twin .oot-pill-gig')).replace(/\s+/g, ' '), /TONIGHT Marigold at the Mill/);
  await snap(p, 'os1-offline-home-412');

  // Tonight's show view: the gig, where, when, and the sent setlist; it says what it's showing and since when.
  await p.click('#oot-twin .oot-pill-gig');
  await p.waitForSelector('#oot-show .sv-card .sv-songs', { timeout: 20000 });
  const sv = await p.innerText('#oot-show .sv-card');
  assert.match(sv, /Marigold Static\s+Marigold at the Mill\s+.* · TONIGHT/);
  assert.match(sv, /Load-in\s+5:30 PM\s+Show\s+8:00 PM/i);
  assert.match(sv, /The Old Mill Room/);
  assert.match(sv, /Mill Night Set\s+Published revision 1/);
  assert.match(sv, /1\. Copper Sky A[\s\S]*2\. Lanterns Down E[\s\S]*3\. Static Heart C/);
  const sync = await p.innerText('#oot-show .sv-sync');
  assert.match(sync, /^Offline — showing what this phone last loaded at \d{1,2}:\d{2}/, 'a real time, kept across the reload: ' + sync);
  await snap(p, 'os1-offline-show-412');
  await J.closeOverlays(p);

  // Setlists and Stage mode, from what's saved.
  await setlistMenu(p, 'Mill Night Set', 'Stage mode');
  await p.waitForSelector('#oot-stagemode');
  assert.equal(await p.innerText('#oot-stagemode .sm-title'), 'Copper Sky');
  assert.equal(await p.locator('#oot-stagemode .sm-draft').count(), 0, 'the sent version');
  assert.match(await p.innerText('#oot-stagemode .sm-note'), /Theo starts the intro alone/);
  assert.match(await p.innerText('#oot-stagemode .sm-saved'), /^No signal · showing what's saved on this phone \(last updated \d{1,2}:\d{2}/);
  assert.ok(!(await p.isVisible('#oot-offline-note')), 'Stage mode shows its own line, not the top one');
  await p.click('#oot-stagemode .sm-fwd');
  assert.equal(await p.innerText('#oot-stagemode .sm-title'), 'Lanterns Down');
  await snap(p, 'os1-offline-stage-412');
  await p.keyboard.press('Escape');

  // An edit with no signal: a chat message waits on the phone, survives another reload, and is sent later.
  await J.openBandChat(p);
  await p.fill('#cin', 'Running ten minutes late, no signal here');
  await p.click('#send-btn');
  await p.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('Running ten minutes late'), null, { timeout: 15000 });
  assert.equal(Object.values(await listDocs(testEnv, `bands/${band}/messages`)).filter((m) => /Running ten minutes late/.test(m.txt || m.text || '')).length, 0, 'not sent with no signal');
  await p.reload();
  await J.homeShows(p, 'Marigold Static');
  // Meanwhile Jess adds a song.
  await J.openTab(jess.page, 'songs', '#library-list');
  await addSong(jess.page, 'Late Bus Home', 'Nell Brightwater', 'G');

  // Signal back: the message goes out and Jess's song arrives, with no reload.
  await theo.ctx.setOffline(false);
  await p.waitForFunction(() => !document.getElementById('oot-offline-note'), null, { timeout: 15000 });
  let sent = [];
  for (let i = 0; i < 100 && !sent.length; i++) { sent = Object.values(await listDocs(testEnv, `bands/${band}/messages`)).filter((m) => /Running ten minutes late/.test(JSON.stringify(m))); if (!sent.length) await p.waitForTimeout(200); }
  assert.equal(sent.length, 1, 'the message written with no signal was sent once');
  await J.openTab(p, 'songs', '#library-list');
  await p.waitForFunction(() => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes('Late Bus Home')), null, { timeout: 20000 });
  await J.openBandChat(jess.page);
  await jess.page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('Running ten minutes late'), null, { timeout: 20000 });

  // Sign out: the band's data kept for the gig is cleared from the phone as the app starts again.
  await J.openTab(p, 'home', '#home-menu-btn');
  await openHomeMenu(p);
  await p.click('#home-menu-popup .hm-signout');
  await p.click('#app-confirm-ok');
  await J.waitOnb(p, 'welcome');
  await p.waitForTimeout(1500);
  const kept = await p.evaluate(async (bandId) => {
    const name = 'firestore/[DEFAULT]/demo-oot-workspace/main';
    const dbs = indexedDB.databases ? await indexedDB.databases() : [];
    if (!dbs.some((d) => d.name === name)) return { docs: 0, band: 0 };
    return new Promise((res) => {
      const rq = indexedDB.open(name);
      rq.onsuccess = () => {
        const db = rq.result; const stores = Array.from(db.objectStoreNames).filter((n) => /remoteDocuments/.test(n));
        if (!stores.length) { db.close(); return res({ docs: 0, band: 0 }); }
        const tx = db.transaction(stores, 'readonly'); let docs = 0, band = 0;
        stores.forEach((s) => { tx.objectStore(s).openCursor().onsuccess = (e) => { const c = e.target.result; if (!c) return; docs++; if (JSON.stringify(c.value).includes(bandId)) band++; c.continue(); }; });
        tx.oncomplete = () => { db.close(); res({ docs, band }); };
      };
      rq.onerror = () => res({ docs: -1, band: -1 });
    });
  }, band);
  assert.equal(kept.band, 0, 'nothing of the band stays on the phone after sign-out: ' + JSON.stringify(kept));
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => /^oot_(offline_ready|synced_)/.test(k)).length), 0, 'saved-for-the-gig notes cleared');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|offline|network|Failed to fetch|client is offline/i.test(e)), [], 'no page errors');
  await jess.ctx.close(); await theo.ctx.close();
});

test('OS2 Stage mode on tablets uses the screen (820 x 1180, 1180 x 820); on a 412 px phone every size is as before', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const { jess, theo } = await bandWithTonight('OS2');
  await jess.ctx.close();
  const p = theo.page;
  const oldStage = execFileSync('git', ['show', BEFORE + ':js/oot-stage-mode.js'], { cwd: REPO_ROOT, encoding: 'utf8' });
  // A−/A+ and the screen-sleep line left the stage for Stage settings (the simpler stage screen, Dec 24).
  const SEL = ['.sm-where', '.sm-num', '.sm-title', '.sm-artist', '.sm-facts', '.sm-note', '.sm-next', '.sm-nav button'];
  const measure = () => p.evaluate((sels) => sels.map((q) => { const e = document.querySelector('#oot-stagemode ' + q); if (!e) return [q, null]; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return [q, cs.fontSize + ' ' + cs.paddingLeft + ' ' + cs.minHeight + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)]; }), SEL);
  async function openStage(build, size, name) {
    server.useBuild(build);
    await p.setViewportSize(size);
    await p.reload();
    await J.homeShows(p, 'Marigold Static');
    await setlistMenu(p, 'Mill Night Set', 'Stage mode');
    await p.waitForSelector('#oot-stagemode .sm-title');
    await p.waitForTimeout(300);
    const m = await measure();
    const title = await p.$eval('#oot-stagemode .sm-title', (e) => parseFloat(getComputedStyle(e).fontSize));
    assert.ok(await p.evaluate(() => document.getElementById('oot-stagemode').scrollWidth <= window.innerWidth), 'no sideways scroll at ' + size.width);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await snap(p, name); }
    await p.keyboard.press('Escape');
    return { m, title };
  }
  const OLD = { html: null, files: { '/js/oot-stage-mode.js': oldStage } };
  const phoneBefore = await openStage(OLD, PHONE, 'os2-stage-412-before');
  const phoneAfter = await openStage(null, PHONE, 'os2-stage-412-after');
  // The saved line is new (the old module has none); every other size on the phone is unchanged.
  // The song's place line (.sm-where) is wider since one ⋮ replaced A− and A+ in the top bar (Dec 24); same type.
  const noWhereWidth = (m) => m.map(([q, v]) => [q, q === '.sm-where' && v ? v.split(' ').slice(0, 3).join(' ') : v]);
  assert.deepEqual(noWhereWidth(phoneAfter.m), noWhereWidth(phoneBefore.m), 'phone sizes unchanged');
  const tallBefore = await openStage(OLD, { width: 820, height: 1180 }, 'os2-stage-820x1180-before');
  const tallAfter = await openStage(null, { width: 820, height: 1180 }, 'os2-stage-820x1180-after');
  const wideBefore = await openStage(OLD, { width: 1180, height: 820 }, 'os2-stage-1180x820-before');
  const wideAfter = await openStage(null, { width: 1180, height: 820 }, 'os2-stage-1180x820-after');
  assert.equal(tallBefore.title, 46); assert.equal(wideBefore.title, 46);
  assert.ok(tallAfter.title >= 80, 'upright tablet title grows: ' + tallAfter.title);
  assert.ok(wideAfter.title >= 80, 'sideways tablet title grows: ' + wideAfter.title);
  // Device-neutral wording when the screen may dim (headless Chromium has no screen wake lock to give).
  await openStage(null, PHONE, 'os2-stage-412-after');
  await setlistMenu(p, 'Mill Night Set', 'Stage mode');
  await p.click('#oot-stagemode .sm-menu');   // Stage settings says it
  assert.match(await p.innerText('#oot-stageset .ss-awake'), /^(This device keeps the screen on while Stage mode is open\.|The screen may sleep: set it to stay on for the show\.)$/);
  await p.click('#oot-stageset .ss-done');
  await p.keyboard.press('Escape');
  await theo.ctx.close();
});
