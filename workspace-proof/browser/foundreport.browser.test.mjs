// Browser story FR1 (CHECKLIST FOUND-REPORT-READ, BPM-SEARCH; Rich's Dec 8 live-app check).
//
// Rich leads Sandline Revue (a fictional band) on a 412 px phone. He found the "FOUND ONLINE · tick what to add" report
// "way too hard to read … my eyes should be drawn to Length (or play time), BPM, Lyrics". The report is now a card per
// field, Length, BPM and Lyrics first, then Title and Artist, every searched field shown found or not; each card has the
// field and its value big and bold, a status chip with an icon and a word (not colour alone) and the source small below.
//   a. "Now" by The Plimsouls (his own 3:10, a recording link and a lyrics link saved): Length ≠ Different (yours 3:10,
//      found 2:57, the video's 3:15 inside the card), BPM + Found 141, Lyrics = Already set. He ticks Replace, and the
//      button says "Save 2 details to the song"; untick both: a quiet "Nothing to add". Saved; Sam sees 2:57 and 141.
//   b. "Back on the Chain Gang": Deezer has no tempo: BPM – Not found, with the reason, still a card.
//   c. "Since U Been Gone ( 4K | 60 Fps )", saved from a YouTube video's title: Length, BPM and Lyrics + Found, and the
//      clean title offered as "Fix it: Since U Been Gone" (not ticked; never changed by itself).
//   d. Add new song → "American Girl": the same cards, each ✓ Added, the video's runtime in the Length card.
// Every state is measured for contrast (WCAG AA) in dark and light, as DA1/PA1 measure screens (contrast.mjs).
//
// Demo data only: every provider answer is a made-up stand-in in that provider's format; lengths, BPMs, ids and lyrics
// addresses are demo values. Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube, MusicBrainz and the band's lyrics helper (its /bpm Deezer route and Genius route) are answered by the test
//     (page.route); the helper's own Deezer search is proved in staging/lyrics-worker/worker.test.mjs (LW8–LW10);
//   - the YouTube key and the helper's address are injected (addInitScript) as a build configures them;
//   - light mode is switched with the app's own toggleDarkMode through page.evaluate, and screenshots hide the toast;
//   - what was saved is also read from the emulator. The band starts fresh through the app: no seeded songs.
//   - OOT_FR_BEFORE=<dir> serves js/oot-song-panel.js and js/oot-song-lookup.js from <dir> (an older build) and only
//     takes the screenshots, for before/after pictures; OOT_FR_OUT sets where screenshots go.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { measure, ratios } from './contrast.mjs';
import { songMenu } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Sandline Revue';
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OLD = process.env.OOT_FR_BEFORE || '';
const OUT = process.env.OOT_FR_OUT || path.join(os.tmpdir(), 'oot-found-report');
const TAG = OLD ? 'before' : 'after';
const HELPER = 'https://lyrics-helper.example.test';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();

// ── The demo providers ──
const credit = (n) => [{ name: n, artist: { name: n } }];
const rel = (title, date) => ({ title, status: 'Official', date, 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } });
const rec = (id, title, ms, artist, album, date) => ({ id, score: 100, title, length: ms, 'artist-credit': credit(artist), releases: [rel(album, date)] });
const MB = {
  'now': rec('demo-rec-now', 'Now', 177000, 'The Plimsouls', 'The Plimsouls', '1981'),
  'back on the chain gang': rec('demo-rec-gang', 'Back on the Chain Gang', 231000, 'Pretenders', 'Learning to Crawl', '1984'),
  'since u been gone': rec('demo-rec-subg', 'Since U Been Gone', 189000, 'Kelly Clarkson', 'Breakaway', '2004'),
  'american girl': rec('demo-rec-girl', 'American Girl', 214000, 'Tom Petty and the Heartbreakers', 'Tom Petty and the Heartbreakers', '1976')
};
const TEMPO = { 'now': { found: true, bpm: 141, title: 'Now', artist: 'The Plimsouls', url: 'https://www.deezer.com/track/64844357' },
  'back on the chain gang': { found: false, why: 'no-tempo' },
  'since u been gone': { found: true, bpm: 131, title: 'Since U Been Gone', artist: 'Kelly Clarkson', url: 'https://www.deezer.com/track/15392707' },
  'american girl': { found: true, bpm: 114, title: 'American Girl', artist: 'Tom Petty and the Heartbreakers', url: 'https://www.deezer.com/track/1152230' } };
const GENIUS = { 'back on the chain gang': 'https://genius.com/The-pretenders-back-on-the-chain-gang-lyrics', 'since u been gone': 'https://genius.com/Kelly-clarkson-since-u-been-gone-lyrics', 'american girl': 'https://genius.com/Tom-petty-and-the-heartbreakers-american-girl-lyrics' };
const YT_LEN = { demoNow0001: 'PT3M15S', demoGirl001: 'PT3M35S', demoGirl002: 'PT3M34S' };
const ytItem = (id, title, channel) => ({ id: { videoId: id }, snippet: { title, channelTitle: channel, thumbnails: { medium: { url: 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' } } } });
const asked = { bpm: [], mb: [] };

async function standIns(ctx) {
  await ctx.addInitScript((u) => { window.OOT_YT_SEARCH_KEY = 'demo-yt-key-0000000000'; window.OOT_LYRICS_URL = u; }, HELPER);   // shortcut (named above)
  if (OLD) for (const f of ['oot-song-panel.js', 'oot-song-lookup.js']) await ctx.route('**/js/' + f, (route) => route.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(OLD, f), 'utf8') }));
  await ctx.route('https://www.googleapis.com/youtube/v3/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.endsWith('/search')) {
      const q = (u.searchParams.get('q') || '').toLowerCase();
      if (/official audio$/.test(q) || !q.includes('american girl')) return route.fulfill({ json: { items: [] } });
      return route.fulfill({ json: { items: [ytItem('demoGirl001', 'Tom Petty And The Heartbreakers - American Girl (Official Music Video)', 'DemoPettyVEVO'), ytItem('demoGirl002', 'American Girl', 'Tom Petty and the Heartbreakers - Topic')] } });
    }
    const ids = (u.searchParams.get('id') || '').split(',');
    route.fulfill({ json: { items: ids.filter((id) => YT_LEN[id]).map((id) => ({ id, contentDetails: { duration: YT_LEN[id] } })) } });
  });
  await ctx.route('https://www.youtube.com/oembed**', (route) => route.fulfill({ json: { title: 'The Plimsouls - Now', author_name: 'DemoPlimsoulsArchive' } }));
  await ctx.route('https://i.ytimg.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#3a2a55"/></svg>' }));
  await ctx.route('https://musicbrainz.org/ws/2/**', (route) => {
    const u = new URL(route.request().url());
    const m = u.pathname.match(/\/ws\/2\/(recording|work)(?:\/([^/]+))?$/);
    if (m[1] === 'recording' && !m[2]) {
      const q = (u.searchParams.get('query') || '').toLowerCase();
      asked.mb.push(q);
      const k = Object.keys(MB).find((t) => q.includes('recording:"' + t + '"'));
      return route.fulfill({ json: { recordings: k ? [MB[k]] : [] } });
    }
    route.fulfill({ json: { relations: [] } });   // no lyrics pages linked in MusicBrainz: Genius through the helper
  });
  await ctx.route(HELPER + '/**', (route) => {
    const u = new URL(route.request().url()), t = (u.searchParams.get('title') || '').toLowerCase();
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname === '/bpm') { asked.bpm.push(u.searchParams.get('title')); return route.fulfill({ headers: cors, json: Object.assign({ ok: true, source: 'deezer', ver: 2 }, TEMPO[t] || { found: false, why: 'no-match' }) }); }
    route.fulfill({ headers: cors, json: GENIUS[t] ? { ok: true, found: true, url: GENIUS[t], title: t, artist: '' } : { ok: true, found: false } });
  });
}
async function songsMenu(page, label) {
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: label }).first().click();
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', title); await page.waitForTimeout(400);
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().locator('.song-card-title').click();
  await page.waitForSelector('#song-info-modal.on button[aria-label="Close song details"]');
}
const closeSong = (page) => page.click('#song-info-modal button[aria-label="Close song details"]');
async function addSong(page, f) {
  await songsMenu(page, 'Add new song');
  await page.waitForSelector('#song-info-modal.on #si-title-edit');
  await page.fill('#si-title-edit', f.title); await page.fill('#si-artist-edit', f.artist);
  if (f.dur) await page.fill('#si-dur', f.dur);
  await page.click('#si-save-btn');
  await waitForToast(page, (t) => t.text.startsWith(f.title + ' added'));
}
const card = (page, scope, f) => page.locator(scope + ' .lk-row[data-f="' + f + '"]');
const cardText = async (page, scope, f) => flat(await card(page, scope, f).innerText());
const order = (page, scope) => page.locator(scope + ' .lk-row').evaluateAll((els) => els.map((e) => e.dataset.f + ':' + (e.dataset.st || e.dataset.act)));

/** Phone screenshots of the report, dark then light: the screen with the report scrolled to the top, and the whole
 *  report. In the new build, every label in the report is measured against WCAG AA in both themes. */
async function shoot(page, dec, scope, name, low) {
  for (const mode of ['dark', 'light']) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }, mode);   // shortcut (named above)
    const panel = page.locator(scope + ' .lk-panel').first();
    await panel.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT, `${TAG}-${name}-${mode}-phone.png`) });
    // The whole report in one picture: a taller screen for a moment, so nothing is cut off by the tab bar.
    await page.setViewportSize({ width: PHONE.viewport.width, height: 2400 }); await page.waitForTimeout(300);
    await panel.screenshot({ path: path.join(OUT, `${TAG}-${name}-${mode}-report.png`) });
    await page.setViewportSize(PHONE.viewport); await page.waitForTimeout(300);
    await panel.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    if (OLD) continue;
    // Contrast: the part of the report on screen now, then the rest scrolled into view.
    const box = await panel.boundingBox();
    for (let y = 0; y < box.height; y += 700) {
      await panel.evaluate((e, dy) => { e.scrollIntoView({ block: 'start' }); const sc = e.closest('.modal, .oot-sheet-card, #song-info-modal .mc, [style*="overflow"]') || document.scrollingElement; if (dy) sc.scrollBy(0, dy); }, y);
      await page.waitForTimeout(200);
      const r = await panel.boundingBox();
      const m = await measure(page);
      const items = (await ratios(dec, m, PHONE.deviceScaleFactor)).filter((it) => it.box.y >= r.y - 1 && it.box.y + it.box.h <= r.y + r.height + 1 && it.box.x >= r.x - 1);
      assert.ok(items.length >= 4, `${name}/${mode}: report labels measured`);
      for (const it of items) if (it.ratio < it.need) low.push(`${name}/${mode} "${it.text}" ${it.ratio}:1 (${it.fg} on ${it.bg})`);
    }
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
}

test('FR1 the Found online report: a card per field, Length, BPM and Lyrics first, a status chip on each; Find missing details and Add Song; readable in dark and light', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('FR1-rich-' + TAG, [], null, PHONE), sam = await J.phone('FR1-sam-' + TAG, [], null, PHONE);
  for (const p of [rich, sam]) await standIns(p.ctx);
  await J.startBand(rich, 'Rich Rivera', 'rich.fr1@example.test', BAND);
  const rp = rich.page; rp.on('dialog', (d) => d.dismiss().catch(() => {}));
  const dec = await rich.ctx.newPage(); await dec.goto('about:blank'); await rp.bringToFront();
  await J.join(sam, await J.inviteLink(rp), 'Sam Okafor', 'sam.fr1@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const low = [];

  await addSong(rp, { title: 'Now', artist: 'The Plimsouls', dur: '3:10' });
  await addSong(rp, { title: 'Back on the Chain Gang', artist: 'Pretenders' });
  await addSong(rp, { title: 'Since U Been Gone ( 4K | 60 Fps )', artist: 'Kelly Clarkson' });
  // "Now": his practice recording and lyrics page, pasted into the song.
  await openSong(rp, 'Now');
  await rp.fill('#si-yt', 'https://www.youtube.com/watch?v=demoNow0001');
  await rp.fill('#si-lyrics', 'https://lyrics.example.test/the-plimsouls/now');
  await rp.click('#si-save-btn');
  await rp.waitForTimeout(800);

  // ── a. Rich's "Now": length differs, BPM found, lyrics already linked. ──
  await openSong(rp, 'Now');
  await songMenu(rp, '.sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]', { timeout: 30000 });
  await shoot(rp, dec, '#si-lkone', 'a-now', low);
  if (!OLD) {
    assert.deepEqual(await order(rp, '#si-lkone'), ['dur:diff', 'bpm:new', 'lyrics:set', 'title:set', 'artist:set'], 'Length, BPM and Lyrics first; every searched field has a card');
    assert.equal(flat(await rp.innerText('#si-lkone .lk-head')), 'Found it 🙂 Check what to add, then save');
    assert.equal(await cardText(rp, '#si-lkone', 'dur'), 'Length ≠ Different Yours 3:10 Found 2:57 from MusicBrainz, for the recording · yours is kept Replace with 2:57 ▶ Video runs 3:15 on YouTube · not used as the length (videos can add intros)');
    assert.equal(await cardText(rp, '#si-lkone', 'bpm'), 'BPM + Found 141 from Deezer · the record\'s tempo; your band\'s own wins Add it');
    assert.equal(await rp.getAttribute('#si-lkone .lk-row[data-f="bpm"] .lk-src', 'href'), 'https://www.deezer.com/track/64844357', 'the source opens the track on Deezer');
    assert.equal(await cardText(rp, '#si-lkone', 'lyrics'), 'Lyrics = Already set lyrics.example.test ↗ already linked, so not looked up again');
    assert.equal(await cardText(rp, '#si-lkone', 'title'), 'Title = Already set Now matches MusicBrainz');
    // Size and weight draw the eye: field names and values bold and larger than the source line.
    const sz = await rp.evaluate(() => { const px = (s) => { const e = document.querySelector('#si-lkone ' + s); const c = getComputedStyle(e); return [parseFloat(c.fontSize), +c.fontWeight]; }; return { name: px('[data-f="bpm"] .fr-name'), val: px('[data-f="bpm"] .lk-v'), src: px('[data-f="bpm"] .fr-src') }; });   // reads styles (page.evaluate)
    assert.ok(sz.name[1] >= 700 && sz.val[1] >= 700 && sz.val[0] >= 18 && sz.src[0] <= 12.5 && sz.name[0] > sz.src[0], JSON.stringify(sz));
    assert.equal(await rp.locator('#si-lkone [data-f="bpm"] input').isChecked(), true, 'a blank with a clear find comes ticked');
    assert.equal(flat(await rp.innerText('#si-lkone .lk-fill')), 'Save 1 detail to the song');
    await rp.locator('#si-lkone [data-f="dur"] input').check();
    assert.equal(flat(await rp.innerText('#si-lkone .lk-fill')), 'Save 2 details to the song');
    await shoot(rp, dec, '#si-lkone', 'a-now-ticked', low);
    await rp.locator('#si-lkone [data-f="dur"] input').uncheck(); await rp.locator('#si-lkone [data-f="bpm"] input').uncheck();
    assert.equal(flat(await rp.innerText('#si-lkone .lk-fill')), 'Nothing to add');
    assert.equal(await rp.locator('#si-lkone .lk-fill').isDisabled(), true);
    assert.equal(await rp.locator('#si-lkone .lk-fill.onb-primary').count(), 0, 'quiet when there is nothing to add');
    await shoot(rp, dec, '#si-lkone', 'a-now-nothing', low);
    await rp.locator('#si-lkone [data-f="dur"] input').check(); await rp.locator('#si-lkone [data-f="bpm"] input').check();
    await rp.click('#si-lkone .lk-fill');
    await rp.waitForSelector('#si-lkone .lk-panel[data-state="saved"]', { timeout: 15000 });
    assert.equal(flat(await rp.innerText('#si-lkone .lk-saved')), '✓ Saved: length updated, BPM added');
    assert.deepEqual(await order(rp, '#si-lkone'), ['dur:added', 'bpm:added', 'lyrics:set', 'title:set', 'artist:set']);
    assert.match(await cardText(rp, '#si-lkone', 'bpm'), /^BPM ✓ Saved 141 from Deezer/);
    let S = Object.values(await listDocs(testEnv, `bands/${B}/library`)).find((s) => s.title === 'Now');
    for (let i = 0; i < 40 && S.bpm !== 141; i++) { await rp.waitForTimeout(250); S = Object.values(await listDocs(testEnv, `bands/${B}/library`)).find((s) => s.title === 'Now'); }
    assert.deepEqual([S.dur, S.bpm], ['2:57', 141]);
  }
  await closeSong(rp);

  // ── b. BPM not found: still a card, with the reason. ──
  await openSong(rp, 'Back on the Chain Gang');
  await songMenu(rp, '.sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]', { timeout: 30000 });
  await shoot(rp, dec, '#si-lkone', 'b-no-bpm', low);
  if (!OLD) {
    assert.deepEqual(await order(rp, '#si-lkone'), ['dur:new', 'bpm:none', 'lyrics:new', 'title:set', 'artist:set']);
    assert.equal(await cardText(rp, '#si-lkone', 'bpm'), 'BPM – Not found Deezer has no tempo for this recording');
    assert.equal(await cardText(rp, '#si-lkone', 'lyrics'), 'Lyrics + Found genius.com ↗ from Genius Add it');
    assert.equal(flat(await rp.innerText('#si-lkone .lk-fill')), 'Save 2 details to the song');
  }
  await closeSong(rp);

  // ── c. Everything new found; the title saved from a video's title is offered clean (not ticked). ──
  await openSong(rp, 'Since U Been Gone ( 4K | 60 Fps )');
  await songMenu(rp, '.sd-findmissing');
  await rp.waitForSelector('#si-lkone .lk-panel[data-state="done"]', { timeout: 30000 });
  await shoot(rp, dec, '#si-lkone', 'c-all-new', low);
  if (!OLD) {
    assert.ok(asked.mb.some((q) => q.includes('recording:"since u been gone"')) && asked.bpm.includes('Since U Been Gone'), 'searched without the video\'s words');
    assert.deepEqual(await order(rp, '#si-lkone'), ['dur:new', 'bpm:new', 'lyrics:new', 'title:diff', 'artist:set']);
    assert.equal(await cardText(rp, '#si-lkone', 'title'), 'Title ≠ Different Yours Since U Been Gone ( 4K | 60 Fps ) Found Since U Been Gone from MusicBrainz · yours has a video\'s extra words Fix it: Since U Been Gone');
    assert.equal(await rp.locator('#si-lkone [data-f="title"] input').isChecked(), false, 'offered, never changed by itself');
    assert.equal(flat(await rp.innerText('#si-lkone .lk-fill')), 'Save 3 details to the song');
    await rp.locator('#si-lkone [data-f="title"] input').check();
    await rp.click('#si-lkone .lk-fill');
    await rp.waitForSelector('#si-lkone .lk-panel[data-state="saved"]', { timeout: 15000 });
    assert.equal(flat(await rp.innerText('#si-lkone .lk-saved')), '✓ Saved: title updated, length added, BPM added, lyrics page added');
  }
  await closeSong(rp);

  // ── d. Add new song: the same report, each find ✓ Added into the form. ──
  await songsMenu(rp, 'Add new song');
  await rp.waitForSelector('#song-info-modal.on #si-find .af-q');
  await rp.fill('#si-find .af-q', 'american girl tom petty');
  await rp.click('#si-find .af-go');
  await rp.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 2);
  await rp.locator('#si-find .af-result').first().click();
  await rp.waitForSelector('#si-find .lk-panel[data-state="done"]', { timeout: 30000 });
  await shoot(rp, dec, '#si-find', 'd-add-song', low);
  if (!OLD) {
    assert.deepEqual(await order(rp, '#si-find'), ['dur:added', 'bpm:added', 'lyrics:added', 'title:added', 'artist:added']);
    assert.equal(flat(await rp.innerText('#si-find .lk-head')), 'Found it 🙂 filled in below · nothing is saved until you tap Save');
    assert.equal(await cardText(rp, '#si-find', 'dur'), 'Length ✓ Added 3:34 from MusicBrainz ▶ Video runs 3:35 on YouTube · not used as the length (videos can add intros)');
    assert.equal(await cardText(rp, '#si-find', 'bpm'), 'BPM ✓ Added 114 from Deezer · the record\'s tempo; your band\'s own wins');
    assert.deepEqual(await Promise.all(['#si-dur', '#si-bpm', '#si-lyrics'].map((s) => rp.inputValue(s))), ['3:34', '114', 'https://genius.com/Tom-petty-and-the-heartbreakers-american-girl-lyrics']);
    assert.equal(await rp.locator('#si-find .lk-fill').count(), 0, 'Add Song saves with Save at the top');
    await rp.click('#si-save-btn');
    await waitForToast(rp, (t) => t.text.startsWith('American Girl added'));
  }

  if (!OLD) {
    assert.deepEqual(low, [], 'every label in the report reads at WCAG AA in dark and light');
    // What Sam sees on his phone.
    const sp = sam.page;
    await openSong(sp, 'Now');
    assert.deepEqual([await sp.inputValue('#si-bpm'), await sp.inputValue('#si-dur')], ['141', '2:57']);
    await closeSong(sp);
    await openSong(sp, 'Since U Been Gone');
    assert.equal(await sp.inputValue('#si-title-edit'), 'Since U Been Gone');
    assert.deepEqual([await sp.inputValue('#si-bpm'), await sp.inputValue('#si-dur')], ['131', '3:09']);
    assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  }
  await rich.ctx.close(); await sam.ctx.close();
});
