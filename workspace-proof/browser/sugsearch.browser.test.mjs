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
  TopicRad1o1: { title: 'Northbound Train (Radio Edit)', author_name: 'Mira Holt - Topic' }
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
    const items = ['OffAud1o001', 'TopicRad1o1'].map((id) => ({ id: { kind: 'youtube#video', videoId: id }, snippet: { title: VIDEOS[id].title.replace('–', '&ndash;'), channelTitle: VIDEOS[id].author_name, thumbnails: { medium: { url: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` } } } }));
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
  const rich = await J.phone('SUG2-rich', [], null, CTX), dana = await J.phone('SUG2-dana', [], null, CTX);
  // Rich's deploy has a YouTube search key; Dana's phone gets the same page, but this test starts her without one
  // to prove paste-and-fill needs no key at all.
  await rich.ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'test-key'; });
  const richSearches = await fakeYouTube(rich.page);
  await fakeYouTube(dana.page);
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', BAND);
  const dp = dana.page, rp = rich.page;

  // 1. Dana: types her note first, then pastes the link she copied in the YouTube app (youtu.be + ?si=).
  await openSuggest(dp);
  assert.equal(await dp.getAttribute('#oot-sugg .sg-find', 'placeholder'), 'Search YouTube or paste a link');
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
  assert.deepEqual(richSearches[0], { q: 'Northbound Train', key: 'test-key', type: 'video' });
  assert.match(await rp.locator('#oot-sugg .sg-result').first().innerText(), /Mira Holt – Northbound Train \[Official Audio\][\s\S]*Holt Records/, 'titles read as text (no &ndash;)');
  await shot(rp, 'sug2-b-rich-search-results');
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
  await shot(rp, 'sug2-c-rich-same-video');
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
  rich.ctx.on('request', onReq);
  const [ext] = await Promise.all([rich.ctx.waitForEvent('page', { timeout: 5000 }), rp.click('#song-info-modal .sd-practice')]);
  await rp.waitForTimeout(500); rich.ctx.off('request', onReq);
  assert.equal(asked[0], 'https://www.youtube.com/watch?v=LiveCov3r01', 'the version the band voted for');
  await ext.close();
  await shot(rp, 'sug2-d-accepted-practice');
  await rich.ctx.close(); await dana.ctx.close();
});
