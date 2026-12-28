// Browser test: automatic song timing, from the search to the setlist total, on a 412 px phone.
// Rich (owner of a fictional band) adds songs the way he would on his Galaxy:
//   1. a song typed by hand (no recording) goes into a gig's setlist: "1 song · length needed";
//   2. Add Song → Find "Mira Holt Harbor Lights": eight results, each with its length; More results adds the next page;
//      he picks one → the chosen recording at the top with Change recording, Length filled from it ("Video runs
//      4:12 · used as the length"), Save in the header → "Harbor Lights added · 4:12" → reopened, it still says 4:12 → added to the
//      setlist, the total changes to "2 songs · 4:12 known · 1 untimed";
//   3. Save before the length arrives: the header Save waits ("Saving…") and the song is saved with its length;
//   4. the length lookup fails: a quiet "Couldn't get the recording length. Retry or type it." → Retry → filled;
//   5. a length he typed first is kept when he picks a recording ("Video runs 3:30 · your 5:00 is kept · Use 3:30");
//   (ST2 also: a song deleted from Songs and added again is matched by title; Type time in the setlist saves on Songs.)
//   6. a linked song saved without a time → Find missing times in the setlist: "Found 1 of 2 … 1 still needs a
//      time", the found time saved to the song and the total updated; the song with no recording stays listed.
//   7. Change recording returns to the same results and query; Add Song comes back as it was after a trip to
//      YouTube that reloaded the app.
//
// Shortcuts a customer can't take (named, per CLAUDE.md): accounts are made in the emulator; YouTube (search, oEmbed,
// video lengths) is answered by the test (page.route; its search answers 8 a page whatever was asked); MusicBrainz and
// GetSongBPM are unreachable in ST1 (the harness blocks outside hosts), so the song lookup finds nothing there (its official-audio search gets the same fake YouTube answer) and the video's runtime is used, sometimes slowly or with an error on purpose; the search key
// is injected (addInitScript) as a deploy would configure it; "Listen" is not followed to YouTube — the page is
// reloaded instead, as Android does when it drops a backgrounded tab. Everything else is tapping and typing.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Tide Six';
const CTX = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_ST_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-st-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const shot = async (page, name) => { await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();

// The fictional YouTube: 11 search results over two pages; lengths per video; oEmbed for pasted links.
const vid = (n) => ('Tide' + String(n).padStart(3, '0') + 'xyzw').slice(0, 11);
const SONGS = { 1: ['Mira Holt - Harbor Lights (Official Audio)', 'PT4M12S'], 9: ['Mira Holt - Old Pier Road', 'PT3M9S'], 13: ['Mira Holt - Northbound Train', 'PT3M5S'], 10: ['Mira Holt - Lantern Road', 'PT2M58S'], 11: ['Mira Holt - Salt Wind', 'PT3M30S'], 12: ['Mira Holt - Midnight Ferry', 'PT4M44S'] };
SONGS[16] = ['Harbor Lights - Mira Holt (1998 demo)', 'PT3M51S']; SONGS[17] = ['Harbor Lights (choir arrangement)', 'PT5M2S'];
for (let i = 2; i <= 8; i++) SONGS[i] = ['Mira Holt - Harbor Lights (cover ' + i + ')', 'PT3M' + (10 + i) + 'S'];
const yt = { lengths: 'ok', delay: 0, calls: [] };
async function fakeYouTube(page) {
  await page.route('https://www.googleapis.com/youtube/v3/search**', (route) => {
    const u = new URL(route.request().url());
    const ids = u.searchParams.get('pageToken') === 'P2' ? [9, 16, 17] : [1, 2, 3, 4, 5, 6, 7, 8];
    route.fulfill({ json: { nextPageToken: ids[0] === 1 ? 'P2' : undefined, items: ids.map((n) => ({ id: { videoId: vid(n) }, snippet: { title: SONGS[n][0], channelTitle: 'Mira Holt', thumbnails: { medium: { url: 'https://i.ytimg.com/vi/' + vid(n) + '/mqdefault.jpg' } } } })) } });
  });
  await page.route('https://www.googleapis.com/youtube/v3/videos**', async (route) => {
    const ids = new URL(route.request().url()).searchParams.get('id').split(',');
    yt.calls.push(ids);
    if (yt.delay) await new Promise((r) => setTimeout(r, yt.delay));
    if (yt.lengths === 'fail') return route.fulfill({ status: 503, json: { error: { message: 'backend error' } } });
    route.fulfill({ json: { items: ids.map((id) => { const n = Object.keys(SONGS).find((k) => vid(k) === id); return n ? { id, contentDetails: { duration: SONGS[n][1] } } : null; }).filter(Boolean) } });
  });
  await page.route('https://www.youtube.com/oembed**', (route) => {
    const id = (new URL(route.request().url()).searchParams.get('url').match(/v=([\w-]{11})/) || [])[1];
    const n = Object.keys(SONGS).find((k) => vid(k) === id);
    route.fulfill({ json: { title: n ? SONGS[n][0] : 'Unknown', author_name: 'Mira Holt', thumbnail_url: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' } });
  });
  await page.route('https://i.ytimg.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#2a3a55"/></svg>' }));
}
async function songsMenu(page, label) {
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: label }).first().click();
}
async function addSongOpen(page) {
  await songsMenu(page, 'Add new song');
  await page.waitForSelector('#song-info-modal.on #si-find .af-q');
}
async function openSongDetails(page, title) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', title); await page.waitForTimeout(400);
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().locator('.song-card-title').click();
  await page.waitForSelector('#song-info-modal.on #si-facts');
}
async function addToSetlist(page, title, setlist) {
  await openSongDetails(page, title);
  await page.click('#song-info-modal .sd-add-setlist');
  await page.locator('#oot-song-pick .sp-row', { hasText: setlist }).click();
  await page.click('#oot-song-pick .sp-add');   // ADD-DRAWER: nothing is written until Add
  await waitForToast(page, (x) => x.text === 'Added to ' + setlist );
  await page.click('#song-info-modal button[aria-label="Close song details"]');
}
const setTotal = async (page, setlist, want) => {
  await J.openTab(page, 'sets', '#sll');
  // want: a closed card's words. Open, the header leaves missing lengths to the card below it (request 494): no length known
  // is the count alone, some known is "at least".
  const open = want.replace(/ · lengths? needed$/, '').replace(/ · ([\d:]+ playing time) · \d+ needs? a length$/, ' · at least $1');
  await page.waitForFunction(([s, w, o]) => Array.from(document.querySelectorAll('#sll .slc')).some((c) => { if (!c.innerText.includes(s)) return false;
    const x = c.querySelector('.sl-time').textContent.replace(/\s+/g, ' ').trim(); return x === (c.classList.contains('expanded-setlist-header') ? o : w); }), [setlist, want, open], { timeout: 10000 });
  return flat(await page.locator('#sll .slc', { hasText: setlist }).first().innerText());
};
const lib = async (B) => Object.values(await listDocs(testEnv, `bands/${B}/library`));
// The "added" toast can come before the emulator has the write: wait (up to 5 s) until the song is there.
const libWith = async (B, title) => { for (let i = 0; i < 25; i++) { const L = await lib(B); if (L.some((s) => s.title === title)) return L; await new Promise((r) => setTimeout(r, 200)); } return lib(B); };
const details = async (B) => listDocs(testEnv, `bands/${B}/songDetails`).catch(() => ({}));

test('ST1 Song timing: picking a recording fills minutes and seconds, it is saved, reopened and counted in the setlist total; Save before the length arrives; a failed lookup with Retry; a typed length kept; Find missing times; Change recording and a reload keep the search', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('ST-rich', [], null, CTX);
  await rich.ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'test-key'; });
  const page = rich.page;
  await fakeYouTube(page);
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];

  // ── 1. A song typed by hand (no recording), in a gig's setlist: nothing to time it by yet. ──
  await addSongOpen(page);
  await page.fill('#si-title-edit', 'Paper Moon Waltz'); await page.fill('#si-artist-edit', 'The Fictionals');
  await page.click('#si-save-btn');
  await waitForToast(page, (t) => t.text === 'Paper Moon Waltz added');
  const g = plus(5);
  await J.addGig(page, { months: monthsFrom(g), day: g.getDate(), name: 'Harbor Night', venue: 'The Test Venue', settime: '8:00' });
  await J.openTab(page, 'sets', '#sll');
  await page.locator('#sll .oot-needsl .nsl-row', { hasText: 'Harbor Night' }).locator('.nsl-add').click();
  await page.waitForSelector('#r636-setlist-gig');
  await page.fill('#r636-setlist-name', 'Harbor Night set');
  await page.click('#r636-create-save');
  await waitForToast(page, (t) => t.text === 'Linked setlist created');
  await page.waitForSelector('.setlist-edit-x-r886', { state: 'visible', timeout: 10000 });
  await page.click('.setlist-edit-x-r886');
  await addToSetlist(page, 'Paper Moon Waltz', 'Harbor Night set');
  const t0 = await setTotal(page, 'Harbor Night set', '1 song · length needed');

  // ── 2. Find → results with lengths → More results → pick → Length 4:12 → header Save. ──
  await addSongOpen(page);
  const saveBox = await page.locator('#si-save-btn').boundingBox();
  assert.ok(saveBox && saveBox.y < 120 && saveBox.height >= 40, 'one compact Save in the header: ' + JSON.stringify(saveBox));
  assert.equal(await page.locator('#song-info-modal .oot-save-changes').count(), 0, 'no big Save at the bottom');
  const hits = await page.evaluate(() => ['#si-save-btn', '#song-info-modal .moh button[aria-label="Close song details"]'].map((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && !!e.closest(sel); }));
  assert.deepEqual(hits, [true, true], 'Save and Close each get their own taps (Close was drawn over Save)');
  await page.fill('#si-find .af-q', 'Mira Holt Harbor Lights');
  await page.click('#si-find .af-go');
  await page.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 8);
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#si-find .af-rlen')).every((s) => /^\d+:\d\d$/.test(s.textContent)), null, { timeout: 8000 });
  assert.equal(flat(await page.locator('#si-find .af-result').first().innerText()), 'Mira Holt - Harbor Lights (Official Audio) Mira Holt 4:12', 'each result shows its length');
  await page.click('#si-find .af-more');
  await page.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 11);
  assert.equal(await page.locator('#si-find .af-more').count(), 0, 'no More results after the last page');
  await shot(page, 'st1-a-results-with-lengths');
  await page.locator('#si-find .af-result').first().click();
  await page.waitForSelector('#si-find .af-chosen');
  await page.waitForFunction(() => document.getElementById('si-dur').value === '4:12', null, { timeout: 8000 });
  assert.equal(flat(await page.innerText('#si-dur-note')), '4:12 · from video · edit it for an intro, an outro or your own arrangement');
  assert.equal(await page.inputValue('#si-title-edit'), 'Harbor Lights');
  assert.equal(await page.inputValue('#si-artist-edit'), 'Mira Holt');
  assert.equal(await page.inputValue('#si-bpm'), '', 'BPM left blank: YouTube has no tempo');
  const chosen = await page.locator('#si-find .af-chosen').boundingBox();
  assert.ok(chosen.y < 300, 'the chosen recording sits near the top: ' + Math.round(chosen.y));
  assert.equal(await page.innerText('#si-find .af-change'), 'Change recording');
  await shot(page, 'st1-b-recording-chosen');
  // Change recording: the same query and the same results, then back to the same pick.
  await page.click('#si-find .af-change');
  await page.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 11);
  assert.equal(await page.inputValue('#si-find .af-q'), 'Mira Holt Harbor Lights', 'the query is kept');
  await page.locator('#si-find .af-result').first().click();
  await page.waitForSelector('#si-find .af-chosen');
  await page.click('#si-save-btn');
  await waitForToast(page, (t) => t.text === 'Harbor Lights added · 4:12');
  let L = await libWith(B, 'Harbor Lights');
  assert.equal(L.find((s) => s.title === 'Harbor Lights').dur, '4:12', 'saved with its minutes and seconds');
  // Reopened: still 4:12.
  await openSongDetails(page, 'Harbor Lights');
  assert.match(flat(await page.innerText('#song-info-modal')), /4:12/, 'Song details show the length');
  await page.click('#song-info-modal button[aria-label="Close song details"]');
  // In the setlist: the total changes.
  await addToSetlist(page, 'Harbor Lights', 'Harbor Night set');
  const t1 = await setTotal(page, 'Harbor Night set', '2 songs · 4:12 playing time · 1 needs a length');
  assert.notEqual(t0, t1, 'the setlist total changed');
  await shot(page, 'st1-c-setlist-total');

  // ── 3. Save before the length arrives: Save waits for it. ──
  yt.delay = 1800;
  await addSongOpen(page);
  await page.fill('#si-find .af-q', 'https://www.youtube.com/watch?v=' + vid(13));   // not in the search results, so its length isn't known yet
  await page.click('#si-find .af-go');
  await page.waitForFunction(() => document.getElementById('si-title-edit').value === 'Northbound Train', null, { timeout: 8000 });
  assert.equal(await page.inputValue('#si-dur'), '', 'the length is still on its way');
  await page.click('#si-save-btn');
  assert.equal(await page.innerText('#si-save-btn'), 'Saving…');
  await waitForToast(page, (t) => t.text === 'Northbound Train added · 3:05');
  yt.delay = 0;
  // The toast shows before the library read catches up on a busy machine: wait for the saved row.
  L = await lib(B);
  for (let i = 0; i < 60 && L.find((s) => s.title === 'Northbound Train')?.dur !== '3:05'; i++) { await page.waitForTimeout(250); L = await lib(B); }
  assert.equal(L.find((s) => s.title === 'Northbound Train')?.dur, '3:05');

  // ── 4. The lookup fails: a quiet explanation and Retry. ──
  yt.lengths = 'fail';
  await addSongOpen(page);
  await page.fill('#si-find .af-q', 'https://youtu.be/' + vid(10));
  await page.click('#si-find .af-go');
  await page.waitForSelector('#si-dur-note[data-state="fail"]', { timeout: 8000 });
  assert.equal(flat(await page.innerText('#si-dur-note')), "Couldn't get the recording length. Retry or type it.");
  await shot(page, 'st1-d-length-failed');
  yt.lengths = 'ok';
  await page.click('#si-dur-note .si-len-retry');
  await page.waitForFunction(() => document.getElementById('si-dur').value === '2:58', null, { timeout: 8000 });
  await page.click('#si-save-btn');
  await waitForToast(page, (t) => t.text === 'Lantern Road added · 2:58');

  // ── 5. A length typed first is his: picking a recording doesn't replace it. ──
  await addSongOpen(page);
  await page.fill('#si-dur', '5:00');
  await page.fill('#si-find .af-q', 'https://youtu.be/' + vid(11));
  await page.click('#si-find .af-go');
  await page.waitForSelector('#si-dur-note[data-state="ok"]', { timeout: 8000 });
  assert.equal(await page.inputValue('#si-dur'), '5:00', 'his 5:00 is kept');
  assert.equal(flat(await page.innerText('#si-dur-note')), 'Video runs 3:30 · your 5:00 is kept Use 3:30');
  await page.click('#si-save-btn');
  await waitForToast(page, (t) => t.text === 'Salt Wind added · 5:00');

  // ── 6. A linked song saved without a time (YouTube was down), then Find missing times in the setlist. ──
  yt.lengths = 'fail';
  await addSongOpen(page);
  await page.fill('#si-find .af-q', 'https://youtu.be/' + vid(12));
  await page.click('#si-find .af-go');
  await page.waitForSelector('#si-dur-note[data-state="fail"]', { timeout: 8000 });
  await page.click('#si-save-btn');
  await waitForToast(page, (t) => t.text === 'Midnight Ferry added');
  yt.lengths = 'ok';
  await addToSetlist(page, 'Midnight Ferry', 'Harbor Night set');
  await setTotal(page, 'Harbor Night set', '3 songs · 4:12 playing time · 2 need a length');
  await page.locator('#sll .slc', { hasText: 'Harbor Night set' }).first().click();
  await page.waitForSelector('.setlist-expanded-panel .sl-findtimes');
  assert.equal(await page.locator('.setlist-expanded-panel .sl-notime').count(), 2, 'the two untimed songs say "no length"');
  assert.equal(await page.locator('.setlist-expanded-panel .sl-addlen').count(), 0, 'no + Length on each row');
  await shot(page, 'st1-e-find-missing-times-bar');
  await page.click('.setlist-expanded-panel .sl-findtimes');
  await page.waitForSelector('#oot-findtimes .ft-found');
  assert.equal(flat(await page.innerText('#oot-findtimes .ft-sum')), "Found 1 of 2 from the songs' recordings and saved them. 1 still needs a length.");
  assert.equal(flat(await page.innerText('#oot-findtimes .ft-found')), "Midnight Ferry from the song's YouTube link 4:44", 'every found time says where it came from (TIMES-SRC)');
  assert.match(flat(await page.innerText('#oot-findtimes .ft-left')), /^Paper Moon Waltz no recording linked/);
  await shot(page, 'st1-f-find-missing-times');
  await page.click('#oot-findtimes .ft-close');
  await setTotal(page, 'Harbor Night set', '3 songs · 8:56 playing time · 1 needs a length');   // 4:12 + 4:44 = 8:56
  L = await lib(B);
  const ferry = L.find((s) => s.title === 'Midnight Ferry');
  const det = await details(B);
  assert.ok(ferry.dur === '4:44' || (det[ferry.id] || {}).dur === '4:44', 'the found time is saved to the song');
  const ferryRow = page.locator('.setlist-expanded-song', { hasText: 'Midnight Ferry' }).first();
  await ferryRow.waitFor();
  assert.match(flat(await ferryRow.innerText()), /Midnight Ferry.*4:44/, 'the found time appears on the existing setlist song line');
  assert.equal(await ferryRow.locator('.sl-notime').count(), 0, 'the setlist line no longer says no length');

  // The same connection works when the time is filled in Song details: the already-added setlist line and total
  // update immediately, and its missing-time control disappears.
  const paperRow = page.locator('.setlist-expanded-song', { hasText: 'Paper Moon Waltz' }).first();
  assert.equal(await paperRow.locator('.sl-notime').count(), 1);
  await paperRow.click();
  await page.waitForSelector('#song-info-modal.on #si-dur');
  await page.fill('#si-dur', '2:30');
  await page.click('#si-save-btn');
  await page.waitForFunction(() => {
    const row = Array.from(document.querySelectorAll('.setlist-expanded-song')).find((x) => x.textContent.includes('Paper Moon Waltz'));
    return row && row.textContent.includes('2:30') && !row.querySelector('.sl-notime');
  }, null, { timeout: 10000 });
  assert.equal(await page.locator('.setlist-expanded-panel .sl-notime').count(), 0, 'all no-time indicators are gone');
  assert.equal(await page.locator('.setlist-expanded-panel .sl-findtimes').count(), 0, 'Find missing lengths disappears when every line has a length');
  await setTotal(page, 'Harbor Night set', '3 songs · 11:26 playing time');

  // Scroll down in details, close, and reopen. The setlist stays open, but the song starts at its summary.
  const songModal = page.locator('#song-info-modal');
  const songBody = songModal.locator('#song-info-scroll-body');
  const closeDetails = songModal.getByRole('button', { name: 'Close song details' });
  await paperRow.click();
  // The redesigned page is short: at 915 px high its notes need no scrolling. With the keyboard up (a phone's page gets shorter;
  // here the window does) they do: tapping the notes brings the whole box above the keyboard.
  const tall = page.viewportSize();
  await songModal.locator('#si-notes').tap().catch(() => songModal.locator('#si-notes').click());
  await page.setViewportSize({ width: tall.width, height: 480 }); await page.waitForTimeout(700);
  const box = await page.evaluate(() => { const n = document.getElementById('si-notes').getBoundingClientRect(), b = document.getElementById('song-info-scroll-body'), v = b.getBoundingClientRect(); return { focus: document.activeElement.id, top: Math.round(n.top - v.top), under: Math.round(Math.min(v.bottom, innerHeight) - n.bottom), scrolled: b.scrollTop }; });
  assert.ok(box.focus === 'si-notes' && box.scrolled > 0 && box.top >= 0 && box.under >= 0, 'the notes being typed in are in view above the keyboard: ' + JSON.stringify(box));
  await songModal.locator('#si-rec-add').scrollIntoViewIfNeeded();
  assert.ok(await songBody.evaluate((el) => el.scrollTop > 0), 'the details are scrolled down');
  await page.setViewportSize(tall);
  await closeDetails.click();
  for (const row of [paperRow, ferryRow]) {
    await row.click();
    await songModal.locator('#si-facts').waitFor();
    assert.equal(await songBody.evaluate((el) => el.scrollTop), 0, 'details opens at the top');
    assert.equal(await songModal.locator('.sd-fact').count(), 0, 'SONG-EDITOR-ONE: no read-only summary repeating the fields');
    await closeDetails.click();
  }

  // ── 7. Add Song comes back as it was after the app reloaded on the way back from YouTube. ──
  await addSongOpen(page);
  await page.fill('#si-find .af-q', 'Mira Holt Harbor Lights');
  await page.click('#si-find .af-go');
  await page.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 8);
  await page.click('#si-find .af-more');
  await page.waitForFunction(() => document.querySelectorAll('#si-find .af-result').length === 11);
  await page.locator('#si-find .af-results').evaluate((el) => { el.scrollTop = 140; });
  const scrolled = await page.locator('#si-find .af-results').evaluate((el) => el.scrollTop);
  await page.fill('#si-notes', 'Try it in D');
  // ▶ Listen marks the draft as away; the trip itself isn't taken (named above): the app reloads instead.
  await page.evaluate(() => { window._openExternalUrl = () => {}; });
  await page.locator('#si-find .af-rlisten').nth(9).click();
  await page.reload();
  await page.waitForSelector('#song-info-modal.on #si-find .af-result', { timeout: 20000 });
  assert.equal(await page.inputValue('#si-find .af-q'), 'Mira Holt Harbor Lights', 'the query is back');
  assert.equal(await page.locator('#si-find .af-result').count(), 11, 'all the results are back, More results included');
  assert.equal(await page.inputValue('#si-notes'), 'Try it in D', 'his notes are back');
  const back = await page.locator('#si-find .af-results').evaluate((el) => el.scrollTop);
  assert.ok(Math.abs(back - scrolled) <= 4, 'the same place in the results: ' + back + ' vs ' + scrolled);
  await shot(page, 'st1-g-back-from-youtube');
  await page.click('#song-info-modal button[aria-label="Close song details"]');
  await rich.ctx.close();
});

// ST2 (Rich, Dec 8): Find missing times on a setlist whose songs have no recording linked. It used to stop at "no
// recording linked"; now it looks each one up online like Find details. MusicBrainz is answered by the test (page.route,
// fictional songs; the first request answers "busy" once, as MusicBrainz does at peak times).
const MB_REL = (title, type, date) => ({ title, status: 'Official', date, 'release-group': { 'primary-type': type, 'secondary-types': [] } });
const MB_REC = (id, title, ms, rel) => ({ id, score: 100, title, length: ms, 'artist-credit': [{ name: 'The Fictionals' }], releases: [rel] });
const MB_SONGS = {
  'lantern waltz': [MB_REC('st2-lw', 'Lantern Waltz', 201000, MB_REL('Lantern Waltz', 'Single', '1977'))],
  'harbor song': [MB_REC('st2-hs1', 'Harbor Song', 245000, MB_REL('Harbor Song', 'Single', '1979')), MB_REC('st2-hs2', 'Harbor Song', 340000, MB_REL('Long Nights', 'Album', '1981'))],
};
test('ST2 Find missing times looks up songs with no recording online: one clear match saved, two versions offered and the tapped one saved, an unknown song left to type', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('ST2-rich', [], null, CTX);
  const page = rich.page;
  let mbCalls = 0;
  await page.route('https://musicbrainz.org/ws/2/**', (route) => {
    mbCalls++;
    if (mbCalls === 1) return route.fulfill({ status: 503, json: { error: 'The MusicBrainz web server is currently busy.' } });
    const u = new URL(route.request().url());
    if (!/\/recording$/.test(u.pathname)) return route.fulfill({ json: { relations: [] } });
    const q = (u.searchParams.get('query') || '').toLowerCase();
    const k = Object.keys(MB_SONGS).find((t) => q.includes('"' + t + '"'));
    route.fulfill({ json: { recordings: k ? MB_SONGS[k] : [] } });
  });
  await J.startBand(rich, 'Rich', 'rich2@example.test', BAND);
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  for (const t of ['Lantern Waltz', 'Harbor Song', 'Unknown Tune']) {
    await addSongOpen(page);
    await page.fill('#si-title-edit', t); await page.fill('#si-artist-edit', 'The Fictionals');
    await page.click('#si-save-btn');
    await waitForToast(page, (x) => x.text.startsWith(t + ' added'));
  }
  const g = plus(6);
  await J.addGig(page, { months: monthsFrom(g), day: g.getDate(), name: 'Lantern Night', venue: 'The Test Venue', settime: '8:00' });
  await J.openTab(page, 'sets', '#sll');
  await page.locator('#sll .oot-needsl .nsl-row', { hasText: 'Lantern Night' }).locator('.nsl-add').click();
  await page.waitForSelector('#r636-setlist-gig');
  await page.fill('#r636-setlist-name', 'Lantern set');
  await page.click('#r636-create-save');
  await waitForToast(page, (t) => t.text === 'Linked setlist created');
  await page.waitForSelector('.setlist-edit-x-r886', { state: 'visible', timeout: 10000 });
  await page.click('.setlist-edit-x-r886');
  for (const t of ['Lantern Waltz', 'Harbor Song', 'Unknown Tune']) await addToSetlist(page, t, 'Lantern set');
  await setTotal(page, 'Lantern set', '3 songs · lengths needed');
  await page.locator('#sll .slc', { hasText: 'Lantern set' }).first().click();
  await page.click('.setlist-expanded-panel .sl-findtimes');
  await page.waitForSelector('#oot-findtimes .ft-choose', { timeout: 30000 });
  assert.equal(flat(await page.innerText('#oot-findtimes .ft-sum')), "Found 1 of 3 from the songs' recordings and online and saved them. 1 has more than one version: tap the one you play. 1 still needs a length.");
  assert.match(flat(await page.innerText('#oot-findtimes .ft-found')), /^Lantern Waltz from MusicBrainz .*3:21$/);
  const choose = page.locator('#oot-findtimes .ft-choose', { hasText: 'Harbor Song' });
  assert.deepEqual((await choose.locator('.ft-pick b').allInnerTexts()), ['4:05', '5:40'], 'the versions, earliest first');
  assert.match(flat(await page.innerText('#oot-findtimes .ft-left')), /^Unknown Tune no recording linked; No studio recording of this song found in MusicBrainz/);
  assert.ok(mbCalls >= 4, 'MusicBrainz was asked again after "busy"');
  await shot(page, 'st2-a-choose-version');
  await choose.locator('.ft-pick').first().click();
  await page.waitForFunction(() => /Found 2 of 3/.test((document.querySelector('#oot-findtimes .ft-sum') || {}).textContent || ''));
  assert.match(flat(await page.innerText('#oot-findtimes .ft-group')), /Harbor Song from MusicBrainz · you chose Harbor Song \(single, 1979\) 4:05/);
  await page.click('#oot-findtimes .ft-close');
  await setTotal(page, 'Lantern set', '3 songs · 7:26 playing time · 1 needs a length');   // 3:21 + 4:05
  const L2 = await lib(B), det = await details(B);
  const dur = (t) => { const s = L2.find((x) => x.title === t); return s.dur || (det[s.id] || {}).dur || ''; };
  assert.deepEqual([dur('Lantern Waltz'), dur('Harbor Song'), dur('Unknown Tune')], ['3:21', '4:05', ''], 'saved on the songs');

  // SET-LIB-MATCH (Rich, Dec 12: "by filling it in setlist will that fix the song in Songs?"): Unknown Tune is deleted
  // from Songs (the setlist keeps its copy) and added again. The setlist matches it by title, so Type time in the
  // setlist saves the length on the new Songs entry, not only on the setlist.
  await songsMenu(page, 'Delete songs');
  await page.locator('#delete-songs-list label', { hasText: 'Unknown Tune' }).locator('input').check();
  await page.locator('#delete-songs-modal button', { hasText: 'Delete selected' }).click();
  await page.click('#app-confirm-ok');
  for (let i = 0; i < 25 && (await lib(B)).some((x) => x.title === 'Unknown Tune'); i++) await page.waitForTimeout(200);
  await addSongOpen(page);
  await page.fill('#si-title-edit', 'Unknown Tune'); await page.fill('#si-artist-edit', 'The Fictionals');
  await page.click('#si-save-btn');
  await waitForToast(page, (x) => x.text.startsWith('Unknown Tune added'));
  const again = (await libWith(B, 'Unknown Tune')).find((x) => x.title === 'Unknown Tune');
  await J.openTab(page, 'sets', '#sll');
  if (!(await page.locator('.setlist-expanded-panel .sl-findtimes').isVisible())) await page.locator('#sll .slc', { hasText: 'Lantern set' }).first().click();   // it may still be open from before
  await page.click('.setlist-expanded-panel .sl-findtimes');
  const left = page.locator('#oot-findtimes .ft-left', { hasText: 'Unknown Tune' });
  await left.waitFor({ timeout: 30000 });
  assert.doesNotMatch(flat(await left.innerText()), /not in Songs/, 'the setlist finds it in Songs by its title');
  await left.locator('.ft-type').click();
  await page.waitForSelector('#app-prompt-input', { state: 'visible' });
  await page.fill('#app-prompt-input', '3:33');
  await page.click('#app-prompt-ok');
  await waitForToast(page, (x) => x.text === 'Unknown Tune: 3:33');
  let saved = '';
  for (let i = 0; i < 25 && !saved; i++) {
    const s2 = (await lib(B)).find((x) => x.id === again.id) || {}, d2 = (await details(B))[again.id] || {};
    saved = s2.dur || d2.dur || ''; if (!saved) await page.waitForTimeout(200);
  }
  assert.equal(saved, '3:33', 'typed in the setlist, saved on the song in Songs');
  await setTotal(page, 'Lantern set', '3 songs · 10:59 playing time');   // 3:21 + 4:05 + 3:33: every song timed
  await rich.ctx.close();
});


// ST3 (LOOK-ORIGINAL, Rich Dec 8): the official audio on YouTube settles what MusicBrainz can't. Same setlist as ST2,
// now with the band's YouTube key: Harbor Song's two studio versions are settled by the artist's "- Topic" track (5:41 →
// the 5:40 album version), Paper Kite (not in MusicBrainz) takes its label's "Official Audio" length, and Unknown Tune,
// whose only official track is live, still needs a time. Lantern Waltz, clear in MusicBrainz, spends no search.
// Shortcuts (named): as ST2, plus YouTube answered by the test (page.route) and the key injected (addInitScript).
const YT_AUDIO = {
  'harbor song': [['St3HarborLv', 'Harbor Song (Live at the Pier)', 'The Fictionals - Topic', 'PT6M2S'], ['St3HarborTp', 'Harbor Song', 'The Fictionals - Topic', 'PT5M41S']],
  'paper kite': [['St3KiteCovr', 'Paper Kite (Official Audio)', 'Someone Else Sings', 'PT3M30S'], ['St3KiteOffl', 'The Fictionals - Paper Kite (Official Audio)', 'Fictional Records', 'PT3M58S']],
  'unknown tune': [['St3UnknLive', 'Unknown Tune (Live)', 'The Fictionals - Topic', 'PT4M44S']],
};
test('ST3 Find missing times: the official audio on YouTube picks the version or gives the length; a live-only song still needs a time', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('ST3-rich', [], null, CTX);
  const page = rich.page;
  await rich.ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'test-key'; });
  await page.route('https://musicbrainz.org/ws/2/**', (route) => {
    const u = new URL(route.request().url());
    if (!/\/recording$/.test(u.pathname)) return route.fulfill({ json: { relations: [] } });
    const q = (u.searchParams.get('query') || '').toLowerCase();
    const k = Object.keys(MB_SONGS).find((t) => q.includes('"' + t + '"'));
    route.fulfill({ json: { recordings: k ? MB_SONGS[k] : [] } });
  });
  const searches = [];
  await page.route('https://www.googleapis.com/youtube/v3/search**', (route) => {
    const q = (new URL(route.request().url()).searchParams.get('q') || '').toLowerCase();
    searches.push(q);
    const k = Object.keys(YT_AUDIO).find((t) => q.includes(t));
    route.fulfill({ json: { items: (YT_AUDIO[k] || []).map(([id, title, ch]) => ({ id: { videoId: id }, snippet: { title, channelTitle: ch } })) } });
  });
  await page.route('https://www.googleapis.com/youtube/v3/videos**', (route) => {
    const ids = (new URL(route.request().url()).searchParams.get('id') || '').split(',');
    const all = Object.values(YT_AUDIO).flat();
    route.fulfill({ json: { items: ids.map((id) => all.find((v) => v[0] === id)).filter(Boolean).map((v) => ({ id: v[0], contentDetails: { duration: v[3] } })) } });
  });
  await J.startBand(rich, 'Rich', 'rich3@example.test', BAND);
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const titles = ['Lantern Waltz', 'Harbor Song', 'Paper Kite', 'Unknown Tune'];
  for (const t of titles) {
    await addSongOpen(page);
    await page.fill('#si-title-edit', t); await page.fill('#si-artist-edit', 'The Fictionals');
    await page.click('#si-save-btn');
    await waitForToast(page, (x) => x.text.startsWith(t + ' added'));
  }
  const g = plus(6);
  await J.addGig(page, { months: monthsFrom(g), day: g.getDate(), name: 'Kite Night', venue: 'The Test Venue', settime: '8:00' });
  await J.openTab(page, 'sets', '#sll');
  await page.locator('#sll .oot-needsl .nsl-row', { hasText: 'Kite Night' }).locator('.nsl-add').click();
  await page.waitForSelector('#r636-setlist-gig');
  await page.fill('#r636-setlist-name', 'Kite set');
  await page.click('#r636-create-save');
  await waitForToast(page, (t) => t.text === 'Linked setlist created');
  await page.waitForSelector('.setlist-edit-x-r886', { state: 'visible', timeout: 10000 });
  await page.click('.setlist-edit-x-r886');
  for (const t of titles) await addToSetlist(page, t, 'Kite set');
  await setTotal(page, 'Kite set', '4 songs · lengths needed');
  const before = searches.length;
  await page.locator('#sll .slc', { hasText: 'Kite set' }).first().click();
  await page.click('.setlist-expanded-panel .sl-findtimes');
  await page.waitForSelector('#oot-findtimes .ft-left', { timeout: 30000 });
  assert.equal(flat(await page.innerText('#oot-findtimes .ft-sum')), "Found 3 of 4 from the songs' recordings and online and saved them. 1 still needs a length.");
  const found = flat(await page.innerText('#oot-findtimes .ft-group'));
  assert.match(found, /Harbor Song from MusicBrainz · Studio recording on Long Nights \(album, 1981\), the same length as the official audio on YouTube 5:40/);
  assert.match(found, /Paper Kite from the official audio on YouTube \(Fictional Records\) 3:58/);
  assert.match(flat(await page.innerText('#oot-findtimes .ft-left')), /^Unknown Tune no recording linked; No studio recording/);
  assert.equal(await page.locator('#oot-findtimes .ft-choose').count(), 0, 'nothing left to choose');
  assert.deepEqual(searches.slice(before).sort(), ['the fictionals harbor song official audio', 'the fictionals paper kite official audio', 'the fictionals unknown tune official audio'], 'one search per unsettled song; none for Lantern Waltz');
  await shot(page, 'st3-official-audio');
  await page.click('#oot-findtimes .ft-close');
  await setTotal(page, 'Kite set', '4 songs · 12:59 playing time · 1 needs a length');   // 3:21 + 5:40 + 3:58
  const L2 = await lib(B), det = await details(B);
  const dur = (t) => { const s = L2.find((x) => x.title === t); return s.dur || (det[s.id] || {}).dur || ''; };
  assert.deepEqual(titles.map(dur), ['3:21', '5:40', '3:58', ''], 'saved on the songs');
  await rich.ctx.close();
});
