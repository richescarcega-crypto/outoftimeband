// Browser story SUG2: Suggest a song starts from the recording — one "Search YouTube or paste a link" field.
//
// Rich's ask (2026-12-03): paste a link and OOT fills in what it knows; search YouTube in the app; an editable
// preview for both; manual entry when lookup isn't available; what the musician already typed is kept; search
// running out of quota leaves suggestions usable; the same video already suggested → View suggestion and vote;
// the accepted recording becomes the song's Practice recording.
// Cases: an official release (search), a live cover uploaded by a fan (a youtu.be link copied from a Galaxy,
// "?si=…"), a link whose details can't be read, search over quota.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1` and the emulator test build; YouTube is not reached — its oEmbed
// and Data API answers are fixtures served to the page (the same JSON shapes YouTube returns); the search key is
// injected as the deploy would configure it (window.OOT_YT_SEARCH_KEY); opening a link is checked by the address
// the new tab asks for.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_SUGSEARCH_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'sugsearch') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-sugsearch-'));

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
// Fictional videos (11-character ids, as YouTube's).
const VIDEOS = {
  LiveCov3r01: { title: 'Valerie (Live at the Pier) | Night Owls cover', author_name: 'festivalfan88' },
  OffAud1o001: { title: 'Mira Holt – Northbound Train [Official Audio]', author_name: 'Holt Records' },
  TopicRad1o1: { title: 'Northbound Train (Radio Edit)', author_name: 'Mira Holt - Topic' },
  PlimNow0001: { title: 'The Plimsouls - Now (Official Audio)', author_name: 'The Plimsouls' },
  PlimLive001: { title: 'Now (Live 1983)', author_name: 'The Plimsouls - Topic' }
};
/** YouTube as the page sees it: oEmbed for a pasted link; the Data API search (or its quota error). */
async function fakeYouTube(page, { quota = false } = {}) {
  const searches = [];
  await page.route('https://www.youtube.com/oembed**', (route) => {
    const u = new URL(route.request().url()), id = /v=([A-Za-z0-9_-]{11})/.exec(u.searchParams.get('url') || '');
    const v = id && VIDEOS[id[1]];
    if (!v) return route.fulfill({ status: 404, body: 'Not Found' });
    return route.fulfill({ json: { title: v.title, author_name: v.author_name, thumbnail_url: `https://i.ytimg.com/vi/${id[1]}/hqdefault.jpg`, type: 'video' } });
  });
  await page.route('https://www.googleapis.com/youtube/v3/search**', (route) => {
    const u = new URL(route.request().url());
    searches.push({ q: u.searchParams.get('q'), key: u.searchParams.get('key'), type: u.searchParams.get('type') });
    if (quota) return route.fulfill({ status: 403, json: { error: { code: 403, message: 'The request cannot be completed because you have exceeded your quota.', errors: [{ reason: 'quotaExceeded', domain: 'youtube.quota' }] } } });
    const ids = /plimsouls|^now\b/i.test(u.searchParams.get('q') || '') ? ['PlimNow0001', 'PlimLive001'] : ['OffAud1o001', 'TopicRad1o1'];
    const items = ids.map((id) => ({ id: { kind: 'youtube#video', videoId: id }, snippet: { title: VIDEOS[id].title.replace('–', '&ndash;'), channelTitle: VIDEOS[id].author_name, thumbnails: { medium: { url: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` } } } }));
    return route.fulfill({ json: { kind: 'youtube#searchListResponse', items } });
  });
  await page.route('https://i.ytimg.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#333"/></svg>' }));
  return searches;
}
async function openSuggest(page) {
  if (!(await page.locator('#oot-sugg .sg-card').count())) {
    await J.openTab(page, 'songs', '#songs-menu-btn');
    await page.click('#songs-menu-btn');
    await page.locator('.ss-sugg').click();
    await page.waitForSelector('#oot-sugg .sg-card');
  }
  if (await page.locator('#oot-sugg .sg-new').count()) await page.click('#oot-sugg .sg-new');
  await page.waitForSelector('#oot-sugg .sg-find');
}
const val = (page, sel) => page.inputValue('#oot-sugg ' + sel);
const rowOf = (page, title) => page.locator('#oot-sugg .sg-row', { has: page.locator('.sg-t', { hasText: title }) });

test('SUG2 Search YouTube or paste a link: a live cover pasted from a Galaxy (artist asked, note kept); an official release found by search; the same video spotted; search over quota and a link with no details still suggest; accepted → the exact Practice recording', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rowan = await J.phone('SUG2-rowan', [], null, CTX), dana = await J.phone('SUG2-dana', [], null, CTX);
  // Rich's deploy has a YouTube search key; Dana's phone gets the same page, but this test starts her without one
  // to prove paste-and-fill needs no key at all.
  await rowan.ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'test-key'; });
  const rowanSearches = await fakeYouTube(rowan.page);
  await fakeYouTube(dana.page);
  await J.startBand(rowan, 'Rowan', 'rowan@example.test', BAND);
  await J.join(dana, await J.inviteLink(rowan.page), 'Dana', 'dana@example.test', BAND);
  const dp = dana.page, rp = rowan.page;

  // 1. Dana: types her note first, then pastes the link she copied in the YouTube app (youtu.be + ?si=).
  await openSuggest(dp);
  assert.equal((await dp.innerText('#oot-sugg label[for="sg-find-q"]')).trim(), 'Search YouTube or paste a link', 'the search box has a visible label');
  await dp.fill('#oot-sugg .sg-note', 'Listen to the ending at 3:12');
  await dp.fill('#oot-sugg .sg-find', 'https://youtu.be/LiveCov3r01?si=AbC123xyz_Q');
  await dp.click('#oot-sugg .sg-find-go');
  await dp.waitForSelector('#oot-sugg .sg-preview');
  // The preview shows at once; the video's title and channel arrive a moment later.
  await dp.waitForFunction(() => /Valerie \(Live at the Pier\) \| Night Owls cover[\s\S]*festivalfan88/.test((document.querySelector('#oot-sugg .sg-preview') || {}).innerText || ''), null, { timeout: 10000 });
  assert.equal(await val(dp, '.sg-title'), 'Valerie');
  assert.equal(await val(dp, '.sg-artist'), '', 'a fan\'s channel is not the artist: left for Dana');
  assert.match(await dp.getAttribute('#oot-sugg .sg-artist', 'placeholder'), /Who recorded it/);
  assert.equal(await val(dp, '.sg-version'), 'Live at the Pier', 'the version is kept with the recording');
  assert.equal(await val(dp, '.sg-note'), 'Listen to the ending at 3:12', 'what she typed first is kept');
  await dp.fill('#oot-sugg .sg-artist', 'Amy Winehouse');
  await shot(dp, 'sug2-a-dana-pasted-preview');
  await dp.click('#oot-sugg .sg-save');
  await rowOf(dp, 'Valerie').waitFor();
  assert.match(await rowOf(dp, 'Valerie').innerText(), /Amy Winehouse · Live at the Pier/);
  const sDana = Object.values(await listDocs(testEnv, Object.keys(await listDocs(testEnv, 'bands')).map((b) => `bands/${b}/suggestions`)[0]));
  assert.deepEqual([sDana[0].videoId, sDana[0].ref, sDana[0].refChannel], ['LiveCov3r01', 'https://www.youtube.com/watch?v=LiveCov3r01', 'festivalfan88'], 'the exact recording, as a plain link');

  // 2. Rich: searches in the app → picks the official release → Song and Artist filled from its title.
  await openSuggest(rp);
  await rp.fill('#oot-sugg .sg-find', 'Northbound Train');
  await rp.click('#oot-sugg .sg-find-go');
  await rp.waitForSelector('#oot-sugg .sg-result');
  assert.equal(await rp.locator('#oot-sugg .sg-result').count(), 2);
  assert.deepEqual(rowanSearches[0], { q: 'Northbound Train', key: 'test-key', type: 'video' });
  assert.match(await rp.locator('#oot-sugg .sg-result').first().innerText(), /Mira Holt – Northbound Train \[Official Audio\][\s\S]*Holt Records/, 'titles read as text (no &ndash;)');
  await shot(rp, 'sug2-b-rowan-search-results');
  await rp.locator('#oot-sugg .sg-result').first().click();
  await rp.waitForSelector('#oot-sugg .sg-preview');
  assert.deepEqual([await val(rp, '.sg-title'), await val(rp, '.sg-artist'), await val(rp, '.sg-version')], ['Northbound Train', 'Mira Holt', '']);
  // He changes his mind: the Radio Edit (the artist's own Topic channel). His edit to the Song name stays.
  await rp.fill('#oot-sugg .sg-title', 'Northbound Train (short)');
  await rp.click('#oot-sugg .sg-unpick');
  await rp.click('#oot-sugg .sg-find-go');
  await rp.locator('#oot-sugg .sg-result').nth(1).click();
  await rp.waitForSelector('#oot-sugg .sg-preview');
  assert.deepEqual([await val(rp, '.sg-title'), await val(rp, '.sg-artist'), await val(rp, '.sg-version')], ['Northbound Train (short)', 'Mira Holt', 'Radio Edit'], 'his typed Song name is kept; the version follows the recording');
  await rp.click('#oot-sugg .sg-save');
  await rowOf(rp, 'Northbound Train (short)').waitFor();

  // 3. The same live cover again (a different form of the same link): View suggestion and vote, no second copy.
  await openSuggest(rp);
  await rp.fill('#oot-sugg .sg-find', 'https://www.youtube.com/watch?v=LiveCov3r01&t=192s');
  await rp.click('#oot-sugg .sg-find-go');
  await rp.waitForSelector('#oot-sugg .sg-dup');
  assert.match(await rp.innerText('#oot-sugg .sg-dup'), /Already suggested by Dana/);
  assert.ok(await rp.isDisabled('#oot-sugg .sg-save'), 'no second copy of the same recording');
  await shot(rp, 'sug2-c-rowan-same-video');
  await rp.click('#oot-sugg .sg-dup-view');
  await rp.waitForSelector('#oot-sugg .sg-row.sg-focus');
  await rp.locator('#oot-sugg .sg-row.sg-focus .sg-yes').click();
  await rp.waitForFunction(() => /👍 2/.test((document.querySelector('#oot-sugg .sg-row.sg-focus .sg-yes') || {}).innerText || ''));
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${Object.keys(await listDocs(testEnv, 'bands'))[0]}/suggestions`)).length, 2);

  // 4. Search over today's quota: said plainly; the form and what he typed stay; a pasted link still works,
  //    and a link whose details can't be read still suggests with what he types.
  await rp.unroute('https://www.googleapis.com/youtube/v3/search**');
  await rp.route('https://www.googleapis.com/youtube/v3/search**', (route) => route.fulfill({ status: 403, json: { error: { code: 403, errors: [{ reason: 'quotaExceeded' }] } } }));
  if (await rp.locator('#oot-sugg .sg-cancel').count()) await rp.click('#oot-sugg .sg-cancel');
  await openSuggest(rp);
  await rp.fill('#oot-sugg .sg-note', 'Great for the second set');
  await rp.fill('#oot-sugg .sg-find', 'Harbor Moon');
  await rp.click('#oot-sugg .sg-find-go');
  await rp.waitForFunction(() => /today's limit/.test((document.querySelector('#oot-sugg .sg-msg') || {}).innerText || ''));
  assert.equal(await val(rp, '.sg-note'), 'Great for the second set');
  await rp.fill('#oot-sugg .sg-find', 'https://youtu.be/NoInfo00001');
  await rp.click('#oot-sugg .sg-find-go');
  await rp.waitForFunction(() => /Couldn't read/.test((document.querySelector('#oot-sugg .sg-msg') || {}).innerText || ''));
  assert.ok(await rp.locator('#oot-sugg .sg-preview').count(), 'the link is still the recording');
  await rp.fill('#oot-sugg .sg-title', 'Harbor Moon');
  await rp.fill('#oot-sugg .sg-artist', 'Juno Vale');
  await rp.click('#oot-sugg .sg-save');
  await rowOf(rp, 'Harbor Moon').waitFor();

  // 5. Rich accepts Dana's live cover: Song details' Practice recording is that exact video.
  await rowOf(rp, 'Valerie').locator('.sg-accept').click();
  await rp.waitForSelector('#song-info-modal.on .sd-practice:not([disabled])', { timeout: 15000 });
  const asked = []; const onReq = (r) => { if (/youtube\.com\/watch/.test(r.url())) asked.push(r.url()); };
  rowan.ctx.on('request', onReq);
  const [ext] = await Promise.all([rowan.ctx.waitForEvent('page', { timeout: 5000 }), rp.click('#song-info-modal .sd-practice')]);
  await rp.waitForTimeout(500); rowan.ctx.off('request', onReq);
  assert.equal(asked[0], 'https://www.youtube.com/watch?v=LiveCov3r01', 'the version the band voted for');
  await ext.close();
  await shot(rp, 'sug2-d-accepted-practice');
  await rowan.ctx.close(); await dana.ctx.close();
});

// SUG3 (Rich's Galaxy, staging 0b11bc6, Android Chrome portrait): Find took almost the whole row and the search box was
// squeezed to a sliver, so a typed search couldn't be seen; Song + Artist filled in and Find gave the empty-search
// message. Now: a labelled box with most of the row (Find wraps below on the narrowest phones), real taps and typing,
// Find uses Song + Artist when the box is empty, and a pasted youtu.be link still fills in the details.
// Shortcuts: as SUG2 (YouTube answers are fixtures; the search key is injected as a deploy with youtube.json sets it).
for (const [label, vp] of [['Galaxy 360', { width: 360, height: 780 }], ['Galaxy 384', { width: 384, height: 832 }], ['narrow 320', { width: 320, height: 640 }]]) {
  test(`SUG3 ${label}: the search box is labelled and wide enough to read; typing "Now The Plimsouls" searches; Song + Artist search when the box is empty; a youtu.be link fills the details`, async () => {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const rowan = await J.phone('SUG3-' + vp.width, [], null, { viewport: vp, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await rowan.ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'test-key'; });
    const searches = await fakeYouTube(rowan.page);
    await J.startBand(rowan, 'Rowan', 'rowan@example.test', BAND);
    const p = rowan.page;
    await openSuggest(p);
    // PROBE (read-only): the box, Find and the row, as laid out on this screen.
    const box = await p.evaluate(() => {
      const r = (s) => document.querySelector('#oot-sugg ' + s).getBoundingClientRect();
      const lab = document.querySelector('#oot-sugg label[for="sg-find-q"]');
      return { input: r('.sg-find').width, inputTop: r('.sg-find').top, go: r('.sg-find-go').width, goTop: r('.sg-find-go').top, row: r('.sg-find-row').width, label: lab ? lab.innerText.trim() : '', labelShown: !!lab && lab.getBoundingClientRect().height > 0 };
    });
    assert.equal(box.label, 'Search YouTube or paste a link'); assert.ok(box.labelShown);
    assert.ok(box.input >= Math.min(220, box.row) - 1 && box.input >= box.row * 0.6, 'the search box has most of the row: ' + JSON.stringify(box));
    assert.ok(box.go >= 44, 'Find is still a full-size tap target: ' + JSON.stringify(box));
    if (box.goTop > box.inputTop + 10) assert.ok(box.input >= box.row - 1, 'when Find wraps below, the box has the whole row');
    // Tap the box and type, as on the phone.
    await p.tap('#oot-sugg .sg-find');
    await p.keyboard.type('Now The Plimsouls');
    assert.equal(await val(p, '.sg-find'), 'Now The Plimsouls');
    assert.ok(await p.$eval('#oot-sugg .sg-find', (el) => el.scrollWidth <= el.clientWidth + 1), 'the whole query is visible in the box');
    await shot(p, `sug3-${vp.width}-a-typed`);
    await p.tap('#oot-sugg .sg-find-go');
    await p.waitForSelector('#oot-sugg .sg-result');
    assert.deepEqual(searches.at(-1), { q: 'Now The Plimsouls', key: 'test-key', type: 'video' });
    assert.match(await p.locator('#oot-sugg .sg-result').first().innerText(), /The Plimsouls - Now/);
    await shot(p, `sug3-${vp.width}-b-results`);
    // Empty search box, Song and Artist typed → Find searches for those, and shows what it searched.
    await p.tap('#oot-sugg .sg-cancel'); await openSuggest(p);
    await p.tap('#oot-sugg .sg-title'); await p.keyboard.type('Now');
    await p.tap('#oot-sugg .sg-artist'); await p.keyboard.type('The Plimsouls');
    assert.equal(await val(p, '.sg-find'), '');
    await p.tap('#oot-sugg .sg-find-go');
    await p.waitForSelector('#oot-sugg .sg-result');
    assert.equal(searches.at(-1).q, 'Now The Plimsouls');
    assert.equal(await val(p, '.sg-find'), 'Now The Plimsouls', 'the box shows what was searched');
    assert.doesNotMatch(await p.innerText('#oot-sugg'), /Type a song/);
    await p.locator('#oot-sugg .sg-result').first().tap();
    await p.waitForSelector('#oot-sugg .sg-preview');
    assert.deepEqual([await val(p, '.sg-title'), await val(p, '.sg-artist')], ['Now', 'The Plimsouls'], 'what he typed is kept');
    // A youtu.be link copied from the Galaxy still fills in the details.
    await p.tap('#oot-sugg .sg-cancel'); await openSuggest(p);
    await p.tap('#oot-sugg .sg-find');
    await p.keyboard.insertText('https://youtu.be/PlimNow0001?si=GalaxyCopy_1');
    await p.tap('#oot-sugg .sg-find-go');
    await p.waitForFunction(() => /The Plimsouls - Now \(Official Audio\)/.test((document.querySelector('#oot-sugg .sg-preview') || {}).innerText || ''), null, { timeout: 10000 });
    assert.deepEqual([await val(p, '.sg-title'), await val(p, '.sg-artist')], ['Now', 'The Plimsouls']);
    await shot(p, `sug3-${vp.width}-c-pasted`);
    // Nothing anywhere: the message says all three ways.
    await p.tap('#oot-sugg .sg-cancel'); await openSuggest(p);
    await p.tap('#oot-sugg .sg-find-go');
    assert.match(await p.innerText('#oot-sugg .sg-msg'), /Type a song and artist to search for, paste a YouTube link, or fill in Song and Artist below/);
    await rowan.ctx.close();
  });
}

test('SUG4 no search key (staging today): typing a song says search isn\'t set up; a pasted link still works', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rowan = await J.phone('SUG4', [], null, { viewport: { width: 360, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const searches = await fakeYouTube(rowan.page);
  await J.startBand(rowan, 'Rowan', 'rowan@example.test', BAND);
  const p = rowan.page;
  await openSuggest(p);
  await p.tap('#oot-sugg .sg-find'); await p.keyboard.type('Now The Plimsouls');
  await p.tap('#oot-sugg .sg-find-go');
  await p.waitForSelector('#oot-sugg .sg-msg');
  assert.match(await p.innerText('#oot-sugg .sg-msg'), /Search isn't set up yet — paste a YouTube link, or fill in the song below/);
  assert.equal(searches.length, 0, 'no search is sent without a key');
  await p.fill('#oot-sugg .sg-find', 'https://youtu.be/PlimNow0001?si=GalaxyCopy_1');
  await p.tap('#oot-sugg .sg-find-go');
  await p.waitForFunction(() => /The Plimsouls - Now/.test((document.querySelector('#oot-sugg .sg-preview') || {}).innerText || ''), null, { timeout: 10000 });
  assert.equal(await val(p, '.sg-title'), 'Now');
  await rowan.ctx.close();
});

// SUG5 (Rich, Dec 6): the Songs ⋮ menu has two items. "Suggest a song" opens the form at once with the search field ready;
// Cancel goes back to Songs. "Song suggestions" opens Pending, History one tap away, and shows how many wait for you.
test('SUG5 Songs ⋮: Suggest a song opens the form with the search ready (Cancel back to Songs); Song suggestions (1) opens Pending, History one tap away', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rowan = await J.phone('SUG5-rowan', [], null, CTX), dana = await J.phone('SUG5-dana', [], null, CTX);
  await fakeYouTube(rowan.page); await fakeYouTube(dana.page);
  await J.startBand(rowan, 'Rowan', 'rowan5@example.test', BAND);
  await J.join(dana, await J.inviteLink(rowan.page), 'Dana', 'dana5@example.test', BAND);
  const dp = dana.page, rp = rowan.page;
  const menu = async (page) => { await J.openTab(page, 'songs', '#songs-menu-btn'); await page.click('#songs-menu-btn'); await page.waitForSelector('.ss-sugg'); };
  // Dana: two items; nothing waiting yet.
  await menu(dp);
  assert.match((await dp.innerText('.ss-suggest')).replace(/\s+/g, ' '), /Suggest a song/);
  assert.match((await dp.innerText('.ss-sugg')).replace(/\s+/g, ' '), /Song suggestions Pending and History/);
  await dp.click('.ss-suggest');
  await dp.waitForSelector('#oot-sugg .sg-card[data-view="form"]');
  assert.equal(await dp.evaluate(() => document.activeElement && document.activeElement.id), 'sg-find-q', 'the search field is ready to type in');
  await dp.click('#oot-sugg .sg-cancel');
  assert.equal(await dp.locator('#oot-sugg').count(), 0, 'Cancel goes back to Songs');
  assert.ok(await dp.isVisible('#song-search'));
  // Suggest one.
  await menu(dp); await dp.click('.ss-suggest');
  await dp.waitForSelector('#oot-sugg .sg-find');
  await dp.fill('#oot-sugg .sg-find', 'https://youtu.be/LiveCov3r01');
  await dp.click('#oot-sugg .sg-find-go');
  await dp.waitForSelector('#oot-sugg .sg-preview');
  await dp.fill('#oot-sugg .sg-artist', 'Amy Winehouse');
  await dp.click('#oot-sugg .sg-save');
  await rowOf(dp, 'Valerie').waitFor();
  assert.equal(await dp.getAttribute('#oot-sugg .sg-card', 'data-view'), 'pending', 'sent: the new suggestion in Pending');
  // Rich: Song suggestions (1), one to review; Pending first, History one tap away.
  await menu(rp);
  await rp.waitForSelector('.ss-sugg .oot-count', { timeout: 15000 });
  if (process.env.OOT_ATTN_OUT) await rp.screenshot({ path: process.env.OOT_ATTN_OUT + '/songs-menu-count.png' });
  assert.match((await rp.innerText('.ss-sugg')).replace(/\s+/g, ' '), /Song suggestions ?1 1 to review · Pending and History/);
  // ATTN-RED (Rich, Dec 12): the waiting number is a red count, the same red as Chat's unread badge.
  assert.equal(await rp.$eval('.ss-sugg .oot-count', (e) => getComputedStyle(e).backgroundColor), 'rgb(217, 38, 56)');
  await rp.click('.ss-sugg');
  await rp.waitForSelector('#oot-sugg .sg-card[data-view="pending"]');
  assert.equal(await rp.getAttribute('#oot-sugg .sg-tabs [data-v="pending"]', 'aria-pressed'), 'true');
  await rowOf(rp, 'Valerie').waitFor();
  // SUGG-ART (Rich, Dec 12): the album art is the Listen button, with a red play badge; no separate "Listen" pill.
  const art = rowOf(rp, 'Valerie').locator('.sg-art.sg-listen');
  assert.equal(await art.getAttribute('aria-label'), 'Listen to Valerie on YouTube');
  assert.equal(await art.locator('.sg-play').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(255, 0, 51)');
  assert.ok((await art.boundingBox()).width >= 70, 'big enough to tap');
  assert.doesNotMatch(await rowOf(rp, 'Valerie').innerText(), /Listen/);
  if (process.env.OOT_ATTN_OUT) await rp.screenshot({ path: process.env.OOT_ATTN_OUT + '/sugg-art.png' });
  await rp.click('#oot-sugg .sg-tabs [data-v="history"]');
  await rp.waitForSelector('#oot-sugg .sg-card[data-view="history"]');
  assert.match(await rp.innerText('#oot-sugg'), /Nothing accepted or declined yet/);
  await rp.click('#oot-sugg .sg-close');
  await dp.click('#oot-sugg .sg-close');

  // Dana has already voted on her own suggestion. Her notice appears only when Rich submits a different song.
  await J.openTab(dp, 'home', '#home-menu-btn');
  assert.equal(await dp.isVisible('#home-suggestion-notice'), false);
  await menu(rp); await rp.click('.ss-suggest');
  await rp.fill('#oot-sugg .sg-title', 'Night Market');
  await rp.fill('#oot-sugg .sg-artist', 'Fictional Fridays');
  await rp.click('#oot-sugg .sg-save');
  await rowOf(rp, 'Night Market').waitFor();
  const voteNotice = dp.getByRole('button', { name: '1 song suggestion needs your vote', exact: true });
  await voteNotice.waitFor();
  await voteNotice.click();
  await rowOf(dp, 'Night Market').locator('.sg-yes').click();
  await dp.waitForFunction(() => document.getElementById('home-suggestion-notice').hidden);
  await rp.click('#oot-sugg .sg-close');
  await J.openTab(rp, 'home', '#home-menu-btn');
  // Request 149: everyone (Rich and Dana) has voted on both, so both are the leader's call now: "to decide".
  await rp.getByRole('button', { name: '2 song suggestions to decide', exact: true }).waitFor();
  await rowan.ctx.close(); await dana.ctx.close();
});
