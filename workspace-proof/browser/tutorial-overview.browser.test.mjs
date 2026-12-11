// Browser story TUT0: the overview "See what your band can do with Out of Time" (about 90 s), as two people do it.
// One show, from booking to the night, for a fictional band with its own identity (Harbor Street Band: an original
// logo and stage picture, uploaded through the app). Pat (leader) opens Friday's show from Home; Sam (bass) picks one
// exact recording and suggests it; Pat accepts it, adds it to Friday's set, drags it up and saves (the set's total
// playing time shows); Pat confirms the rehearsal night Sam answered; makes the show's flyer, saves and shares it; posts
// the new start time in band chat and taps Update gig; on Sam's phone: Open gig, the new time, Got it, the setlist.
// Every quoted button is checked against the screen. Each scene shows its result; menu navigation happens off camera.
//
// OOT_RECORD_TUTORIAL=1 records it at the pace of its narration (docs/.../samples/tutorials/overview/script.json;
// OOT_TUTORIAL_NARRATION = the narration dir from tools/tutorials/narrate.py) and cuts overview.mp4 + .vtt + .json.
//
// Shortcuts (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build stand in for staging; phones are emulated (412×770);
//   - off camera, through the app's own screens: both accounts, the band, its logo and Home photo (files handed to the
//     picker with setInputFiles), Quick paste of seven songs with their recordings, Find missing times, Sam's
//     invitation, the gig, Friday's setlist, the rehearsal proposal and Sam's answers, Sam's search, and the menu
//     taps between scenes; the invitation link is handed from one phone to the other by the test;
//   - YouTube (search, oEmbed, video length) is answered by the test with fictional recordings (page.route), and the
//     search key is injected (addInitScript) as a deploy would configure it;
//   - the setlist reorder is a mouse drag standing in for a finger;
//   - footage only, never in the plain run: tap rings, a gold outline on the control about to be tapped (drawn with
//     page.evaluate), name labels added in the cut, and a stand-in navigator.share so the Share button a Galaxy shows
//     also appears.
import { performLessonTap, pointerStyle } from './tutorial-action.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, startWatchedPage, pageErrors, waitForToast, editorSongIds, dragSong } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const RECORD = process.env.OOT_RECORD_TUTORIAL === '1';
const OUT = path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tutorials', 'overview');
const SCRIPT = JSON.parse(fs.readFileSync(path.join(OUT, 'script.json'), 'utf8'));
const NARR = process.env.OOT_TUTORIAL_NARRATION || '';
const DURS = NARR && fs.existsSync(path.join(NARR, 'durations.json')) ? JSON.parse(fs.readFileSync(path.join(NARR, 'durations.json'), 'utf8')) : {};
const VOICES = Object.keys(DURS);
const LINE = Object.fromEntries(SCRIPT.lines.map((l) => [l.id, l]));
const dur = (id) => Math.max(0, ...VOICES.map(v => DURS[v][id] || 0)) || LINE[id].text.split(/\s+/).length / 2.6;
const VID = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-tut0-'));
const W = 824, H = 1540, BAND_H = 250;
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const VCTX = RECORD ? Object.assign({}, CTX, { recordVideo: { dir: VID, size: { width: W / 2, height: H / 2 } } }) : CTX;
const BAND = SCRIPT.band;
const ART = path.join(OUT, 'art');
const SONGS = [['September', 'Earth, Wind & Fire'], ['Superstition', 'Stevie Wonder'], ['Valerie', 'Amy Winehouse'], ['Proud Mary', 'Creedence Clearwater Revival'], ['Mustang Sally', 'Wilson Pickett'], ['Uptown Funk', 'Mark Ronson'], ['Get Lucky', 'Daft Punk']];
const SONG = { id: 'HarbLite001', title: 'Harbor Lights', artist: 'Mira Holt', yt: 'Mira Holt – Harbor Lights (Live at the Pier)', channel: 'Mira Holt', len: 'PT4M12S' };
const OTHER = { id: 'HarbLite002', yt: 'Harbor Lights (Official Audio)', channel: 'Mira Holt - Topic', len: 'PT3M48S' };
const FOOTAGE = `addEventListener('pointerdown', function (e) {
  var d = document.createElement('div');
  d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:' + (e.clientX - 26) + 'px;top:' + (e.clientY - 26) + 'px;width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.35);border:3px solid rgba(255,215,94,.95);transition:transform .6s ease-out,opacity .6s ease-out;';
  (document.body || document.documentElement).appendChild(d);
  setTimeout(function () { d.style.transform = 'scale(1.7)'; d.style.opacity = '0'; }, 150);
  setTimeout(function () { d.remove(); }, 900);
}, true);
if (!navigator.share) navigator.share = function () { return Promise.resolve(); };
document.addEventListener('DOMContentLoaded', function () {
  var st = document.createElement('style');
  st.textContent = '@keyframes __tick{from{transform:translateX(0)}to{transform:translateX(-2px)}}@keyframes __pulse{0%,100%{box-shadow:0 0 0 3px rgba(255,215,94,.95),0 0 0 9px rgba(255,215,94,.25)}50%{box-shadow:0 0 0 3px rgba(255,215,94,.95),0 0 0 15px rgba(255,215,94,.08)}}';
  st.textContent += ${JSON.stringify(pointerStyle)};
  document.head.appendChild(st);
  var k = document.createElement('div'); k.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:.02;z-index:2147483647;pointer-events:none;animation:__tick 1s steps(10) infinite'; document.body.appendChild(k);
});
window.__spot = function (r) {
  var s = document.getElementById('__spot');
  if (!r) { if (s) s.remove(); return; }
  if (!s) { s = document.createElement('div'); s.id = '__spot'; (document.body || document.documentElement).appendChild(s); }
  s.toggleAttribute('data-below', r.y < 23);
  s.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border-radius:12px;animation:__pulse 1s ease-in-out infinite;left:' + (r.x - 5) + 'px;top:' + (r.y - 5) + 'px;width:' + (r.width + 10) + 'px;height:' + (r.height + 10) + 'px';
};`;

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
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

const thumb = (title, hue) => `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},70%,28%)"/><stop offset="1" stop-color="hsl(${hue + 40},70%,14%)"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><circle cx="160" cy="80" r="34" fill="none" stroke="#ffd75e" stroke-width="4"/><path d="M150 64 L176 80 L150 96 Z" fill="#ffd75e"/><text x="160" y="150" font-family="sans-serif" font-size="18" fill="#fff" text-anchor="middle">${title}</text></svg>`;
/** YouTube as the page sees it (fictional recordings): search, oEmbed for a link, and each video's length. */
async function fakeYouTube(ctx) {
  const vids = { [SONG.id]: SONG, [OTHER.id]: OTHER };
  await ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'test-key'; });
  // Any other search (Quick paste's lookup): one fictional live recording per song, with a length of its own.
  const other = (q) => { let h = 7; for (const ch of q) h = (h * 31 + ch.charCodeAt(0)) % 1e9; const id = ('Fx' + h.toString(36) + 'xxxxxxxxx').slice(0, 11); vids[id] = { id, yt: q + ' (Live)', channel: 'Live Sessions', len: `PT${3 + (h % 2)}M${String(5 + (h % 50)).padStart(2, '0')}S` }; return [vids[id]]; };
  await ctx.route('https://www.googleapis.com/youtube/v3/search**', (route) => { const q = new URL(route.request().url()).searchParams.get('q') || ''; const list = /harbor lights/i.test(q) ? [SONG, OTHER] : other(q); route.fulfill({ json: { kind: 'youtube#searchListResponse', items: list.map((v) => ({ id: { kind: 'youtube#video', videoId: v.id }, snippet: { title: v.yt, channelTitle: v.channel, thumbnails: { medium: { url: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg` } } } })) } }); });
  await ctx.route('https://www.googleapis.com/youtube/v3/videos**', (route) => { const ids = (new URL(route.request().url()).searchParams.get('id') || '').split(','); route.fulfill({ json: { items: ids.filter((i) => vids[i]).map((i) => ({ id: i, contentDetails: { duration: vids[i].len } })) } }); });
  await ctx.route('https://www.youtube.com/oembed**', (route) => { const m = /v=([A-Za-z0-9_-]{11})/.exec(new URL(route.request().url()).searchParams.get('url') || ''); const v = m && vids[m[1]]; return v ? route.fulfill({ json: { title: v.yt, author_name: v.channel, thumbnail_url: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, type: 'video' } }) : route.fulfill({ status: 404, body: 'Not Found' }); });
  await ctx.route('https://i.ytimg.com/**', (route) => { const id = /vi\/([^/]+)\//.exec(route.request().url()); return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: thumb(id && id[1] === OTHER.id ? 'Official Audio' : 'Live at the Pier', id && id[1] === OTHER.id ? 210 : 330) }); });
}

async function phone(label) {
  const s = await startWatchedPage(label, ['Out of Time', 'Jim Loughrie'], server.origin, Object.assign({ permissions: ['clipboard-read', 'clipboard-write'] }, VCTX));
  await fakeYouTube(s.ctx);
  if (RECORD) await s.page.addInitScript(FOOTAGE);
  s.t0 = Date.now();
  return s;
}
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
/** The next Friday at least four days away (room for two rehearsal nights before it). */
const nextFriday = () => { for (let n = 4; n < 11; n++) { const d = plus(n); if (d.getDay() === 5) return d; } };
const flat = (s) => s.replace(/\s+/g, ' ').trim();

test('TUT0 overview: one show from booking to the night — Calendar, a suggested recording into Songs and the set, the set reordered and timed, a rehearsal confirmed, a flyer shared, a start-time change told in chat and seen on the bandmate\'s phone', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await phone('TUT0-pat'), sam = await phone('TUT0-sam');
  const page = pat.page, sp = sam.page;
  const at = (s) => (Date.now() - s.t0) / 1000;
  const cues = [], segs = [];
  let cur = null;
  const say = (s, id) => { cur = { id, s, t: at(s) }; cues.push({ id, who: LINE[id].who, t: cur.t }); };
  const until = async (frac = 1, pad = 0.5) => { if (!RECORD) return; const left = cur.t + dur(cur.id) * frac + (frac === 1 ? pad : 0) - at(cur.s); if (left > 0) await cur.s.page.waitForTimeout(left * 1000); };
  const SEEN = 0.45;
  const sameLabel = async (s, sel, label) => {
    assert.ok(LINE[cur.id].text.includes(label), `line "${cur.id}" says "${label}"`);
    const shown = flat(await s.page.locator(sel).first().innerText()).replace(/^[^\p{L}\p{N}]+/u, '');
    assert.equal(shown.toLowerCase(), label.toLowerCase(), `the button reads "${label}" (letter case is the app's styling)`);
  };
  // A list that redraws (chat) can replace the element mid-outline: wait for it to settle and try again.
  const spot = async (s, loc) => {
    if (!RECORD) return;
    for (let k = 0; ; k++) {
      try { await loc.scrollIntoViewIfNeeded({ timeout: 3000 }); await s.page.evaluate((x) => window.__spot(x), await loc.boundingBox({ timeout: 3000 })); return; }
      catch (e) { if (k === 2) throw e; await s.page.waitForTimeout(400); }
    }
  };
  const unspot = async (s) => { if (RECORD) await s.page.evaluate(() => window.__spot(null)); };
  /** Outline, then tap after the spoken line. `labelSel` is where the words are (a menu item's title line). */
  const tap = async (s, sel, label, frac = 0.85, labelSel) => {
    const el = s.page.locator(sel).first();
    await el.waitFor({ state: 'visible', timeout: 15000 });
    if (label) await sameLabel(s, labelSel || sel, label);
    if (RECORD) await performLessonTap(s.page, el, () => until(1, 0));
    else await el.click();
  };
  /** A tap the line doesn't name (a ⋮, a search result): a short outline so the eye can follow. */
  const quick = async (s, loc) => { await loc.waitFor({ state: 'visible', timeout: 15000 }); if (RECORD) await performLessonTap(s.page, loc, () => until(1, 0)); else await loc.click(); };
  const SHOTS = process.env.OOT_TUT0_SHOTS || '';
  const settle = async () => { await until(1, 0); if (RECORD) await cur.s.page.waitForTimeout(SEEN * 1000); if (SHOTS) await cur.s.page.screenshot({ path: path.join(SHOTS, String(cues.length).padStart(2, '0') + '-' + cur.id + '.png') }); };
  const hold = (s, ms) => (RECORD ? s.page.waitForTimeout(ms) : Promise.resolve());
  const type = (s, sel, text) => s.page.locator(sel).pressSequentially(text, { delay: RECORD ? 70 : 0 });
  const seg = { start: (s, who) => ({ who, s: at(s) - 0.5 }), end: (g, s) => { g.e = at(s); segs.push(g); } };

  // ── Off camera, through the app: accounts, the band's logo and Home photo, songs, Sam, the gig, Friday's set, the
  //    rehearsal proposal and Sam's answers. ──
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await J.openTab(page, 'home', '#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add, #oot-home-logo .oot-logo-edit');
  await page.waitForSelector('#oot-media .med-file-any', { state: 'attached' });
  await page.setInputFiles('#oot-media .med-file-any', path.join(ART, 'harbor-street-logo.png'));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-shape[data-v="circle"]');   // a round badge: Circle
  await page.locator('#oot-media .med-place-size').fill('0.7');   // the size slider: the whole badge fills the Home panel's height
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.click('#oot-home-photo .oot-home-photo-add');
  await page.waitForSelector('#oot-media[data-slot="home"]');
  await page.setInputFiles('#oot-media .med-file-any', path.join(ART, 'harbor-street-stage.jpg'));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text.startsWith('Band photo saved'));
  // Songs: Quick paste, with "Also find a YouTube recording for each" (their lengths come from those recordings).
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn'); await page.locator('.songs-sheet-btn', { hasText: 'Quick paste' }).first().click();
  await page.waitForSelector('#import-songs-textarea', { state: 'visible' });
  await page.fill('#import-songs-textarea', SONGS.map(([t, a]) => t + ' - ' + a).join('\n'));
  await page.click('#import-songs-preview-btn');
  await page.check('#import-songs-lookup');
  await page.click('#import-songs-commit-btn');
  await waitForToast(page, (t) => t.text.startsWith('Found recordings for ' + SONGS.length + ' songs'), 30000);
  await J.join(sam, await J.inviteLink(page), 'Sam Okafor', 'sam@example.test', BAND);
  const fri = nextFriday();
  await J.addGig(page, { months: monthsFrom(fri), day: fri.getDate(), name: 'Friday Night Show', venue: 'Marigold Hall', street: '210 Harbor Street', city: 'Port Fiction', loadin: '6:00 PM', sc: '7:00 PM', settime: '8:00 PM' });
  const SET = 'Friday at Marigold Hall';
  await J.openTab(page, 'sets', '#sll');
  await page.locator('#sll .oot-needsl .nsl-row', { hasText: 'Friday Night Show' }).locator('.nsl-add').click();
  await page.waitForSelector('.nsl-new, #r636-setlist-name', { timeout: 8000 });
  if (await page.locator('.nsl-new').count()) await page.locator('.nsl-new').first().click();
  await page.fill('#r636-setlist-name', SET);
  await page.click('#r636-create-save');
  await page.waitForSelector('#r639-empty-add-songs', { state: 'visible', timeout: 15000 });
  await page.click('#r639-empty-add-songs');
  for (const [t] of SONGS) {
    await page.fill('#picker-search', t);
    await page.locator('#picker-list > div', { hasText: t }).first().click();
  }
  await page.click('#song-picker button.sb');
  await page.waitForFunction((n) => document.querySelectorAll('#ssl .sr').length === n, SONGS.length, { timeout: 10000 });
  await page.click('.setlist-edit-x-r886');
  // The set's songs have recordings but no lengths yet: Find missing times fills them from the recordings.
  await page.locator('#sll .slc', { hasText: SET }).first().click();
  await page.locator('.sl-findtimes').first().click();
  await page.waitForFunction((n) => new RegExp('Found ' + n + ' of ' + n).test((document.querySelector('#oot-findtimes .ft-sum') || {}).textContent || ''), SONGS.length, { timeout: 20000 });
  await page.click('#oot-findtimes .ft-close');
  const n1 = plus(0), n2 = plus(0); n1.setTime(fri.getTime() - 3 * 864e5); n2.setTime(fri.getTime() - 2 * 864e5);
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await page.click('#cal-viewbar .cal-more'); await page.click('#cal-more-menu [data-k="newprop"]');
  await page.fill('#reh-sheet .reh-field-title', 'Run-through for Friday');
  await page.fill('#reh-sheet .reh-field-location', 'The Garage, 12 Elm Street');
  await page.click('#reh-sheet .reh-add-date');
  const rows = page.locator('#reh-sheet .reh-date-row');
  for (const [i, d] of [n1, n2].entries()) { await rows.nth(i).locator('.reh-date').fill(ymd(d)); await rows.nth(i).locator('.reh-startTime').fill('19:00'); await rows.nth(i).locator('.reh-endTime').fill('21:30'); }
  await page.click('#reh-sheet .reh-save-proposal');
  await page.waitForTimeout(800);
  if (await page.locator('#reh-sheet button[aria-label="Close"]').count()) await page.click('#reh-sheet button[aria-label="Close"]');
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible().catch(() => false)) await page.click('#proposals-list .r828-proposal-close-btn');
  await J.openTab(sp, 'cal', '#sc-cal .dc');
  await sp.click('#cal-viewbar .cal-more'); await sp.click('#cal-more-menu [data-k="proposals"]');
  await sp.locator('#proposals-list .reh-open-status').first().click();
  await sp.waitForSelector('#reh-sheet .reh-card [data-reh-action="vote"]');
  await sp.click('#reh-sheet .reh-card [data-reh-action="vote"]');
  const vrows = sp.locator('#reh-sheet .reh-vote-row');
  await vrows.nth(0).locator('.reh-answer[data-answer="maybe"]').click();
  await vrows.nth(1).locator('.reh-answer[data-answer="yes"]').click();
  await sp.click('#reh-sheet .reh-save-vote');
  await sp.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  await sp.click('#reh-sheet button[aria-label="Close"]');
  if (await sp.locator('#proposals-list .r828-proposal-close-btn').isVisible().catch(() => false)) await sp.click('#proposals-list .r828-proposal-close-btn');
  // Sam has searched for the recording; Pat is on Home.
  await sp.reload(); await J.homeShows(sp, BAND); await J.openTab(sp, 'songs', '#songs-menu-btn');
  await sp.click('#songs-menu-btn'); await sp.locator('.ss-sugg').click();
  await sp.click('#oot-sugg .sg-new');
  await sp.fill('#oot-sugg .sg-find', 'Harbor Lights Mira Holt');
  await sp.click('#oot-sugg .sg-find-go');
  await sp.waitForSelector('#oot-sugg .sg-result');
  await page.reload(); await J.homeShows(page, BAND); await J.openTab(page, 'home', '#home-menu-btn');
  await page.waitForSelector('#oot-band-logo'); await page.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '00-home.png') });
  await hold(pat, 1500);

  // ── 1. The show (Pat): Home with the band's identity and Friday's show; its details. ──
  let g = seg.start(pat, 'pat');
  say(pat, 'home');
  assert.match(flat(await page.innerText('#oot-twin')), /Friday Night Show/, 'Home shows the show coming up');
  await spot(pat, page.locator('#oot-twin .oot-pill-gig').first()); await until(0.8, 0); await unspot(pat);
  await until(1, 0.2);
  say(pat, 'gig');
  await quick(pat, page.locator('#oot-twin .oot-pill-gig').first());
  await page.waitForFunction(() => /Marigold Hall/.test(document.body.innerText) && /8:00 PM/.test(document.body.innerText));
  await settle();
  seg.end(g, pat);
  await J.closeOverlays(page);

  // ── 2. The music: Sam picks the exact recording and suggests it. ──
  g = seg.start(sam, 'sam');
  say(sam, 'suggest');
  await quick(sam, sp.locator('#oot-sugg .sg-result').first());
  await sp.waitForFunction(() => (document.querySelector('#oot-sugg .sg-title') || {}).value === 'Harbor Lights', null, { timeout: 10000 });
  assert.equal(await sp.inputValue('#oot-sugg .sg-artist'), 'Mira Holt');
  await tap(sam, '#oot-sugg .sg-save', 'Suggest song', 0.85);
  await sp.waitForSelector('#oot-sugg .sg-row');
  await settle();
  seg.end(g, sam);
  await sp.click('#oot-sugg .sg-close');
  await sp.waitForSelector('#oot-sugg', { state: 'detached' });

  // ── Pat accepts it and adds it to Friday's set. ──
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn'); await page.locator('.ss-sugg').click();
  await page.waitForSelector('#oot-sugg .sg-row .sg-accept');
  await hold(pat, 600);
  g = seg.start(pat, 'pat');
  say(pat, 'accept');
  await tap(pat, '#oot-sugg .sg-row .sg-accept', 'Accept into Songs', 0.45);
  await page.waitForSelector('#song-info-modal.on .sd-add-setlist', { timeout: 15000 });
  await quick(pat, page.locator('#song-info-modal .sd-add-setlist'));
  await quick(pat, page.locator('#oot-song-pick .sp-row', { hasText: SET }));
  await quick(pat, page.locator('#oot-song-pick .sp-add'));
  await waitForToast(page, (t) => t.text.startsWith('Added to ' + SET));
  await until(1, 0.3);
  seg.end(g, pat);
  await page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
  await J.openTab(page, 'sets', '#sll');
  await page.waitForFunction((n) => new RegExp(n + '[\\s\\S]*8 songs · \\d+:\\d{2}(?![\\d:]| known)').test(document.getElementById('sll').innerText), SET, { timeout: 20000 });
  const card = page.locator('#sll .slc', { hasText: SET }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: 'Reorder songs' }).first().click();
  await page.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  const ids0 = await editorSongIds(page);
  const last = ids0.length - 1;
  await page.locator('#ssl .sr').nth(last).scrollIntoViewIfNeeded();
  await hold(pat, 400);

  // ── The set: a quick drag up, Save, and its total playing time. ──
  g = seg.start(pat, 'pat');
  say(pat, 'set');
  {
    const gr = await page.locator('#ssl .sr .grip').nth(last).boundingBox(), to = await page.locator('#ssl .sr').nth(2).boundingBox();
    await page.mouse.move(gr.x + gr.width / 2, gr.y + gr.height / 2); await page.mouse.down(); await hold(pat, 150);
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 14 }); await hold(pat, 150); await page.mouse.up();
  }
  const movedNow = await page.waitForFunction((b) => Array.from(document.querySelectorAll('#ssl .sr')).map((r) => r.getAttribute('data-song-id')).join('|') !== b, ids0.join('|'), { timeout: 3000 }).then(() => true, () => false);
  if (!movedNow) await dragSong(page, last, 2);
  assert.equal((await editorSongIds(page))[2], ids0[last], 'Harbor Lights moved up to third');
  await quick(pat, page.locator('#sl-save-order-icon'));
  await waitForToast(page, (t) => t.text === 'Setlist order saved');
  const total = page.locator('#sll .slc', { hasText: SET }).first();
  await total.waitFor();
  assert.match(flat(await total.innerText()), /8 songs · \d+:\d{2}(?![\d:]| known)/, 'the set shows its exact total');
  await spot(pat, total);
  await settle(); await unspot(pat);
  seg.end(g, pat);

  // ── 3. The rehearsal: Sam's answers, Confirm, on the calendar. ──
  await J.openTab(page, 'cal', '#cal-viewbar .cal-more');
  await page.click('#cal-viewbar .cal-more'); await page.click('#cal-more-menu [data-k="proposals"]');
  await page.locator('#proposals-list .reh-open-status').first().click();
  await page.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  assert.match(flat(await page.innerText('#reh-sheet .reh-card')), /\? Maybe Sam[\s\S]*✓ Yes Pat Sam/, 'Sam\'s answers are on the proposal');
  await hold(pat, 400);
  g = seg.start(pat, 'pat');
  say(pat, 'reh');
  await spot(pat, page.locator('#reh-sheet .reh-card').first()); await until(0.45, 0); await unspot(pat);
  await tap(pat, '#reh-sheet .reh-card [data-reh-action="confirm"]', 'Confirm rehearsal', 0.6);
  await page.waitForSelector('#reh-sheet .reh-confirm-option');
  await quick(pat, page.locator('#reh-sheet .reh-confirm-option').nth(1));
  await page.waitForSelector('#app-confirm-ok', { state: 'visible' });
  await quick(pat, page.locator('#app-confirm-ok'));
  await waitForToast(page, (t) => /^Rehearsal confirmed/.test(t.text));
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible().catch(() => false)) await page.click('#proposals-list .r828-proposal-close-btn');
  await settle();
  seg.end(g, pat);

  // ── 4. The flyer: Make flyer from the show, the finished poster, Save, Share. ──
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + fri.getDate() + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await page.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Friday Night Show' }).locator('.cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #r366-gig-flyer');
  await hold(pat, 400);
  g = seg.start(pat, 'pat');
  say(pat, 'flyer');
  await tap(pat, '#r366-gig-flyer', 'Make flyer', 0.35, '#r366-gig-flyer b');
  await page.waitForSelector('#oot-flyer .fly-canvas', { timeout: 20000 });
  await settle(); await hold(pat, 1200);   // the finished poster gets a moment before Share
  say(pat, 'share');
  await tap(pat, '#oot-flyer .fly-save', 'Save flyer', 0.25);
  await waitForToast(page, (t) => t.text === 'Flyer saved');
  await tap(pat, '#oot-flyer .fly-share', 'Share', 0.55);
  await page.waitForSelector('#oot-flyer-share', { state: 'visible' });
  await settle();
  seg.end(g, pat);
  await page.click('#oot-flyer-share .fsh-close');
  await page.waitForSelector('#oot-flyer-share', { state: 'detached' });

  // ── 5. The change: the start time moves; Pat tells the band and updates the gig; Sam's phone. ──
  await J.closeOverlays(page);
  await J.openBandChat(page);
  await hold(pat, 500);
  g = seg.start(pat, 'pat');
  say(pat, 'change');
  await page.locator('#cin').click();
  await type(pat, '#cin', 'The venue moved our show time to 8:30. Same setlist.');
  await quick(pat, page.locator('#send-btn'));
  await page.locator('#cmsgs .gc-chat-update', { hasText: 'Update gig' }).last().waitFor({ timeout: 15000 });
  await tap(pat, '#cmsgs .gc-chat-update >> text=Update gig', 'Update gig', 0.95);
  await page.waitForSelector('#oot-gc .gc-f[data-k="settime"]');
  await until(1, 0.2);
  say(pat, 'notify');
  assert.match(await page.inputValue('#oot-gc .gc-f[data-k="settime"]'), /8:30/, 'the new time is filled in from the message');
  await spot(pat, page.locator('#oot-gc .gc-f[data-k="settime"]')); await until(0.5, 0); await unspot(pat);
  assert.match(flat(await page.innerText('#oot-gc .gc-save')), /^Save and notify 1$/);
  await quick(pat, page.locator('#oot-gc .gc-save'));
  await waitForToast(page, (t) => /^Change saved/.test(t.text));
  await page.waitForFunction(() => /📌 Gig updated/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await settle();
  seg.end(g, pat);

  await J.openBandChat(sp);
  await sp.waitForFunction(() => /📌 Gig updated/.test(document.getElementById('cmsgs').innerText), null, { timeout: 20000 });
  await hold(sam, 600);
  g = seg.start(sam, 'sam');
  say(sam, 'read');
  assert.match(flat(await sp.innerText('#cmsgs')), /moved our show time to 8:30/);
  await tap(sam, '#cmsgs .gc-chat-update >> text=Open gig', 'Open gig', 0.9);
  await sp.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-ack', { timeout: 20000 });
  await until(1, 0.2);
  say(sam, 'ack');
  assert.match(flat(await sp.innerText('#gd-body')), /8:30 PM/, 'the new time on Sam\'s phone');
  await spot(sam, sp.locator('#oot-gc-box').first()); await until(0.35, 0); await unspot(sam);
  await tap(sam, '#oot-gc-box .gc-ack', 'Got it', 0.6);
  await sp.waitForSelector('#oot-gc-box .gc-acked');
  await quick(sam, sp.locator('#r366-gig-setlist'));
  await sp.waitForFunction((n) => document.body.innerText.includes(n) && /Harbor Lights/.test(document.body.innerText), SET, { timeout: 15000 });
  await until(1, 0.2);
  say(sam, 'done');
  await settle();
  seg.end(g, sam);
  segs.push({ card: 'close' });

  for (const l of SCRIPT.lines) for (const t of l.taps || []) assert.ok(l.text.includes(t), l.id + ' quotes ' + t);
  for (const p of [page, sp]) assert.deepEqual(await p.evaluate(() => window.__forbiddenSeen.slice()), [], 'nothing of another band');
  assert.deepEqual(pageErrors, [], 'no page errors');
  const vp = RECORD ? await page.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut({ pat: vp, sam: vs }, cues, segs);
});

// ── Cutting the clip (footage only): phone segments and cards in story order ─────────────────────────────────────
const FONT = '/usr/share/fonts/opentype/inter/Inter-Bold.otf';
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const vtt = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x.toFixed(3).padStart(6, '0')}`; };
const ass = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${h}:${String(m).padStart(2, '0')}:${x.toFixed(2).padStart(5, '0')}`; };

function cut(src, cues, plan) {
  fs.mkdirSync(OUT, { recursive: true });
  let off = 0;
  plan.forEach((g, i) => {
    g.name = 's' + i + '.mp4'; g.off = off;
    if (g.card) {
      g.len = dur(g.card) + 1.1;
      const txt = path.join(VID, g.card + '.txt'); fs.writeFileSync(txt, LINE[g.card].text.replace(/ and /, ' and\n'));
      ff(['-f', 'lavfi', '-i', `color=c=0x0a1020:s=${W}x${H + BAND_H}:r=30:d=${g.len}`, '-vf', `drawtext=fontfile=${FONT}:textfile=${txt}:fontcolor=0xffd75e:fontsize=50:line_spacing=18:x=(w-text_w)/2:y=(${H}-text_h)/2,fade=t=in:st=0:d=0.3,fade=t=out:st=${g.len - 0.3}:d=0.3`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', path.join(VID, g.name)]);
    } else {
      g.s = Math.max(0, g.s); g.len = g.e - g.s;
      // When the phone changes, the person's name for two seconds, in place of a full-screen card.
      const prev = plan.slice(0, i).reverse().find((x) => !x.card);
      let label = '';
      if (!prev || prev.who !== g.who) {
        const lf = path.join(VID, 'label' + i + '.txt'); fs.writeFileSync(lf, SCRIPT.labels[g.who]);
        label = `,drawtext=fontfile=${FONT}:textfile=${lf}:fontcolor=0xffd75e:fontsize=40:box=1:boxcolor=0x0a1020@0.9:boxborderw=22:x=(w-text_w)/2:y=170:alpha='if(lt(t,0.2),t/0.2,if(lt(t,2.2),1,max(0,(2.5-t)/0.3)))'`;
        g.label = SCRIPT.labels[g.who];
      }
      ff(['-ss', String(g.s), '-to', String(g.e), '-i', src[g.who], '-an', '-vf', `scale=${W}:${H}:flags=lanczos,fps=30,pad=${W}:${H + BAND_H}:0:0:0x0a1020${label}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', path.join(VID, g.name)]);
    }
    off += g.len;
  });
  fs.writeFileSync(path.join(VID, 'list.txt'), plan.map((x) => `file '${x.name}'`).join('\n'));
  const silent = path.join(VID, 'silent.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', path.join(VID, 'list.txt'), '-c', 'copy', silent]);
  const timed = [];
  for (const c of cues) { const g = plan.find((x) => !x.card && x.who === c.who && c.t >= x.s && c.t < x.e); if (g) timed.push({ id: c.id, at: g.off + (c.t - g.s) }); }
  for (const g of plan) if (g.card) timed.push({ id: g.card, at: g.off + 0.3 });
  timed.sort((a, b) => a.at - b.at);
  timed.forEach((c, i) => { c.end = Math.min(i + 1 < timed.length ? timed[i + 1].at - 0.05 : off, c.at + dur(c.id) + 0.8); });
  fs.writeFileSync(path.join(OUT, 'overview.vtt'), 'WEBVTT\n\n' + timed.map((c) => `${vtt(c.at)} --> ${vtt(c.end)}\n${LINE[c.id].text}\n`).join('\n'));
  const assFile = path.join(VID, 'cap.ass');
  fs.writeFileSync(assFile, `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H + BAND_H}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Cap,Inter,36,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,0,0,2,40,40,${Math.round(BAND_H / 2 - 40)},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` + timed.filter((c) => LINE[c.id].who !== 'card').map((c) => `Dialogue: 0,${ass(c.at)},${ass(c.end)},Cap,,0,0,0,,${LINE[c.id].text}`).join('\n') + '\n');
  const base = path.join(OUT, 'overview');
  const captioned = VOICES.length ? path.join(VID, 'captioned.mp4') : base + '-captions-only.mp4';
  ff(['-i', silent, '-vf', `ass=${assFile}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', captioned]);
  for (const v of VOICES) {
    const ins = [], parts = [];
    timed.forEach((c, i) => { ins.push('-i', path.join(NARR, v, c.id + '.wav')); const ms = Math.round(c.at * 1000); parts.push(`[${i + 1}:a]adelay=${ms}|${ms},aresample=44100[a${i}]`); });
    const mix = parts.join(';') + ';' + timed.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${timed.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100,apad[a]`;
    ff(['-i', captioned, ...ins, '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', base + '.mp4']);
  }
  fs.writeFileSync(path.join(OUT, 'overview.json'), JSON.stringify({ seconds: Math.round(off * 10) / 10, voices: VOICES, cues: timed, segments: plan.map((g) => ({ card: g.card, who: g.who, label: g.label, off: Math.round(g.off * 10) / 10, len: Math.round(g.len * 10) / 10 })) }, null, 1));
}
