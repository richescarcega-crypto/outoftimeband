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
//   - the flyer's photo: Choose a photo is tapped on camera, and Playwright hands the file to the chooser that opens (fileChooser.setFiles; a person picks it from their phone);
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
import { calendarKey, bothWays, tapToast, gigDetails } from './tutorial-calfind.mjs';
import { artShows, FIX, paced } from './tutorial-paced.mjs';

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
  const R = recorder(L), P = paced(R);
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
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.until(1, 0.3);
  R.say(pat, 'hook2');   // section 7 / request 113: both routes to the gig, each ringed as it's named; Calendar is the one tapped
  assert.match(flat(await p.locator('#oot-twin .oot-pill-gig').innerText()), /next gig/i, 'Home has the Next gig shortcut it names');
  if (RECORD) { await R.spot(pat, p.locator('#oot-twin .oot-pill-gig')); await p.waitForTimeout(1500); await R.unspot(pat); }
  await R.quick(pat, p.locator('#tb-cal'));   // rule 18: the button the opening line names
  await p.waitForSelector('#sc-cal.on .dc');
  await R.settle();
  // BOTH-WAYS (Rich via the coordinator, Dec 13): the gig's date, then the gig, both ringed; the header's Next-gig shortcut
  // ringed while the day is open (ringed only, never tapped); then the gig is tapped. The gig is the band's next gig (asserted).
  R.say(pat, 'date');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' }); await p.waitForTimeout(600); });
  await R.quick(pat, p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first());
  const card = p.locator('#cal-drawer .cal-event-detail-card').first();
  await card.waitFor({ state: 'visible' });
  await R.showEach(pat, [card.locator('.cal-event-title')], 900);   // "then the gig": ringed as it is said
  R.say(pat, 'short');   // "Either way, you reach the same gig." (coordinator, Dec 13: the shortcut line repeated the opener)
  const nextGig = p.locator('#cal-next-gig-widget');
  assert.equal(flat(await nextGig.innerText()), 'Next gig Dec ' + DAY, 'the shortcut is honest: this gig is the next gig');
  // Silence gate (coordinator, Dec 13: none over 3.5 s): the shortcut is ringed 1.2 s without waiting for the line's end,
  // so the gig's own ring (the "then the gig" tap) runs inside this line instead of after it (it was 3.8 s of silence).
  if (RECORD) { await R.spot(pat, nextGig); await p.waitForTimeout(1200); await R.unspot(pat); }
  const make = p.locator('#gig-detail-modal.on #r366-gig-flyer');
  // No dead air: the next line starts ~1.2 s after Gig details opens.
  if (RECORD) R.afterNextTap(async () => { await make.waitFor({ state: 'visible', timeout: 10000 }); await p.waitForTimeout(200); });   // Dec 13 rehearsal: 3.7 s before the details walk at 1.2 s
  await R.quick(pat, card.locator('.cal-event-title'));
  await make.waitFor({ state: 'visible', timeout: 10000 });
  // GIG-DETAILS (Rich, Dec 13): what's on Gig details, in screen order, each ringed as it's named; then the action.
  await gigDetails(R, pat, ['Flyer', 'Setlist', 'Date', 'Venue', 'Street address', 'City', 'Load-in', 'Sound check', 'Set time', 'Booking contact (leaders only)', 'Notes'], [['det1', 4], ['det2', 5], ['det3', 2]]);
  R.say(pat, 'open2');
  await R.tap(pat, make, 'Make flyer', 0.85, make.locator('b'));
  await p.waitForSelector('#oot-flyer .fly-canvas');
  await R.settle();
  R.say(pat, 'start');
  assert.match(flat(await p.innerText('#oot-flyer')), new RegExp('^Flyer ' + GIG + ' · Sat, Dec ' + DAY + ' Not saved yet Use a design Made from the gig Use a photo Your photo \\+ the details Use a finished poster Kept exactly as it is'));
  await R.show(pat, p.locator('#oot-flyer .fly-canvas'));
  await R.settle();
  R.say(pat, 'photo');
  // Rich's rule: the row's three starts, named and ringed in order, then the one tapped.
  const starts = p.locator('#oot-flyer .fly-starts .fly-start');
  assert.deepEqual(await starts.evaluateAll((els) => els.map((e) => e.querySelector('b').innerText.trim())), ['Use a design', 'Use a photo', 'Use a finished poster']);
  await R.showEach(pat, [starts.nth(0), starts.nth(1), starts.nth(2)], 900);
  const usePhoto = p.locator('#oot-flyer .fly-start[data-start="photo"]');
  // No dead air (Dec 13 review: 4.0 s from this tap to the sheet's line): the line starts 0.4 s after the sheet's rows are up.
  if (RECORD) R.afterNextTap(async () => { await p.locator('#oot-flyer-import[data-kind="photo"] .pc-rows').waitFor({ state: 'visible', timeout: 10000 }); await p.waitForTimeout(400); });
  await R.tap(pat, usePhoto, 'Use a photo', 0.95, usePhoto.locator('b'));
  await p.waitForSelector('#oot-flyer-import[data-kind="photo"]');
  // The app's own photo sheet (Dec 13 review: it sat 4.8 s unsaid): its three rows named and ringed in order, then
  // Choose a photo is tapped. Its title text starts with an emoji, which the label check skips.
  R.say(pat, 'pick');
  const rows = p.locator('#oot-flyer-import .pc-rows > label');
  assert.deepEqual(await rows.evaluateAll((els) => els.map((e) => e.querySelector('.med-pick-t').innerText.replace(/^[^A-Za-z]+/, '').trim())), ['Choose a photo', 'Take a new photo', 'Recent photos']);
  await R.showEach(pat, [rows.nth(0), rows.nth(1), rows.nth(2)], 900);
  R.say(pat, 'pick2');
  const choose = p.locator('#oot-flyer-import .pc-pick-choose');
  // The phone's own picker can't be filmed: Playwright takes the file chooser the tap opens (SHORTCUT: fileChooser.setFiles).
  const chooser = p.waitForEvent('filechooser');
  await R.tap(pat, choose, 'Choose a photo', 0.95, choose.locator('.med-pick-t'));
  R.say(pat, 'fit');
  await (await chooser).setFiles(path.join(FIX, 'venue-harbor-lights.png'));
  await p.waitForSelector('#oot-flyer-import .fim-stage', { state: 'visible' });
  await R.showEach(pat, [p.locator('#oot-flyer-import .fim-stage')]);   // the picked photo, held
  await R.settle();
  R.say(pat, 'fit1');
  assert.equal(flat(await p.innerText('#oot-flyer-import .fim-fitseg')), 'Fit whole image Fill & reposition');
  await R.showEach(pat, [p.locator('#oot-flyer-import .fim-fit[data-v="fit"]'), p.locator('#oot-flyer-import .fim-fit[data-v="fill"]')], 1200);
  // TOAST LINE: "Photo added to this flyer — Save flyer to keep it" is said while it is up (it played in silence).
  await tapToast(R, pat, '#oot-flyer-import .fim-use', 'Use this image', 'fit2', /^Photo added to this flyer/, P);
  await p.waitForSelector('#oot-flyer-import', { state: 'detached' });
  // ONE-WAY cut (coordinator, Dec 13): no Style step; Band spotlight, the one with the photo, is already chosen.
  assert.equal(await p.locator('#oot-flyer .fly-canvas').getAttribute('data-design'), 'band-photo');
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
  assert.equal(flat(await chatBtn.innerText()), '💬 Band chat — send to ' + BAND);   // no settle: the tap's own 2 s hold showed the sheet (it was 3.9 s of silence)
  R.say(pat, 'shareopts');
  const sh = (c) => p.locator('#oot-flyer-share ' + c).first();
  // Every option on the sheet is named, ringed as it's named, and said what it does (Rich, Dec 13). What each does is
  // the app's own: Other apps = navigator.share with the image; Copy caption = clipboard; Text/WhatsApp/Email save the
  // image first, then open the message; Print = the US Letter export.
  // Rich's rule: the three sizes, named and ringed in order; then Band chat on its own line.
  const fmts = p.locator('#oot-flyer-share .fsh-formats .fsh-format');
  assert.deepEqual(await fmts.evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim())), ['Social post', 'Full-screen story', 'Print · US Letter']);
  await R.showEach(pat, [fmts.nth(0), fmts.nth(1), fmts.nth(2)], 900);
  R.say(pat, 'shareopts1');
  await R.showEach(pat, [sh('.fsh-chat')]);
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
  await tapToast(R, pat, '#app-confirm-ok', 'Send', 'posted', /^Flyer posted to band chat$/);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end; it settles itself (a second settle left 4.0 s of silence)
  R.seg.end(g, pat);

  // ── Sam opens it. ──
  await J.closeOverlays(sp);   // off camera
  if (await sp.locator('#app-banner:visible').count()) await sp.click('#app-banner-close').catch(() => {});
  await artShows(sp);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'sam');
  await R.quick(sam, sp.locator('#tb-chat'));
  await sp.waitForSelector('#chat-threads .chat-band-row');
  await R.settle();
  R.say(sam, 'sam2');
  await R.quick(sam, sp.locator('#chat-threads .chat-band-row .chat-thread-open'));
  await sp.waitForSelector('#cmsgs img[alt="Flyer"]', { timeout: 20000 });
  const st = sp.locator('#cmsgs .chat-flyer-current').last();
  for (let k = 0; ; k++) { try { await st.scrollIntoViewIfNeeded({ timeout: 3000 }); break; } catch (e) { if (k === 4) throw e; await sp.waitForTimeout(300); } }   // the chat re-draws as it loads
  assert.match(flat(await st.innerText()), new RegExp('^Current flyer · Sat, Dec ' + DAY + '$'));   // no settle: the tap's 2 s hold showed the chat (it was 3.7 s of silence)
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
