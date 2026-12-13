// Browser story TUT-FLY (TUT-RECUT 21, from gig-flyer and photos-images 21–23): the lesson "Make and share a gig flyer",
// on two phones, in template 2. Harbor Street Band has its five people, its logo and band photo, the profile photos,
// and a gig on Saturday Dec 19 (booked off camera).
// Pat: Calendar → Dec 19 → Make flyer → the flyer is filled from the gig → Use a photo → a photo → Use this image → the
// details on the photo → Style (each one ringed; Band spotlight kept) → Done → Save flyer → Share → Band chat → Send. Sam: Home → Chat →
// Band Chat → the flyer, marked Current flyer → tap → full size with Share and Download.
//
// It also proves CONFIRM-ICON (Send flyer? shows a check, not a bin) and FLY-DIMS (the size once, after the shape).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/flyer/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after (harborStreet); the art and profile photos go to the app's pickers with setInputFiles;
//   - the gig is added off camera through Calendar (the lesson "Book a gig" shows that);
//   - the flyer's photo is handed to the app's file picker with setInputFiles (a person picks it from their phone);
//   - the Style tool is scrolled clear of the sticky Save flyer bar with scrollIntoView (a finger scroll);
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, BAND } from './tutorial-kit.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { calendarKey, bothWays, tapToast } from './tutorial-calfind.mjs';
import { artShows, FIX } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('flyer', { v2: true });
const GIG = 'Pier Street Social', VENUE = 'Pier Street Hall', DAY = 19;
const LONG = 'Saturday, December 19';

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

test('TUT-FLY Make and share a gig flyer: Pat makes one from the gig with his own photo, changes its style, saves and sends it to band chat; Sam opens it full size', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const pat = await J.phone('TUTFLY-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTFLY-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init: clockScript(CLOCK) });
  await J.addGig(p, { months: 0, day: DAY, name: GIG, venue: VENUE, settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 10: every lesson starts on Home, with the band's logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat makes the flyer. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'hook');
  await R.quick(pat, p.locator('#tb-cal'));   // rule 18: the button the opening line names
  await p.waitForSelector('#sc-cal.on .dc');
  await R.settle();
  await calendarKey(R, pat);   // Rich, Dec 13: the key, then both ways to a gig
  await bothWays(R, pat, DAY, 'Next gig Dec ' + DAY, ['.r633-flyer-pill', '.r633-setlist-pill', '.cal-ev-kebab']);
  const make = p.locator('#cal-drawer .cal-event-detail-card .r633-flyer-pill').first();
  await make.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'open2');
  await R.tap(pat, make, 'Make flyer');
  await p.waitForSelector('#oot-flyer .fly-canvas');
  await R.settle();
  R.say(pat, 'start');
  assert.match(flat(await p.innerText('#oot-flyer')), new RegExp('^Flyer ' + GIG + ' · Sat, Dec ' + DAY + ' Not saved yet Use a design Made from the gig Use a photo Your photo \\+ the details Use a finished poster Kept exactly as it is'));
  await R.show(pat, p.locator('#oot-flyer .fly-canvas'));
  await R.settle();
  R.say(pat, 'photo');
  const usePhoto = p.locator('#oot-flyer .fly-start[data-start="photo"]');
  await R.tap(pat, usePhoto, 'Use a photo', 0.95, usePhoto.locator('b'));
  await p.waitForSelector('#oot-flyer-import[data-kind="photo"]');
  await R.settle();
  R.say(pat, 'fit');
  // The phone's own photo picker can't be filmed: the line says where it happens (SHORTCUT: setInputFiles).
  await p.setInputFiles('#oot-flyer-import .fim-file', path.join(FIX, 'venue-harbor-lights.png'));
  await p.waitForSelector('#oot-flyer-import .fim-stage', { state: 'visible' });
  await R.showEach(pat, [p.locator('#oot-flyer-import .fim-stage')]);   // the picked photo, held
  await R.settle();
  R.say(pat, 'fit1');
  assert.equal(flat(await p.innerText('#oot-flyer-import .fim-fitseg')), 'Fit whole image Fill & reposition');
  await R.showEach(pat, [p.locator('#oot-flyer-import .fim-fit[data-v="fit"]'), p.locator('#oot-flyer-import .fim-fit[data-v="fill"]')], 1200);
  await R.tap(pat, '#oot-flyer-import .fim-use', 'Use this image');
  await p.waitForSelector('#oot-flyer-import', { state: 'detached' });
  await R.settle();
  R.say(pat, 'fit2');
  await R.show(pat, p.locator('#oot-flyer .fly-canvas'));
  await R.settle();
  R.say(pat, 'style');
  const style = p.locator('#oot-flyer .fly-tool[data-tool="style"]');
  // Scrolled up clear of the sticky Save flyer bar, as a finger would (scrollIntoViewIfNeeded left it under the bar).
  await style.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await R.tap(pat, style, 'Style');
  await p.waitForSelector('#oot-flyer-panel[data-tab="style"]');
  await R.settle();
  // Every style ringed in turn; Pat keeps Band spotlight, the one that shows the photo (the others replace it with the
  // venue or lettering: picking one would lose the photo the lesson just added).
  const styles = p.locator('#oot-flyer-panel .fly-style');
  assert.deepEqual(await styles.evaluateAll((els) => els.map((e) => e.getAttribute('data-design'))), ['band-photo', 'venue-art', 'club', 'type']);
  assert.equal(await p.locator('#oot-flyer .fly-canvas').getAttribute('data-design'), 'band-photo');
  R.say(pat, 'style2');
  await R.showEach(pat, [0, 1, 2, 3].map((k) => styles.nth(k)), 1000);
  R.say(pat, 'style2b');
  await R.showEach(pat, [styles.nth(0)]);
  await R.settle();
  R.say(pat, 'style3');
  await R.tap(pat, '#oot-flyer-panel .flp-done', 'Done');
  await p.waitForSelector('#oot-flyer-panel', { state: 'detached' });
  await R.settle();
  R.say(pat, 'save');
  await R.showEach(pat, [p.locator('#oot-flyer .fly-canvas')]);   // before Save: what it saves (Rich, Dec 13)
  await tapToast(R, pat, '#oot-flyer .fly-save', 'Save flyer', 'saved', /^Flyer saved$/);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await p.waitForSelector('#oot-flyer[data-view="saved"] .fly-share');
  assert.match(flat(await p.innerText('#oot-flyer')), /✓ Saved · by Pat Rivera This is the image bandmates get\./);
  R.say(pat, 'saved2');
  await R.showEach(pat, [p.locator('#oot-flyer .fly-status').first(), p.locator('#oot-flyer .fly-saved-note')]);   // the notes, said while they're up
  await R.settle();
  R.say(pat, 'share');
  await R.tap(pat, '#oot-flyer .fly-share', 'Share');
  await p.waitForSelector('#oot-flyer-share .fsh-chat');
  await p.waitForFunction(() => /×/.test((document.querySelector('#oot-flyer-share .fsh-dims') || {}).textContent || ''), null, { timeout: 15000 });
  assert.equal(flat(await p.innerText('#oot-flyer-share .fsh-dims')), 'Full-screen story · 9:16 · 1080×1920');
  const chatBtn = p.locator('#oot-flyer-share .fsh-chat');
  assert.equal(flat(await chatBtn.innerText()), '💬 Band chat — send to ' + BAND);
  await R.settle();
  R.say(pat, 'shareopts');
  const sh = (c) => p.locator('#oot-flyer-share ' + c).first();
  // Every option on the sheet is named, ringed as it's named, and said what it does (Rich, Dec 13). What each does is
  // the app's own: Other apps = navigator.share with the image; Copy caption = clipboard; Text/WhatsApp/Email save the
  // image first, then open the message; Print = the US Letter export.
  await R.showEach(pat, [sh('.fsh-formats'), sh('.fsh-chat')]);
  R.say(pat, 'shareopts2');
  await R.showEach(pat, [sh('.fsh-apps')]);
  R.say(pat, 'shareopts3');
  await R.showEach(pat, [sh('.fsh-download'), sh('.fsh-caption')]);
  R.say(pat, 'shareopts4');
  await R.showEach(pat, [sh('.fly-social')]);
  R.say(pat, 'shareopts5');
  await R.showEach(pat, [sh('.fsh-sms'), sh('.fsh-wa'), sh('.fsh-email')]);
  R.say(pat, 'shareopts6');
  await R.showEach(pat, [sh('.fsh-print')]);
  assert.equal(flat(await sh('.fsh-apps').innerText()), '⇧ Other apps — Messages, WhatsApp, Instagram…');
  assert.equal(flat(await sh('.fsh-caption').innerText()), '⧉ Copy caption');
  await chatBtn.scrollIntoViewIfNeeded();
  await R.settle();
  R.say(pat, 'share2');
  await R.quick(pat, chatBtn);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), new RegExp('^Send flyer to ' + BAND + '\\? This posts the saved flyer \\(' + VENUE + '\\) to ' + BAND + '\'s band chat\\.'));
  assert.equal(await p.getAttribute('#app-confirm-icon svg path', 'd'), 'M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.5-1.5z', 'CONFIRM-ICON: a check, not a bin');
  await R.settle();
  R.say(pat, 'share3');
  await R.showEach(pat, [p.locator('#app-confirm-message')]);   // before Send: what it posts
  await tapToast(R, pat, '#app-confirm-ok', 'Send', 'posted', /^Flyer posted to band chat$/);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam opens it. ──
  await J.closeOverlays(sp);   // off camera
  if (await sp.locator('#app-banner:visible').count()) await sp.click('#app-banner-close').catch(() => {});
  await artShows(sp);
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'sam');
  await R.quick(sam, sp.locator('#tb-chat'));
  await sp.waitForSelector('#chat-threads .chat-band-row');
  await R.settle();
  R.say(sam, 'sam2');
  await R.quick(sam, sp.locator('#chat-threads .chat-band-row .chat-thread-open'));
  await sp.waitForSelector('#cmsgs img[alt="Flyer"]', { timeout: 20000 });
  const st = sp.locator('#cmsgs .chat-flyer-current').last();
  for (let k = 0; ; k++) { try { await st.scrollIntoViewIfNeeded({ timeout: 3000 }); break; } catch (e) { if (k === 4) throw e; await sp.waitForTimeout(300); } }   // the chat re-draws as it loads
  assert.match(flat(await st.innerText()), new RegExp('^Current flyer · Sat, Dec ' + DAY + '$'));
  await R.settle();
  R.say(sam, 'sam2b');
  await R.show(sam, st);
  await R.settle();
  R.say(sam, 'sam3');
  await R.quick(sam, sp.locator('#cmsgs img[alt="Flyer"]').last());
  await sp.waitForFunction(() => /SHARE\s+DOWNLOAD|Share\s+Download/i.test(document.body.innerText), null, { timeout: 10000 });
  assert.match(flat(await sp.innerText('body')), new RegExp('📢 ' + VENUE + ' — ' + LONG + ' · Show 8:00 PM SHARE DOWNLOAD'));
  await R.settle();
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: one saved flyer for the gig, version 1, in the venue marquee style on Pat's photo.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const fl = Object.values(await listDocs(testEnv, `bands/${B}/flyers`));
  assert.deepEqual(fl.map((x) => [x.version, x.design, x.text && x.text.date, x.text && x.text.venue]), [[1, 'band-photo', LONG, VENUE]]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-FLY cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
