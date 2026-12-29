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
// on that song, Still to vote and the next reminder → the X. Pat (bandleader): the same card says when it's Pat's call.
// Sam: Home → ⋮ → My notifications → the rows, Quiet hours and On stage → the X.
// Lock-screen alerts are not shown or claimed: the live app has none yet (NOTIFICATIONS.md); the banners are the app's
// own in-app alerts, which every build shows.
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
//   - Pat's Song suggestions is opened off camera (Songs tab → ⋮ → Song suggestions) before his segment;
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
import { richRules } from './tutorial-richrules.mjs';
import { glide, glideStep, holdDim, holdDimPrep, holdDimProof, xStill } from './tutorial-holddim.mjs';
import { TITLES } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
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
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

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
  if (RECORD) await sp.waitForTimeout(6500);   // the join and "saved" toasts have gone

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
  await p.evaluate(clockScript(THU1));   // SHORTCUT: time passes on Pat's phone
  await p.evaluate(() => _ootRehSweepNow());   // SHORTCUT: the app's reminder check, run now instead of on its timer
  const banner = sp.locator('#app-banner');
  // Take-2 filming (aborted): the app's banner goes after 5 s (showAppBanner), and the suggestion's had gone before its
  // tap line ended. Each banner's tap line starts as the banner comes in, and must end (with the tap) inside its 5 s:
  // checked from the narration's measured word ends (every run), and on film from when the banner was seen.
  const BANNER_MS = 5000;
  const bannerFits = (id, upAt) => {
    const need = L.spoken(id) * 1000 + 400;   // the line's words, then the kit's tap (≤ 0.15 s after them) and a margin
    assert.ok(need < BANNER_MS, `"${id}" (${L.spoken(id).toFixed(2)} s) fits inside the banner's 5 s`);
    if (RECORD) assert.ok(Date.now() - upAt + need < BANNER_MS, `the banner is still up when "${id}" ends: up ${Date.now() - upAt} ms before its line`);
  };
  await sp.waitForFunction(() => { const b = document.getElementById('app-banner'); return b && b.style.display === 'block' && /^Reminder: /.test(document.getElementById('app-banner-title').textContent); }, null, { timeout: 15000 });
  let upAt = Date.now();
  assert.match(flat(await sp.innerText('#app-banner-title')), /^Reminder: /);
  // Dec 29: Home fits the phone, so it can't scroll, and the foot of the hero's three dots shows just under this banner,
  // where the ring's bottom line ran across it, on the banner's edge or 13 px below it (the button's box goes on under the
  // banner). The ring's foot is drawn on the banner's own edge instead, just inside it (footage only).
  { const kb = await sp.locator('#home-menu-btn').boundingBox(), bb = await banner.boundingBox(), foot = bb.y + bb.height, pad = -1;
    console.log('[TUT-NOTIF dots under the banner]', JSON.stringify({ dots: kb.y + kb.height, banner: foot, pad }));
    if (kb.y + kb.height > foot && kb.y < foot) await sp.evaluate(([bottom, b]) => { window.__ringSetFor = (window.__ringSetFor || []).concat([{ bottom, b }]); }, [foot, pad]); }
  bannerFits('rehtap', upAt);
  R.say(sam, 'rehtap');
  await P.quick(sam, banner);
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
  R.say(sam, 'rehstop');
  await RR.along(sam, 'rehstop', [[[mine, vote], 'once you answer']]);

  // ── The song-suggestion reminder: a day after Pat posted it. ──
  // Take-1 review: the banner comes in right after this line; the next one says who suggested it (take 2: brought in mid-line, it
  // had gone before its tap line ended).
  R.say(sam, 'sug');
  await R.untilWords(0);
  await p.evaluate(clockScript(THU2));   // SHORTCUT: time passes on Pat's phone
  await p.evaluate(() => _ootRehSweepNow());   // SHORTCUT: the app's reminder check, run now
  await sp.waitForFunction(() => { const b = document.getElementById('app-banner'); return b && b.style.display === 'block' && /Song suggestion/.test(document.getElementById('app-banner-title').textContent); }, null, { timeout: 15000 });
  upAt = Date.now();
  bannerFits('sugtap', upAt);
  R.say(sam, 'sugtap');
  const sgRow = sp.locator('#oot-sugg .sg-row.sg-focus');
  // Take-3 review: the app's reminder highlight is gold for 2.5 s from the song's opening, then fades over 1 s; the
  // opening is timed here so the gold is checked gone before the lesson's ring goes inside the card.
  let openAt = null;
  if (RECORD) R.afterNextTap(async () => { await sgRow.waitFor({ state: 'visible', timeout: 15000 }); openAt = Date.now(); await sp.waitForTimeout(2000); });
  await P.quick(sam, banner);
  if (!RECORD) openAt = Date.now();
  await sgRow.waitFor({ state: 'visible', timeout: 15000 });
  const owed = sgRow.locator('.sg-owed'), next = sgRow.locator('.sg-rem');
  assert.match(flat(await sgRow.innerText()), new RegExp(SONG));
  assert.match(flat(await owed.innerText()), /^Still to vote: .*Sam Okafor/);
  assert.match(flat(await next.innerText()), /^Next automatic reminder goes to /);
  await sp.waitForTimeout(600);
  // Language pass (Dec 24): the card, Still to vote and the next reminder each ringed on their own words (a 1.5 s
  // clock ran the second ring ahead of "the next reminder").
  // Take-1 frame review: the app keeps a gold border on a song opened from a reminder (~20 s), so later rings sat inside a
  // second gold box. The app's look is the bandleader's call (CHECKLIST: let it fade); the video says what it is.
  // Take-3 review: with the fade, "highlighted in gold" came after the gold had gone. The line now says where the song
  // opens and why, with the card ringed.
  R.say(sam, 'sugopen');
  if (RECORD) await R.spot(sam, sgRow); else R.commit();   // ringed as the line starts (check G)
  await R.until(1, 0); await P.hold(sam, 300);   // the ring goes straight on to Still to vote (no dim drop)
  // Take-3 review: the gold outline is gone (≥ 3.6 s after opening) before the lesson's ring goes inside the card.
  { const left = openAt + 3600 - Date.now(); if (left > 0) await sp.waitForTimeout(left); }
  const goldOff = (row) => row.evaluate((el) => { const cs = getComputedStyle(el); const a = (cs.outlineColor.match(/rgba?\(([^)]*)\)/) || [, '0,0,0,1'])[1].split(',').map(Number); return cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) === 0 || (a.length === 4 && a[3] === 0); });
  assert.ok(await goldOff(sgRow), 'TAKE-3: the gold highlight is gone before the ring goes inside the card');
  R.say(sam, 'sugcard');
  await RR.along(sam, 'sugcard', [[owed, "who's still to vote"], [next, 'the next reminder']]);
  await R.settle();
  // The bandleader's note (Dec 14): say that the picture's play button plays the song. Shown, not tapped (it leaves the app).
  const listen = sgRow.locator('.sg-listen');
  assert.match(await listen.getAttribute('aria-label'), /^Listen to .* on YouTube$/);
  R.say(sam, 'suglisten');
  await R.show(sam, listen);
  await R.settle();
  R.say(sam, 'sugwhen');   // take-1 frame review: the next-reminder line ringed again while its rule is said
  await R.show(sam, next);
  R.say(sam, 'sugx');
  await P.quick(sam, sp.locator('#oot-sugg .sg-close'));
  R.seg.end(g, sam);

  // ── Pat: the same card, with Pat's call. Opened off camera. ──
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.click('#songs-menu-btn');
  await p.locator('.ss-sugg').click();
  const patRem = p.locator('#oot-sugg .sg-row', { hasText: SONG }).locator('.sg-rem');
  await patRem.waitFor({ timeout: 15000 });
  assert.match(flat(await patRem.innerText()), /· Your call Wed, Dec 16\b/);   // review r2-B: the line says the date it shows
  if (RECORD) await p.waitForTimeout(800);
  // Take-3 review: Pat's card, opened off camera, shows no gold on his segment.
  await p.waitForFunction((t) => { const el = [...document.querySelectorAll('#oot-sugg .sg-row')].find((r) => r.textContent.includes(t)); if (!el) return false; const cs = getComputedStyle(el); const a = (cs.outlineColor.match(/rgba?\(([^)]*)\)/) || [, '0,0,0,1'])[1].split(',').map(Number); return cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) === 0 || (a.length === 4 && a[3] === 0); }, SONG, { timeout: 6000 });
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1500);   // take-3 review: Pat's phone held ~1.2 s after the switch (0.73 s with 1.2 s here)
  R.say(pat, 'lead');
  await P.show(pat, patRem);
  await R.settle();
  R.say(pat, 'lead2');
  // Language review (Dec 23): the two buttons are named in their own words and ringed as they're said.
  { const card = p.locator('#oot-sugg .sg-row', { hasText: SONG }).first();
    const accept = card.locator('.sg-accept'), decline = card.locator('.sg-decline');
    await R.sameLabel(pat, accept, 'Accept into Songs'); await R.sameLabel(pat, decline, 'Decline');
    // Take-3 review: Still to vote is ringed on "After a week, or once everyone votes" (nothing was ringed there).
    const owedP = card.locator('.sg-owed');
    assert.match(flat(await owedP.innerText()), /^Still to vote: /);
    await RR.along(pat, 'lead2', [[owedP, 'After a week'], [accept, 'Accept into Songs'], [decline, 'Decline']]); }
  R.seg.end(g, pat);

  // ── Sam: My notifications. ──
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'home');
  await P.quick(sam, sp.locator('#tb-home'));
  await sp.waitForSelector('#sc-home.on #home-menu-btn');
  R.say(sam, 'dots');
  await P.quick(sam, sp.locator('#home-menu-btn'));
  await sp.locator('#home-action-sheet .songs-sheet-btn').first().waitFor({ state: 'visible', timeout: 10000 });
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  const item = sp.locator('#home-menu-popup .hm-notif');
  const SCHED = '#oot-prefs .np-row[data-cat="schedule"]';
  R.say(sam, 'mine');
  // Language pass (Dec 24, the stage-setlist take-21 pattern): the dim is held from the My notifications tap, through
  // the sheet's opening, until the next line rings the rows as it starts (no bright frame of Home between the menu and
  // the sheet, and no ring before its line); that line starts 0.3 s after the sheet has stopped.
  if (!RECORD) { await sp.addScriptTag({ content: FOOTAGE2 }); await holdDimPrep(sp, item); }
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
  await RR.along(sam, 'rows', [[['schedule', 'setlist', 'direct', 'chatter'].map(row), 'Each kind of message'], [row('schedule'), 'schedule changes'], [row('chatter'), 'band chat']]);
  await R.settle();
  const quietRow = sp.locator('#oot-prefs .np-row', { has: sp.locator('.np-quiet') });
  const stageRow = sp.locator('#oot-prefs .np-row', { has: sp.locator('.np-stage-state') });
  assert.match(flat(await quietRow.innerText()), /Only schedule changes interrupt between/);
  await gl(stageRow, 'on stage');
  R.say(sam, 'quiet');
  await RR.along(sam, 'quiet', [[quietRow, 'Quiet hours'], [stageRow, 'On stage']]);   // review r2-B: Quiet hours ringed while it's said, then On stage
  await R.settle();
  await gl(row('schedule'), 'schedule');
  R.say(sam, 'quiet2');   // the Quiet hours row's own words: only schedule changes interrupt
  await P.show(sam, row('schedule'));   // review r1-B: the Schedule changes row, ringed while it's said
  await R.settle();
  // Take-1 frame review: the sheet snapped ~86 px to its top in one frame as the X was ringed (the X is in its pinned
  // header). It's glided to its top first, and must not move while the X is ringed and tapped (xStill).
  R.say(sam, 'close');
  await xStill(sp, sp.locator('#oot-prefs .np-close'), () => P.quick(sam, sp.locator('#oot-prefs .np-close')), { record: RECORD, tag: 'TUT-NOTIF' });
  await sp.waitForSelector('#oot-prefs', { state: 'detached' });
  // TRUTH (take-64 review, Dec 25): since CLOSE-BACK-ALL the X goes back to the Home ⋮ menu it was opened from, as the
  // line now says (it said "back to Home").
  await sp.locator('#home-menu-popup[data-oot-returned]').waitFor({ state: 'visible', timeout: 5000 });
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
