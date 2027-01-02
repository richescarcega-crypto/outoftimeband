// Browser story TUT-NOTIF (request 147): the lesson "Notifications and reminders", for everyone, on two phones, in
// template 2, paced by tutorial-paced.mjs; the last line names the next lesson in Help ("Start or join another band").
// It starts from the lesson band (lesson-band.mjs): Harbor Street Band with its history and its 44 songs. Pat proposes a
// New Year's Eve run-through (Mon Dec 28 or Tue Dec 29, after the Pier Street run-through already booked for Dec 15)
// and suggests Lantern Bay by June Calloway.
// The rules it teaches come from js/oot-asks.js (POLICY): a rehearsal proposal reminds whoever hasn't answered 24 h after
// it is proposed, then every 10 h, until they answer or a date is confirmed; a song suggestion reminds whoever hasn't
// voted 1 day after it is posted, then 1 day later, no more; the bandleader's call comes after a week, or once everyone
// has voted.
// Sam (musician, Thursday 6:20 PM): the red count on Calendar and the red dot on Chat → the rehearsal reminder banner →
// tap → the proposal on Calendar, its reminder line ringed → the song-suggestion reminder banner → tap → Song suggestions
// on that song, its play button, thumbs up and down, Still to vote and the next reminder → the X. Pat (bandleader): Songs →
// ⋮ → Song suggestions → the same card says when it's Pat's call. Sam: Home → ⋮ → My notifications → the rows, Mute for
// band chat, Quiet hours on, On stage for 3 hours (ringed, not tapped: its tap saves at once), Save and its note.
// Lock-screen alerts are not claimed; the banners are the app's own in-app alerts, which every build shows.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/notifications/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - time passing: Pat's phone starts on Wednesday Dec 9 at 6:19 PM (init script) and proposes the rehearsal then; off
//     camera, its clock is moved on to 6:20 PM (the song suggestion) and Thursday (a chat message) with page.evaluate;
//     the day a reminder waits for is stood in for by moving Pat's clock on (page.evaluate) and running the app's own
//     reminder check at once (page.evaluate(_ootRehSweepNow), which the app runs every 30 minutes and on opening);
//     Sam's phone keeps pace with Pat's off camera (page.evaluate), and is on Thursday 6:20 PM for its footage, in the
//     plain run too;
//   - SEEDED DATA: the bands' history (songs, gigs, rehearsals, setlists, pay, chat, contacts) is written straight to
//     the emulator database with admin access (lesson-band.mjs seedHistory); join stamps and colours rewritten;
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - YouTube is not reached: the pasted link's oEmbed answer and its thumbnail (a made-up cover) are fixtures
//     (page.route);
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - Sam's phone is one that has already allowed phone alerts, on a build with the alert sender (as the live build sets
//     it): OneSignal is stood in and window.OOT_BAND_PUSH points at the test's sender (push-sender.mjs), so "Phone alerts on
//     this phone", in view beside Save, reads as on a bandmate's phone;
//   - SHORTCUT, footage only: the song's cover and the Home menu's logo are loaded ahead (page.evaluate), so a sheet doesn't
//     open with an empty square for a few frames;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut;
//     a plain dim held from the My notifications tap until its sheet is open, and the sheet glided to a row below the
//     fold (tutorial-holddim.mjs; a person would swipe).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, FOOTAGE2 } from './tutorial-kit.mjs';
import { lessonBand, HARBOR_SONGS } from './lesson-band.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { startPushSender } from './push-sender.mjs';
import { saveToast } from './tutorial-recut.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { glide, glideStep, holdDim, holdDimPrep, holdDimProof } from './tutorial-holddim.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, sender;
const J = journeys(() => server);
const L = lesson('notifications', { v2: true });
// Lesson band (Dec 24): the proposal is a day before the reminder, not two. A reminder is due 24 h on, so a Tuesday
// proposal's first reminder would come on Wednesday (Pat's phone wrote it off camera, before Sam's cue).
const TUE = '2026-12-09T18:19:00-06:00';    // Pat proposes the rehearsal (Wednesday, just before the suggestion)
// Take-1 frame review (Dec 24): every time the screens show reads 6:20 PM, as Sam's clock does (the reminders read
// 6:22 and 6:41, the next one Fri 6:41, Pat's call Wed 6:30). The suggestion is posted at 6:20:20 (its first seconds
// on Pat's running clock), so the 6:20:00 check isn't due for it yet and the 6:20:50 one is.
const WED = '2026-12-09T18:20:20-06:00';    // Pat suggests a song
const THU0 = '2026-12-10T18:15:00-06:00';   // Pat's chat message
const THU1 = '2026-12-10T18:20:00-06:00';   // the rehearsal reminder is due (24 h on); the suggestion's isn't yet
const THU2 = '2026-12-10T18:20:50-06:00';   // the suggestion reminder is due (1 day on); the rehearsal's next is 10 h on
const SONG = 'Lantern Bay', SONG_BY = 'June Calloway';   // made up; June Calloway is one of the lesson world's artists
// The made-up video's thumbnail: a cover, not a plain block (content audit, Dec 24: "a generic play icon").
const THUMB = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2a4a"/><stop offset=".62" stop-color="#3b5b8c"/><stop offset=".62" stop-color="#173052"/><stop offset="1" stop-color="#0d1c33"/></linearGradient></defs><rect width="480" height="360" fill="url(#s)"/><circle cx="350" cy="96" r="38" fill="#f6e7b4"/><rect x="0" y="222" width="480" height="3" fill="#f6e7b4" opacity=".35"/><rect x="96" y="150" width="10" height="72" fill="#0d1c33"/><rect x="86" y="138" width="30" height="16" rx="3" fill="#ffcf6b"/><text x="240" y="292" text-anchor="middle" font-family="Georgia,serif" font-size="38" letter-spacing="6" fill="#fff4d6">LANTERN BAY</text><text x="240" y="328" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="20" letter-spacing="3" fill="#c9d6ee">JUNE CALLOWAY</text></svg>';
// The rehearsal Pat proposes: New Year's Eve prep, after the Pier Street run-through (Dec 15) the band already has.
const REH_TITLE = "New Year's Eve run-through", REH_DAYS = [28, 29];

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (sender) await sender.close?.();   // an open sender would keep node --test, and the film lock, alive
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

/** Sam's phone, alerts already allowed: a stand-in for OneSignal's page part (nothing is sent anywhere). */
function alertsAllowed(url) {
  try { Object.defineProperty(Notification, 'permission', { get: () => 'granted', configurable: true }); } catch (e) {}
  const tags = {}, sub = { optedIn: true, async optIn() {} };
  const OS = { async init() {}, async login() {}, async logout() {},
    User: { externalId: null, PushSubscription: sub, async getTags() { return { ...tags }; }, async addTags(o) { Object.assign(tags, o); }, async addTag(k, v) { tags[k] = v; }, async removeTags(ks) { ks.forEach((k) => delete tags[k]); } },
    Notifications: { permission: true, async requestPermission() {}, addEventListener() {} } };
  window.OneSignal = OS;
  window.OneSignalDeferred = { push(fn) { setTimeout(() => { try { const r = fn(OS); if (r && r.catch) r.catch(() => {}); } catch (e) {} }, 0); } };
  window.OOT_BAND_PUSH = { url, appId: '00000000-0000-4000-8000-000000000000' };
}
/** Reviews of 72d35357 (Dec 29): Song suggestions opened without the song's cover for 3 frames, and the Home menu without its
 *  logo for 2. Footage only: those pictures are decoded and kept, and any picture the app adds is decoded before it's drawn. */
const picturesReady = (page, urls) => page.evaluate(async (urls) => {
  window.__pics = await Promise.all(urls.map(async (u) => { const im = new Image(); im.src = u; await im.decode(); return im; }));
  // Plain runs of Dec 29: a band's Home menu draws icon-192.png and a wordmark from the css, and each was asked for only
  // as the menu opened. The app's own two files, held as data, are drawn in the frame it opens (the pictures are the same).
  const held = async (u) => { const blob = await (await fetch(u)).blob(); return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }); };
  const icon = await held('icon-192.png'), word = await held('brand/GigLine-wordmark-gold-shadow.png');
  const css = document.createElement('style'); css.textContent = `body:not(.light) #home-action-sheet .hm-glword, #tut-warm { background-image: url(${word}); }`; document.head.appendChild(css);
  const warm = document.createElement('div'); warm.id = 'tut-warm'; warm.style.cssText = 'position:fixed;left:0;top:0;width:94px;height:34px;opacity:.001;pointer-events:none;z-index:-1;background-size:contain;background-repeat:no-repeat'; warm.setAttribute('aria-hidden', 'true'); document.body.appendChild(warm);
  const now = (im) => { im.loading = 'eager'; im.decoding = 'sync'; if (im.getAttribute('src') === 'icon-192.png') im.src = icon; };
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG') now(n); n.querySelectorAll('img').forEach(now); }))).observe(document.documentElement, { childList: true, subtree: true });
  return window.__pics.map((im) => im.naturalWidth);
}, urls);
const LATE_PICS = ['icon-192.png', 'https://i.ytimg.com/vi/LanternBay1/hqdefault.jpg'];
/** From now until lateStop(): frames in which a picture inside `sel` was on screen but not drawn yet. */
const lateWatch = (page, sel) => page.evaluate((sel) => { const w = window.__late = { on: true, frames: 0, late: 0 };
  const f = () => { if (!w.on) return; const ims = [...document.querySelectorAll(sel + ' img')].filter((i) => i.getClientRects().length && !i.hidden); if (ims.length) { w.frames++; if (ims.some((i) => !i.complete || !i.naturalWidth)) w.late++; } requestAnimationFrame(f); }; requestAnimationFrame(f); }, sel);
//  Stopped only after three frames with a picture in them (or 5 s): on a slow machine the menu was found before its first frame was drawn, and nothing had been looked at yet.
const lateStop = async (page, what) => { const w = await page.evaluate(async () => { const t = performance.now(); while (window.__late.frames < 3 && performance.now() - t < 5000) await new Promise((r) => requestAnimationFrame(r)); window.__late.on = false; return window.__late; }); console.log(`[TUT-NOTIF late pictures ${what}]`, JSON.stringify(w)); assert.ok(w.frames > 0 && w.late === 0, `${what} is never on screen without its pictures: ` + JSON.stringify(w)); };

const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

test('TUT-NOTIF Notifications and reminders: red marks, a rehearsal and a song-suggestion reminder that open what they remind about, the leader\'s call, My notifications', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTNF-pat', [], L.INIT + '\n' + clockScript(TUE), L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTNF-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);
  sender = await startPushSender({ origin: server.origin });
  await sam.ctx.addInitScript(alertsAllowed, sender.url);   // SHORTCUT: phone alerts already allowed (named above)
  const sp = sam.page;
  for (const q of [p, sp]) {   // both phones show the song's own picture (take of Dec 29: Sam's showed a bare play mark)
    await q.route('https://www.youtube.com/oembed**', (route) => route.fulfill({ json: { title: SONG + ' (Official Audio)', author_name: SONG_BY, thumbnail_url: 'https://i.ytimg.com/vi/LanternBay1/hqdefault.jpg', type: 'video' } }));
    await q.route('https://i.ytimg.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: THUMB }));
  }
  const { bands } = await lessonBand(J, testEnv, { pat, sam });
  const B = bands.harbor;
  // lessonBand reloads the phones; Pat's clock goes back to Wednesday, Sam's stays on Thursday.
  await p.evaluate(clockScript(TUE));
  // Sam's clock keeps pace with Pat's off camera (a real band's phones agree): on Thursday already, Sam's phone checked
  // the new proposal's reminders the moment it arrived and found them due, before the cue (lesson band run, Dec 24).
  await sp.evaluate(clockScript(TUE));
  const clockOf = (pg) => pg.evaluate(() => new Date().toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' }));
  assert.match(await clockOf(p), /^Wednesday 6:19 PM$/);

  // ── Off camera, through the app's own screens. Wednesday: Pat proposes a rehearsal, two dates after Christmas. ──
  // TRUTH: the band's songs are there behind the suggestion (take-1 frame review: "No songs yet" showed).
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${B}/library`)).length, HARBOR_SONGS.length);
  await J.openTab(p, 'cal', '#calendar-hero');
  await p.click('#cal-viewbar .cal-more');
  await p.click('#cal-more-menu [data-k="proposals"]'); await p.click('#proposals-list .r828-proposal-add-btn');   // CAL-MENU-ONE-ROW: + New proposal tops the list
  await p.fill('#reh-sheet .reh-field-title', REH_TITLE);
  for (const [i, day] of REH_DAYS.entries()) {
    if (i) await p.click('#reh-sheet .reh-add-date');
    const row = p.locator('#reh-sheet .reh-date-row').nth(i);
    await row.locator('.reh-date').fill(ymd(new Date(2026, 11, day, 12)));
    await row.locator('.reh-startTime').fill('19:00');
    await row.locator('.reh-endTime').fill('21:00');
  }
  await p.click('#reh-sheet .reh-save-proposal');
  await waitForToast(p, (t) => t.text.includes('Proposal posted'));
  // CAL-MENU-ONE-ROW: the proposal starts from the list, which stays open behind the form; closed, as before.
  if (await p.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await p.click('#proposals-list .r828-proposal-close-btn');
  await J.closeOverlays(p);
  // A minute later: Pat suggests a song (pastes its link).
  await p.evaluate(clockScript(WED));   // SHORTCUT: a minute passes on Pat's phone
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.click('#songs-menu-btn');
  await p.locator('.ss-sugg').click();
  await p.waitForSelector('#oot-sugg .sg-card');
  if (await p.locator('#oot-sugg .sg-new').count()) await p.click('#oot-sugg .sg-new');
  await p.fill('#oot-sugg .sg-find', 'https://youtu.be/LanternBay1');
  await p.click('#oot-sugg .sg-find-go');
  await p.waitForSelector('#oot-sugg .sg-preview');
  await p.waitForFunction(() => (document.querySelector('#oot-sugg .sg-title') || {}).value, null, { timeout: 10000 });
  await p.fill('#oot-sugg .sg-title', SONG);
  if (!(await p.inputValue('#oot-sugg .sg-artist'))) await p.fill('#oot-sugg .sg-artist', SONG_BY);
  await p.click('#oot-sugg .sg-save');
  await p.locator('#oot-sugg .sg-row', { hasText: SONG }).waitFor();
  await p.click('#oot-sugg .sg-close');
  // Thursday, just before Sam's 6:20: Pat writes in the band chat.
  await p.evaluate(clockScript(THU0));   // SHORTCUT: a day passes on Pat's phone
  await J.openBandChat(p);
  await p.fill('#cin', 'Two things to answer when you get a minute: rehearsal dates and a song idea.');
  await p.click('#send-btn');
  await p.waitForFunction(() => /rehearsal dates and a song idea/.test(document.getElementById('cmsgs').innerText), null, { timeout: 10000 });
  await J.openTab(p, 'home', '#home-menu-btn');

  // Sam, on Home: the red marks are up, and nothing has reminded anyone yet. Sam's clock is back on Thursday 6:20 PM.
  await sp.evaluate(clockScript(THU1));
  assert.match(await clockOf(sp), /^Thursday 6:2\d PM$/);
  await J.openTab(sp, 'home', '#home-menu-btn');
  const calMark = sp.locator('#tb-cal .proposal-tab-badge'), chatMark = sp.locator('#tb-chat .tact-dot');
  await calMark.waitFor({ timeout: 20000 });
  await chatMark.waitFor({ timeout: 20000 });
  { const pre = await listDocs(testEnv, `bands/${B}/reminders`);
    if (Object.keys(pre).length) console.log('[TUT-NOTIF reminders before the cue]', JSON.stringify(pre).slice(0, 3000));
    assert.equal(Object.keys(pre).length, 0, 'no reminder before the cue'); }
  // The songs Pat added put no red mark anywhere else (the line names only Calendar and Chat).
  console.log('[TUT-NOTIF tab marks]', JSON.stringify(await sp.evaluate(() => [...document.querySelectorAll('[id^="tb-"]')].filter((t) => t.querySelector('.tact-dot, .proposal-tab-badge, .tab-badge, .badge')).map((t) => t.id))));
  assert.equal(await sp.locator('#tb-songs .tact-dot, #tb-songs .proposal-tab-badge').count(), 0, 'no red mark on Songs');
  await artShows(sp);
  assert.equal(await sp.locator('#oot-alert-offer').count(), 0, 'no offer of phone alerts: this phone has them on');
  console.log('[TUT-NOTIF pictures ready]', JSON.stringify([await picturesReady(sp, LATE_PICS), await picturesReady(p, LATE_PICS)]));
  if (RECORD) await sp.waitForTimeout(6500);   // the join and "saved" toasts have gone

  // Take of 09:52 (Dec 29): a ring round "Next automatic reminder…" alone lay on the tops of its small capitals. The line above
  // is so near that no height clears both (1.5, 2 and 3 px up were drawn and looked at), so Still to vote and the next
  // reminder are ringed together, as one block, on both phones. A plain run with OOT_RING_STILLS=<folder> draws that ring and
  // keeps a still of it, with what the kit's page checks say.
  const blockStill = async (pg, locs, name) => {
    const dir = process.env.OOT_RING_STILLS; if (RECORD || !dir) return;
    if (!(await pg.evaluate(() => !!window.__spot))) await pg.addScriptTag({ content: FOOTAGE2 });
    const bs = await Promise.all(locs.map((l) => l.boundingBox())), x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
    const box = { x, y, width: Math.max(...bs.map((b) => b.x + b.width)) - x, height: Math.max(...bs.map((b) => b.y + b.height)) - y };
    await pg.evaluate((b) => { window.__qaDrain(); window.__spot(b); }, box); await pg.waitForTimeout(500);
    await pg.screenshot({ path: `${dir}/block-${name}.png` });
    console.log('[TUT-NOTIF block ring ' + name + ']', JSON.stringify(box), JSON.stringify((await pg.evaluate(() => window.__qaDrain())).map((q) => q.k + ': ' + q.info)));
    await pg.evaluate(() => window.__spot(null, true)); await pg.waitForTimeout(200);
  };

  // ── Sam: the red marks. ──
  let g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'hook');
  await R.until(1, 0.3);
  // Review r1-B: each tab ringed as its word comes (the Calendar badge alone was too small to see the ring).
  R.say(sam, 'marks');
  await RR.along(sam, 'marks', [[sp.locator('#tb-cal'), 'Calendar tab'], [sp.locator('#tb-chat'), 'Chat']]);
  await P.settle(sam);

  // ── The rehearsal reminder: two days on, the app's reminder check runs (on Pat's phone, off camera). ──
  // Take-1 frame review: this line rang nothing over a still Home. The REHEARSAL VOTE tile is ringed on its words.
  // Lesson band (Dec 24): the Run-through for Pier Street (Dec 15) is booked, so the top tile shows it; the vote has its
  // own card, which is what's ringed: since REH-VOTE-HOME-CARD (Dec 26) the blue rehearsal vote card (re-film: the take
  // on file shows the older red REHEARSAL VOTE strip).
  const voteTile = sp.locator('#home-rehvote[data-mode="owe"]');
  await voteTile.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await voteTile.innerText()), /^Rehearsal vote — can you make it\? Vote needed 2 dates to choose from .*Choose dates ›$/);
  R.say(sam, 'reh');
  await RR.along(sam, 'reh', [[voteTile, 'Your bandleader']]);
  const banner = sp.locator('#app-banner');
  // Take-2 filming (aborted): the app's banner goes after 5 s (showAppBanner), and the suggestion's had gone before its
  // tap line ended. Each banner's tap line starts as the banner comes in, and must end (with the tap) inside its 5 s:
  // checked from the narration's measured word ends, and on film from when the banner was seen.
  const BANNER_MS = 5000;
  const bannerFits = (id, upAt) => {
    const need = L.spoken(id) * 1000 + 400;   // the line's words, then the kit's tap (≤ 0.15 s after them) and a margin
    // Only with the narration at hand: without it the kit guesses from the word count (sugtap: 4.62 s guessed, 3.61 s measured).
    if (L.VOICES.length) assert.ok(need < BANNER_MS, `"${id}" (${L.spoken(id).toFixed(2)} s) fits inside the banner's 5 s`);
    if (RECORD) assert.ok(Date.now() - upAt + need < BANNER_MS, `the banner is still up when "${id}" ends: up ${Date.now() - upAt} ms before its line`);
  };
  // A banner's own full box is ringed, once it has stopped sliding in; how long it has been up is counted from the frame it
  // shows (the page's clock). Take of 14:57: worked out over several calls, the ring came 2.1 s late and the banner had gone
  // before its tap. Timing review of ba797921: its foot was ringed 5 px short, to keep off the hero's three dots under it.
  const bannerIn = async (re) => {
    await sp.evaluate((src) => { window.__bannerUp = null; (function w() { const b = document.getElementById('app-banner');
      if (b && b.style.display === 'block' && new RegExp(src).test(document.getElementById('app-banner-title').textContent)) { window.__bannerUp = performance.now(); return; } requestAnimationFrame(w); })(); }, re.source);
    return async () => {
      const up = await (await sp.waitForFunction(() => { const b = document.getElementById('app-banner');
        return window.__bannerUp != null && Math.abs(b.getBoundingClientRect().top - b.offsetTop) < 0.5 && { ms: performance.now() - window.__bannerUp }; }, null, { timeout: 15000 })).jsonValue();
      await sp.evaluate(() => { const t0 = window.__bannerUp; window.__bannerAtTap = null; addEventListener('pointerdown', () => { window.__bannerAtTap = performance.now() - t0; }, { capture: true, once: true }); });
      return Date.now() - up.ms; }; };
  const bannerTapped = async (what) => { const ms = Math.round(await sp.evaluate(() => window.__bannerAtTap)); console.log(`[TUT-NOTIF ${what} banner at the tap ms]`, JSON.stringify({ up: ms, left: BANNER_MS - ms })); assert.ok(ms < BANNER_MS, 'the banner is tapped while the app still shows it'); };
  const rehIn = await bannerIn(/^Reminder: /);
  await p.evaluate(clockScript(THU1));   // SHORTCUT: time passes on Pat's phone
  await p.evaluate(() => _ootRehSweepNow());   // SHORTCUT: the app's reminder check, run now instead of on its timer
  let upAt = await rehIn();
  bannerFits('rehtap', upAt);
  R.say(sam, 'rehtap');
  await P.quick(sam, banner);
  await bannerTapped('rehearsal');
  { const rem = Object.values(await listDocs(testEnv, `bands/${B}/reminders`));
    assert.equal(rem.filter((r) => r.suggestionId).length, 0, 'the suggestion was not due at the rehearsal reminder'); }
  const rehCard = sp.locator('#proposals-list .reh-card').first();
  await rehCard.waitFor({ state: 'visible', timeout: 15000 });
  await sp.waitForTimeout(600);   // the card has scrolled into view
  // Language pass (Dec 24): the proposal, the Calendar tab and Vote each ringed on their own words (Vote was ringed from
  // the line's start, and the Calendar tab not at all).
  const vote = rehCard.locator('[data-reh-action="vote"]').first();
  R.say(sam, 'rehopen');
  await R.sameLabel(sam, vote, 'Vote');
  await RR.along(sam, 'rehopen', [[rehCard, 'The proposal'], [sp.locator('#tb-cal'), 'Calendar tab'], [vote, 'Vote']]);
  await P.settle(sam);
  const remLine = rehCard.locator('.reh-reminders');
  assert.match(flat(await remLine.innerText()), /^Automatic reminders \(24 h after proposing, then every 10 h, never overnight\): next one goes to /);
  R.say(sam, 'rehwhen');
  await P.show(sam, remLine);
  await R.settle();
  // Take-1 frame review: 9.4 s of still screen across these two lines. "You haven't responded yet" and Vote are ringed on
  // "once you answer", and the suggestion's banner comes in as "Pat suggested a song yesterday" is said.
  const mine = rehCard.locator('.reh-mine');
  assert.match(flat(await mine.innerText()), /^You haven't responded yet\.$/);
  // Timing review of 72d35357: 2 px more room above "You haven't responded yet".
  { const y = await mine.evaluate((el) => { const r = el.getBoundingClientRect(), v = el.parentElement.querySelector('[data-reh-action="vote"]') || el, q = v.getBoundingClientRect(); return { top: r.top, box: { x: r.x, y: r.top, width: r.width, height: Math.max(q.bottom, r.bottom) - r.top } }; });
    const t = await sp.evaluate(({ top, box }) => { const p = window.__ringPad ? window.__ringPad(box).t : 5; window.__ringSetFor = (window.__ringSetFor || []).concat([{ top, t: p + 2 }]); return p; }, y);
    console.log('[TUT-NOTIF room above the answer px]', t, '+ 2'); }
  await blockStill(sp, [mine, vote], 'answer');
  R.say(sam, 'rehstop');
  await RR.along(sam, 'rehstop', [[[mine, vote], 'once you answer']]);

  // ── The song-suggestion reminder: a day after Pat posted it. ──
  // Timing reviews of 72d35357 and ba797921: the rehearsal's ring is gone, the song's banner comes in, and its line starts with
  // the ring up; one short line says what it is and taps it, inside its 5 s.
  if (RECORD) { await sp.evaluate(() => window.__spot(null, true)); await sp.waitForTimeout(250); }
  const sugIn = await bannerIn(/Song suggestion/);
  await p.evaluate(clockScript(THU2));   // SHORTCUT: time passes on Pat's phone
  await p.evaluate(() => _ootRehSweepNow());   // SHORTCUT: the app's reminder check, run now
  upAt = await sugIn();
  bannerFits('sugtap', upAt);
  R.say(sam, 'sugtap');
  const sgRow = sp.locator('#oot-sugg .sg-row.sg-focus');
  // Film 7be0c49e: 1.1 s of still frames was trimmed here and 0.4 s after Sam's X (quiet of 4.0 and 3.2 s); trim a new take the same way.
  // Take-3 review: the app's reminder highlight is gold for 2.5 s from the song's opening, then fades over 1 s; the
  // opening is timed here so the gold is checked gone before the lesson's ring goes inside the card.
  let openAt = null;
  if (RECORD) R.afterNextTap(async () => { await sgRow.waitFor({ state: 'visible', timeout: 15000 }); openAt = Date.now(); await sp.waitForTimeout(2000); });
  await lateWatch(sp, '#oot-sugg');
  await P.quick(sam, banner);
  await bannerTapped('song');
  if (!RECORD) openAt = Date.now();
  await sgRow.waitFor({ state: 'visible', timeout: 15000 });
  const owed = sgRow.locator('.sg-owed'), next = sgRow.locator('.sg-rem');
  assert.match(flat(await sgRow.innerText()), new RegExp(SONG));
  assert.match(flat(await owed.innerText()), /^Still to vote: .*Sam Okafor/);
  assert.match(flat(await next.innerText()), /^Next automatic reminder goes to /);
  await sp.waitForTimeout(600);
  await lateStop(sp, 'Song suggestions (Sam)');
  // Take-3 review: the gold outline is gone (≥ 3.6 s after opening) before the lesson's ring goes inside the card.
  { const left = openAt + 3600 - Date.now(); if (left > 0) await sp.waitForTimeout(left); }
  const goldOff = (row) => row.evaluate((el) => { const cs = getComputedStyle(el); const a = (cs.outlineColor.match(/rgba?\(([^)]*)\)/) || [, '0,0,0,1'])[1].split(',').map(Number); return cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) === 0 || (a.length === 4 && a[3] === 0); });
  assert.ok(await goldOff(sgRow), 'TAKE-3: the gold highlight is gone before the ring goes inside the card');
  await blockStill(sp, [owed, next], 'sam');
  // The bandleader's note (Dec 14): say that the picture's play button plays the song. Shown, not tapped (it leaves the app).
  const listen = sgRow.locator('.sg-listen');
  assert.match(await listen.getAttribute('aria-label'), /^Listen to .* on YouTube$/);
  R.say(sam, 'suglisten');
  await R.show(sam, listen);
  await R.settle();
  // Truth review of 72d35357: the card asks for a vote, so how to vote is said, with both thumbs ringed (not tapped).
  const up = sgRow.locator('.sg-yes'), down = sgRow.locator('.sg-no');
  assert.match(flat(await up.innerText()), /^👍 \d/); assert.match(flat(await down.innerText()), /^👎 \d/);
  await blockStill(sp, [up, down], 'thumbs');
  R.say(sam, 'vote');
  await RR.along(sam, 'vote', [[[up, down], 'To vote']]);
  await R.settle();
  R.say(sam, 'sugwhen');   // take-1 frame review: the next-reminder line ringed again while its rule is said
  await RR.along(sam, 'sugwhen', [[[owed, next], 'Song reminders']]);
  R.say(sam, 'sugx');
  await P.quick(sam, sp.locator('#oot-sugg .sg-close'));
  R.seg.end(g, sam);

  // ── Pat: the same card, with Pat's call. ──
  // Timing review of 72d35357: Pat's segment starts on Home, and Pat's taps open Song suggestions on camera. The app gives Pat
  // no banner or Home notice here (Pat's own vote is in, and it isn't Pat's call yet).
  assert.equal(await p.locator('#home-suggestion-notice').isVisible(), false, 'nothing on Home leads Pat to the song');
  await p.waitForSelector('#sc-home.on #home-menu-btn');
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1400);   // take-3 review: Pat's phone held ~1.2 s after the switch
  R.say(pat, 'patsongs');
  await P.quick(pat, p.locator('#tb-songs'));
  await p.waitForSelector('#sc-songs.on #songs-menu-btn');
  { const b = await p.locator('#songs-menu-btn').boundingBox(); assert.ok(b.x > 206 && b.y < 200, 'the three dots are at the top right: ' + JSON.stringify(b)); }
  R.say(pat, 'patdots');
  await P.quick(pat, p.locator('#songs-menu-btn'));
  const sugItem = p.locator('.ss-sugg');
  await sugItem.waitFor({ state: 'visible', timeout: 10000 });
  await lateWatch(p, '#oot-sugg');
  R.say(pat, 'patsug');
  await P.tap(pat, sugItem, 'Song suggestions', sugItem.locator('.songs-sheet-btn-label'));
  const patRem = p.locator('#oot-sugg .sg-row', { hasText: SONG }).locator('.sg-rem');
  await patRem.waitFor({ timeout: 15000 });
  assert.match(flat(await patRem.innerText()), /· Your call Wed, Dec 16\b/);   // review r2-B: the line says the date it shows
  await lateStop(p, 'Song suggestions (Pat)');
  await p.waitForFunction((t) => { const el = [...document.querySelectorAll('#oot-sugg .sg-row')].find((r) => r.textContent.includes(t)); if (!el) return false; const cs = getComputedStyle(el); const a = (cs.outlineColor.match(/rgba?\(([^)]*)\)/) || [, '0,0,0,1'])[1].split(',').map(Number); return cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) === 0 || (a.length === 4 && a[3] === 0); }, SONG, { timeout: 6000 });
  const patOwed = p.locator('#oot-sugg .sg-row', { hasText: SONG }).locator('.sg-owed');
  await blockStill(p, [patOwed, patRem], 'pat');
  R.say(pat, 'lead');
  await RR.along(pat, 'lead', [[[patOwed, patRem], 'Your call']]);
  await R.settle();
  R.say(pat, 'lead3');
  await RR.along(pat, 'lead3', [[[patOwed, patRem], 'After a week']]);
  R.seg.end(g, pat);

  // ── Sam: My notifications. ──
  if (RECORD) await sp.waitForTimeout(1500);   // the recording runs ~0.4 s behind the page: nothing off camera is left in it
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'home');
  await P.quick(sam, sp.locator('#tb-home'));
  await sp.waitForSelector('#sc-home.on #home-menu-btn');
  R.say(sam, 'dots');
  await lateWatch(sp, '#home-action-sheet');
  await P.quick(sam, sp.locator('#home-menu-btn'));
  await sp.locator('#home-action-sheet .songs-sheet-btn').first().waitFor({ state: 'visible', timeout: 10000 });
  await lateStop(sp, 'the Home menu');
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  const item = sp.locator('#home-menu-popup .hm-notif');
  const SCHED = '#oot-prefs .np-row[data-cat="schedule"]';
  R.say(sam, 'mine');
  // Language pass (Dec 24, the stage-setlist take-21 pattern): the dim is held from the My notifications tap, through
  // the sheet's opening, until the next line rings the rows as it starts (no bright frame of Home between the menu and
  // the sheet, and no ring before its line); that line starts 0.3 s after the sheet has stopped.
  if (!RECORD) { if (!(await sp.evaluate(() => !!window.__spot))) await sp.addScriptTag({ content: FOOTAGE2 }); await holdDimPrep(sp, item); }
  await holdDim(sp, SCHED, '#oot-prefs');
  if (RECORD) R.afterNextTap(async () => { await sp.waitForFunction(() => window.__holdLog && window.__holdLog.sheetUp, null, { timeout: 15000 }); await sp.waitForTimeout(300); });
  await P.tap(sam, item, 'My notifications', item.locator('.songs-sheet-btn-label'));
  if (!RECORD) await holdDimProof(sp, SCHED, 'My notifications', 'TUT-NOTIF');
  await sp.waitForSelector('#oot-prefs .np-save');
  const row = (cat) => sp.locator(`#oot-prefs .np-row[data-cat="${cat}"]`);
  assert.match(flat(await row('schedule').locator('b').innerText()), /^Schedule changes and cancellations$/);
  assert.match(flat(await row('chatter').locator('b').innerText()), /^Band chat \(routine\)$/);
  // Language pass (Dec 24): each row ringed on its own words (a 1.5 s clock ran them off the voice); the sheet glides to
  // a row below the fold before its line (no one-frame jump; footage only, a person would swipe).
  const gl = async (loc, what) => console.log('[TUT-NOTIF glide ' + what + ' px]', await glide(sp, loc, { ms: RECORD ? 600 : 100 }));
  await gl(row('chatter'), 'band chat');   // under the held dim
  R.say(sam, 'rows');
  await RR.along(sam, 'rows', [[['schedule', 'setlist', 'direct', 'chatter'].map(row), 'Each kind of alert'], [row('schedule'), 'schedule changes'], [row('chatter'), 'band chat']]);
  await R.settle();
  const quietRow = sp.locator('#oot-prefs .np-row', { has: sp.locator('.np-quiet') });
  const stageRow = sp.locator('#oot-prefs .np-row', { has: sp.locator('.np-stage-state') });
  assert.match(flat(await quietRow.innerText()), /Only schedule changes interrupt between/);
  // Truth review of 72d35357: a choice is made and saved on camera (without Save it's lost).
  const muteBtn = row('chatter').locator('.np-opt[data-v="mute"]');
  R.say(sam, 'mute');
  await P.tap(sam, muteBtn, 'Mute');
  assert.equal(await muteBtn.getAttribute('aria-pressed'), 'true');
  // CHAT-QUIETLY-MUTE (request 527, Dec 29): Band chat offers Alert me and Mute only. The app itself, on this phone: with Mute
  // a band chat message doesn't pop up.
  assert.deepEqual((await row('chatter').locator('.np-opt').allInnerTexts()).map(flat), ['Alert me', 'Mute'], 'Band chat has two choices');
  assert.equal(await sp.evaluate(() => _ootNotifAllowsWith(Object.assign({}, OOT_NOTIF_DEFAULTS, { chatter: 'mute' }), 'chatter')), false, 'Mute stops the pop-up, as the line says');
  await gl(stageRow, 'on stage');
  // Timing review of ba797921: the check box itself is ringed and tapped; the row is ringed as its times are spoken of.
  const quietBox = quietRow.locator('.np-quiet');
  console.log('[TUT-NOTIF Quiet hours box]', JSON.stringify(await quietBox.boundingBox()));
  await blockStill(sp, [quietBox], 'quietbox');
  await blockStill(sp, [quietRow], 'quiet'); await blockStill(sp, [stageRow.locator('.np-stage-on')], 'stage');
  R.say(sam, 'quiet');
  await P.quick(sam, quietBox);
  assert.equal(await quietRow.locator('.np-quiet').isChecked(), true, 'Quiet hours is on');
  R.say(sam, 'quiet2');
  await RR.along(sam, 'quiet2', [[quietRow, 'Only schedule changes']]);
  assert.deepEqual(await sp.evaluate(() => ['schedule', 'setlist', 'direct', 'chatter'].filter((c) => _ootNotifAllowsWith(Object.assign({}, OOT_NOTIF_DEFAULTS, { quiet: { on: true, from: '00:00', to: '23:59' } }), c))), ['schedule'], 'in quiet hours only schedule changes come through');
  assert.deepEqual(await sp.evaluate(() => ['schedule', 'setlist', 'direct', 'chatter'].filter((c) => _ootNotifAllowsWith(Object.assign({}, OOT_NOTIF_DEFAULTS, { onStageUntil: Date.now() + 3600e3 }), c))), ['schedule'], 'on stage only schedule changes come through');
  const stageBtn = stageRow.locator('.np-stage-on');
  assert.equal(flat(await stageBtn.innerText()), 'On stage for 3 hours');
  R.say(sam, 'stage');   // shown, not tapped: its tap saves at once and draws the sheet again
  await RR.along(sam, 'stage', [[stageBtn, 'Before a show']]);
  await R.settle();
  const saveBtn = sp.locator('#oot-prefs .np-save');
  await gl(saveBtn, 'Save');
  await glideStep(sp, RECORD, 'TUT-NOTIF', 'Save');
  await blockStill(sp, [saveBtn], 'save');
  assert.match(flat(await sp.innerText('#oot-prefs .np-phone-state')), /^On for this phone\./, 'phone alerts read as on a phone that has them on');
  { const h = { g }; R.say(sam, 'save');
    await saveToast(R, P, sam, h, saveBtn, 'Save', 'saved', /^Notification settings saved for Harbor Street Band$/, () => !document.getElementById('oot-prefs')); g = h.g; }
  await sp.waitForSelector('#sc-home.on #home-menu-btn');   // Save closes the sheet, back on Home
  { const kept = Object.values(await listDocs(testEnv, `bands/${B}/members/${await sp.evaluate(() => ME)}/settings`))[0];
    assert.equal(kept.chatter, 'mute'); assert.equal(kept.quiet.on, true); assert.equal(kept.onStageUntil, 0, 'On stage was only shown'); }
  if (RECORD) { await sp.evaluate(() => window.__spot(null, true)); await sp.waitForTimeout(450); }   // the ring is gone before the Up next card fades in
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-NOTIF taps]', JSON.stringify(P.taps()));

  // What it left behind: one automatic rehearsal reminder for each bandmate who hadn't answered (not Pat, who proposed
  // it), and one automatic suggestion reminder for each who hadn't voted (not Pat, who suggested it).
  const rem = Object.values(await listDocs(testEnv, `bands/${B}/reminders`));
  const reh = rem.filter((r) => r.proposalId), sug = rem.filter((r) => r.suggestionId);
  assert.equal(reh.length, 4, 'a rehearsal reminder for Sam, Eli, Jo and Dana');
  assert.equal(sug.length, 4, 'a suggestion reminder for Sam, Eli, Jo and Dana');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-NOTIF cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
