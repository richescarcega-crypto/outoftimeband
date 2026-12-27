// Browser story SR1: from a song's YouTube or lyrics link back to the same place in Songs, in the practice band.
//
// Rich's Galaxy: Genius (lyrics, a browser tab) came back to the song's menu; YouTube (the YouTube app) took three
// swipes and landed on Home. The YouTube app takes over the screen, and Android may close the app behind it, so
// coming back is either a resume (the page was kept) or a cold start (the page reloads). Both must land on the same
// band, tab, search, song row — and for lyrics, the song's menu.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1`, the emulator test build and `samples=1`; leaving the app and coming
// back is dispatched in the page (headless Chromium never hides a page), as in PB1/HB4 — including Android's YouTube
// return chain (shown, hidden again a few seconds later, shown); Android closing the app is a
// page reload with the phone's storage kept; YouTube and Genius are not reached (the test checks the address each
// opens); the iTunes artwork lookup is answered with a fixture image.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_SONGRETURN_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'songreturn') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-songreturn-'));
const FIXTURE_ART = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media', 'portrait-avery.jpg');

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const shot = async (page, name) => { await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const leaveApp = (page) => page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  window.dispatchEvent(new Event('blur')); document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
});
const comeBack = (page) => page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); window.dispatchEvent(new Event('focus'));
});
const where = (page) => page.evaluate(() => {
  const on = document.querySelector('.sc.on');
  const rows = Array.from(document.querySelectorAll('#library-list .song-lib-card'));
  const inView = rows.filter((r) => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight - 54; }).map((r) => r.innerText.replace(/\s+/g, ' ').trim().slice(0, 30));
  const sr = document.querySelector('#song-resources-modal.on') || document.querySelector('#song-info-modal.on');
  return { tab: on ? on.id.replace(/^sc-/, '') : '', band: typeof _ootBandName === 'function' ? _ootBandName() : '', search: (document.getElementById('song-search') || {}).value, rows: rows.length, inView,
    menu: sr && sr.classList.contains('on') ? (sr.innerText.split('\n').map((x) => x.trim()).filter(Boolean)[0] || 'open') : '' };
});
async function toValerie(page) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', 'e'); await page.waitForTimeout(600);
  for (let i = 0; i < 20; i++) {
    if ((await where(page)).inView.some((t) => /Valerie/.test(t))) break;
    await page.mouse.move(200, 600); await page.mouse.wheel(0, 220); await page.waitForTimeout(250);
  }
  return page.locator('#library-list .song-lib-card', { hasText: 'Valerie' }).first();
}

test('SR1 YouTube and lyrics links come back to the same band, tab, search and song — after a resume and after Android closed the app', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('SR-rich', [], null, CTX);
  const page = rich.page;
  await page.route('https://itunes.apple.com/**', (route) => route.fulfill({ json: { results: [] } }));
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  // A second band, so "the same band" means something.
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  const results = {};

  for (const mode of ['resume', 'cold', 'chain']) {
    // The chain is the YouTube app's (Genius opens in a browser tab and came back in two swipes on Rich's Galaxy).
    for (const link of (mode === 'chain' ? ['youtube'] : ['youtube', 'lyrics'])) {
      const v = await toValerie(page);
      const asked = []; const onReq = (r) => { if (/youtube\.com|genius\.com/.test(r.url())) asked.push(r.url()); };
      rich.ctx.on('request', onReq);
      let ext;
      if (link === 'youtube') {
        // The song's YouTube: its button if shown, else its album art (which plays it on YouTube).
        const yt = (await v.locator('.song-youtube-btn').first().isVisible()) ? v.locator('.song-youtube-btn').first() : v.locator('.song-cover-box, .song-badge-box').first();
        [ext] = await Promise.all([rich.ctx.waitForEvent('page', { timeout: 5000 }), yt.click()]);
      } else {
        await v.locator('.song-lib-title, .song-title').first().click({ timeout: 3000 }).catch(() => v.click());
        // The title opens Song details (approved Songs workflow); its ♪ Lyrics opens the song's lyrics.
        await page.waitForSelector('#song-info-modal.on .sd-lyrics');
        [ext] = await Promise.all([rich.ctx.waitForEvent('page', { timeout: 5000 }), page.click('#song-info-modal .sd-lyrics')]);
      }
      const beforeLeave = await where(page);
      await page.waitForTimeout(400); rich.ctx.off('request', onReq);
      await leaveApp(page);
      await page.waitForTimeout(1800);
      await ext.close();
      if (mode === 'cold') { await page.reload(); await page.waitForTimeout(500); }
      else if (mode === 'chain') {
        // Android's YouTube return chain: the app shows, is hidden again by the in-between browser step a few
        // seconds later (Rich's slow second and third swipes), then shows for good.
        await comeBack(page); await page.waitForTimeout(3000);
        await leaveApp(page); await page.waitForTimeout(1500);
        await comeBack(page);
      } else await comeBack(page);
      await page.waitForTimeout(4000);
      const back = await where(page);
      results[mode + '-' + link] = { asked: asked.slice(0, 1), before: beforeLeave, back };
      await shot(page, 'sr1-' + mode + '-' + link);
      // Close the song menu (if it came back open) before the next round, like a person would.
      if (back.menu) { await page.click('#song-resources-modal.on .song-resources-x').catch(() => {}); if (await page.locator('#song-info-modal.on').count()) await page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click(); }
      await page.fill('#song-search', '').catch(() => {});
    }
  }
  fs.writeFileSync(path.join(OUT, 'sr1-results.json'), JSON.stringify(results, null, 2));
  for (const [k, r] of Object.entries(results)) {
    assert.ok(r.asked.length, k + ': opened the link');
    assert.equal(r.back.band, BAND, k + ': same band');
    assert.equal(r.back.tab, 'songs', k + ': back on Songs, not Home: ' + JSON.stringify(r.back));
    assert.equal(r.back.search, 'e', k + ': same search');
    assert.ok(r.back.inView.some((t) => /Valerie/.test(t)), k + ': Valerie still on screen: ' + JSON.stringify(r.back.inView));
    if (/lyrics/.test(k)) assert.ok(r.back.menu, k + ': the song\'s menu is open again, as on Rich\'s Galaxy');
  }
  await rich.ctx.close();
});

// SR2 (Rich's Galaxy finding, 2026-12-03): Song details' YouTube control. The old bottom pill opened YouTube without
// saying where to come back to. Now a compact red play icon beside the title passes the same return as Practice
// recording and Lyrics. From Songs search, a setlist and a rehearsal: YouTube → back on the same song's details →
// Back → the place it was opened from. After a resume and after Android closed the app (a reload).
test('SR2 Song details → YouTube icon → back on the same song\'s details → Back → the same search and row, the same setlist, the same rehearsal', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('SR2-rich', [], null, CTX);
  const page = rich.page;
  await page.route('https://itunes.apple.com/**', (route) => route.fulfill({ json: { results: [] } }));
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  // A rehearsal with Valerie on it (Song details → Add to rehearsal…), for the rehearsal case.
  const d = new Date(); d.setDate(d.getDate() + 3);
  await J.addRehearsal(page, { months: d.getMonth() - new Date().getMonth() + 12 * (d.getFullYear() - new Date().getFullYear()), day: d.getDate(), title: 'Tuesday run-through' });
  let v = await toValerie(page);
  await v.locator('.song-lib-title, .song-title').first().click({ timeout: 3000 }).catch(() => v.click());
  await page.waitForSelector('#song-info-modal.on #si-facts');
  await page.click('#song-info-modal .sd-add-reh');
  await page.locator('#oot-song-pick .sp-row', { hasText: 'Tuesday run-through' }).click();
  await page.click('#oot-song-pick .sp-add');   // ADD-DRAWER: nothing is written until Add
  await waitForToast(page, (t) => /^Added to Tuesday run-through/.test(t.text));
  await page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
  await page.fill('#song-search', '');

  const detailsOpen = () => page.evaluate(() => { const m = document.querySelector('#song-info-modal.on'); return m ? document.getElementById('si-title').textContent.trim() : ''; });
  const origins = {
    songs: {
      open: async () => { const r = await toValerie(page); await r.locator('.song-lib-title, .song-title').first().click({ timeout: 3000 }).catch(() => r.click()); },
      check: async () => { const w = await where(page); return { ok: w.tab === 'songs' && w.search === 'e' && w.inView.some((t) => /Valerie/.test(t)), w }; }
    },
    setlist: {
      open: async () => {
        await J.openTab(page, 'sets', '#setlists-menu-btn');
        const card = page.locator('#sll .slc', { hasText: 'Practice Set A' }).first();
        if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
        await page.waitForSelector('#sll .setlist-expanded-song');
        await page.locator('#sll .setlist-expanded-song', { hasText: 'Valerie' }).first().locator('.setlist-expanded-info').click();
      },
      check: async () => { const s = await page.evaluate(() => ({ tab: (document.querySelector('.sc.on') || {}).id, open: !!document.querySelector('#sll .setlist-expanded-panel'), valerie: [...document.querySelectorAll('#sll .setlist-expanded-song')].some((r) => /Valerie/.test(r.innerText)) })); return { ok: s.tab === 'sc-sets' && s.open && s.valerie, w: s }; }
    },
    rehearsal: {
      open: async () => {
        await J.openTab(page, 'cal', '#sc-cal .dc');
        await J.toMonth(page, d.getMonth() - new Date().getMonth() + 12 * (d.getFullYear() - new Date().getFullYear()));
        // Right after a reload the calendar may still be loading: a tap on a still-empty day offers "add an event";
        // a person closes it and taps again.
        for (let i = 0; i < 6 && !(await page.locator('#cal-drawer .cal-event-detail-card:visible').count()); i++) {
          if (await page.locator('#evm.on').count()) { await page.locator(`#evm [onclick="clM('evm')"]`).first().click(); await page.waitForTimeout(1000); }
          await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first().click();
          await page.waitForTimeout(1000);
        }
        await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible', timeout: 8000 }).catch(async (e) => { throw new Error('no drawer; results so far ' + JSON.stringify(results)); });
        await page.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Tuesday run-through' }).locator('.cal-event-title').first().click();
        await page.waitForSelector('#gig-detail-modal.on .reh-song');
        await page.locator('#gig-detail-modal .reh-song', { hasText: 'Valerie' }).first().click();
      },
      check: async () => { const s = await page.evaluate(() => ({ tab: (document.querySelector('.sc.on') || {}).id, reh: !!document.querySelector('#gig-detail-modal.on .reh-song-line'), title: ((document.querySelector('#gig-detail-modal.on') || {}).innerText || '').includes('Tuesday run-through') })); return { ok: s.tab === 'sc-cal' && s.reh && s.title, w: s }; }
    }
  };
  const results = {};
  for (const [from, o] of Object.entries(origins)) for (const mode of ['resume', 'cold']) {
    await o.open();
    await page.waitForSelector('#song-info-modal.on #si-yt-icon:not([hidden])');
    assert.equal(await page.locator('#si-action-row #si-yt-btn:visible').count(), 0, 'the bottom YouTube pill is gone');
    const box = await page.locator('#si-yt-icon').boundingBox();
    // PROBE (read-only): nothing covers the icon (an earlier layout put it under ×, so a tap closed Song details).
    assert.ok(await page.evaluate(() => { const r = document.getElementById('si-yt-icon').getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!(el && el.closest('#si-yt-icon')); }), 'the YouTube icon is on top where a thumb taps it');
    const asked = []; const onReq = (r) => { if (/youtube\.com/.test(r.url())) asked.push(r.url()); };
    rich.ctx.on('request', onReq);
    const [ext] = await Promise.all([rich.ctx.waitForEvent('page', { timeout: 5000 }), page.click('#si-yt-icon')]).catch(async (e) => { throw new Error('no YouTube page: ' + JSON.stringify(await page.evaluate(() => ({ wired: typeof document.getElementById('si-yt-icon').onclick, hidden: document.getElementById('si-yt-icon').hidden, ctx: localStorage.getItem('oot_external_return_ctx') })))); });
    await page.waitForTimeout(400); rich.ctx.off('request', onReq);
    await leaveApp(page); await page.waitForTimeout(1800); await ext.close();
    if (mode === 'cold') { await page.reload(); await page.waitForTimeout(500); } else await comeBack(page);
    // PROBE (read-only): which screen is showing, every half second after coming back.
    const timeline = [];
    for (let i = 0; i < 8; i++) { await page.waitForTimeout(500); timeline.push(await page.evaluate(() => ((document.querySelector('.sc.on') || {}).id || '-') + (document.querySelector('#song-info-modal.on') ? '+SD' : ''))); }
    const details = await detailsOpen();
    if (from === 'songs' && mode === 'resume') await shot(page, 'sr2-back-on-song-details');
    // Back: Song details closes onto where it was opened.
    await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(900);
    const after = await o.check();
    const closed = !(await detailsOpen());
    results[from + '-' + mode] = { timeline, asked: asked.slice(0, 1), icon: box && { w: Math.round(box.width), h: Math.round(box.height) }, details, closedByBack: closed, origin: after };
    if (!closed) await page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click().catch(() => {});
    await J.closeOverlays(page);
  }
  fs.writeFileSync(path.join(OUT, 'sr2-results.json'), JSON.stringify(results, null, 2));
  console.log('# SR2 ' + JSON.stringify(results));
  for (const [k, r] of Object.entries(results)) {
    assert.ok(r.asked.length, k + ': opened YouTube');
    assert.ok(r.icon.w >= 44 && r.icon.h >= 44, k + ': the icon is a comfortable tap target ' + JSON.stringify(r.icon));
    assert.equal(r.details, 'Valerie', k + ': back on the same song\'s details');
    assert.ok(r.closedByBack, k + ': one Back closes Song details');
    assert.ok(r.origin.ok, k + ': back where it was opened: ' + JSON.stringify(r.origin.w));
  }
  await rich.ctx.close();
});

// SR3 (NET-2, beta plan Dec 20): a saved practice link opens only if it's a web address. A bandmate pastes something
// that isn't (here a "javascript:" line): tapping its button says so and opens nothing. A link typed without
// https:// ("youtube.com/watch?v=…") opens as https. Everything through Song details; YouTube isn't reached (the
// test reads the address the phone asked for and closes the tab).
test('SR3 a saved practice link opens only as a web page: a non-web link is refused with a message; a bare youtube.com link opens as https', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('SR3-pat', [], null, CTX);
  const page = pat.page;
  await page.route('https://itunes.apple.com/**', (route) => route.fulfill({ json: { results: [] } }));
  await pat.ctx.route('https://youtube.com/**', (route) => route.fulfill({ body: 'ok' }));
  await pat.ctx.route('https://www.youtube.com/**', (route) => route.fulfill({ body: 'ok' }));
  await J.startBand(pat, 'Pat Example', 'pat.sr3@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  const v = await toValerie(page);
  await v.locator('.song-lib-title, .song-title').first().click({ timeout: 3000 }).catch(() => v.click());
  await page.waitForSelector('#song-info-modal.on #si-practice', { state: 'attached' });
  assert.equal(await page.isVisible('#si-practice'), false, 'the second box waits behind Add another recording');
  await page.click('#si-rec-add');
  const hint = await page.locator('#si-practice-hint').innerText();
  const save = async (link) => {
    await page.locator('#si-practice').scrollIntoViewIfNeeded();
    await page.fill('#si-practice', link);
    await page.click('#si-save-btn');
    await page.waitForSelector('#song-info-modal.on', { state: 'detached', timeout: 15000 }).catch(() => page.waitForFunction(() => !document.querySelector('#song-info-modal.on'), null, { timeout: 15000 }));
    const row = await toValerie(page);   // Save closes the song; open it again
    await row.locator('.song-lib-title, .song-title').first().click({ timeout: 3000 }).catch(() => row.click());
    await page.waitForSelector('#song-info-modal.on .sd-practice', { timeout: 10000 });
  };
  await save('javascript:document.title="changed"');
  const pagesBefore = pat.ctx.pages().length;
  const t1 = await page.evaluate(() => Date.now());
  await page.click('#song-info-modal .sd-practice');
  await waitForToast(page, (t) => t.at >= t1 && t.text === 'That link isn\'t a web address, so it wasn\'t opened. Edit the song to fix it.');
  await page.waitForTimeout(800);
  assert.equal(pat.ctx.pages().length, pagesBefore, 'nothing opened');
  assert.notEqual(await page.title(), 'changed', 'the line never ran');

  await save('youtube.com/watch?v=sr3demo');
  const [ext] = await Promise.all([pat.ctx.waitForEvent('page', { timeout: 5000 }), page.click('#song-info-modal .sd-practice')]);
  await ext.waitForLoadState('domcontentloaded').catch(() => {});
  assert.equal(ext.url(), 'https://youtube.com/watch?v=sr3demo');
  await ext.close();

  // PRACTICE-LINK-ANY (Dec 21): the band's own recording, kept in Google Drive, opens the same way.
  assert.equal(await page.locator('#si-discog').count(), 0, 'no Discography field (removed Dec 21)');
  assert.match(hint, /Google Drive or Dropbox/, 'the form says where an own recording can live');
  assert.match(await page.getAttribute('#si-practice', 'placeholder'), /Google Drive or Dropbox/);
  await pat.ctx.route('https://drive.google.com/**', (route) => route.fulfill({ body: 'ok' }));
  await save('https://drive.google.com/file/d/sr3owntake/view?usp=sharing');
  const [drv] = await Promise.all([pat.ctx.waitForEvent('page', { timeout: 5000 }), page.click('#song-info-modal .sd-practice')]);
  await drv.waitForLoadState('domcontentloaded').catch(() => {});
  assert.equal(drv.url(), 'https://drive.google.com/file/d/sr3owntake/view?usp=sharing');
  await drv.close();
  await pat.ctx.close();
});
