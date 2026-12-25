// Browser story TUT-2BAND (TUT-RECUT lesson 7a; rebuilt Dec 13 for Rich's request 140; re-scripted Dec 24 for the lesson
// band): "Start or join a second band, and switch between them", in template 2, paced by tutorial-paced.mjs.
// It starts from the lesson band (lesson-band.mjs) before the trio: Harbor Street Band with its history.
// Dana's phone (a musician, sax, in Harbor Street Band): the scenario, Dana's Musician pill ringed ("any member can
// start a band") → Home ⋮ → Create another band → "The Low Tide Trio" → Create my band → the new band's Home: + Add your
// logo → the logo → Circle → Save, Add a band photo → the photo → Show the whole photo → Save, each Add button gone, Home ⋮
// and Change band photo (its screen closed with the X), a pointer to Make it your band → Mates → Invite a musician for
// Pat (Create invitation link, Text it), then Invite another and Maya's link the same way, shown quickly (request 140).
// Pat's phone (already in the app and signed in): the link asks "Join The Low Tide Trio?" → Join band → Switch lists both
// bands. Maya's phone (new to the app): the invitation, with a pointer to Invite your musicians for the sign-up. Back on
// Dana's phone: Pat and Maya on Mates → Pat's ⋮ → Change role → Admin → Switch → both bands → Harbor Street Band (its
// Mates as they were, without Maya) → the removal line → Next. The trio is left as every other lesson shows it.
// It also proves: Dana owns the new band and is still a musician in Harbor Street Band; Pat is an Admin of the trio and
// Maya a musician, and Maya is not in Harbor Street ("nothing crosses between bands").
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: Harbor Street Band's history (songs, gigs, setlists, pay, chat, contacts) is written straight to the
//     emulator database with admin access (lesson-band.mjs seedHistory, without the trio); join stamps and colours
//     rewritten (joinOrder);
//   - Harbor Street Band, its people, logo and photos are made off camera through the app's screens (lessonBand); Sam,
//     Eli and Jo join on phones closed straight after;
//   - each picture is handed to the picker with setInputFiles: Rich's Low Tide Trio logo and photo; Pat's and Dana's
//     profile photos in the trio and the trio's instruments are set off camera through the app's own screens;
//   - the links are handed to Pat's and Maya's phones by the test (page.goto), as if opened from a text; Text it is
//     tapped on camera, but the phone's messages app can't be filmed, so the test stops that tap before it leaves the
//     app (a click listener added by an init script on Dana's phone, in the plain run too);
//   - Maya's account and Join band are done off camera on Maya's phone, through the app's own screens;
//   - Maya's link is made "the same way" under one line (Rich, request 140), with the app's own buttons but no tap
//     outlines (the one-line-per-tap rule is waived there, at his request);
//   - Dana's X on the invite screen after Maya's link is tapped off camera (the app's own button), while Pat's and
//     Maya's phones are shown; Pat's phone goes back to the trio from the band list off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off (composeBrowserRules default);
//   - footage only: the invitation link blurred on Dana's phone (a style added by an init script), the gold ring and dim,
//     tap ripples, badges in the cut (toasts are never hidden: each is said while up).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { RECORD, lesson, recorder, cut2, flat, BAND, CAST, freshenInvites } from './tutorial-kit.mjs';
import { paced, ART, HARBOR_ART } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { homeHasArt, keepCut, held, toastTap } from './tutorial-recut.mjs';
import { glide } from './tutorial-holddim.mjs';
import { lessonBand, myPhoto, setInstruments, CAST as LB_CAST } from './lesson-band.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('second-band', { v2: true });
const TRIO = 'The Low Tide Trio';
const PW = 'harbor-street-2026';
// Rich's Low Tide Trio art (request 140): fictional-band art he supplied for this video.
const TRIO_ART = { logo: path.join(ART, 'low-tide-trio-logo.png'), photo: path.join(ART, 'low-tide-trio-photo.png') };
const haveTrioArt = fs.existsSync(TRIO_ART.logo) && fs.existsSync(TRIO_ART.photo);
const MAYA = LB_CAST.maya;   // Maya Torres, new to the app (lesson-band.mjs)
// Footage only: the invitation link is blurred on Dana's phone (a test address, and a real one would be private).
const BLUR = `document.addEventListener('DOMContentLoaded', function () { var s = document.createElement('style'); s.textContent = '#oot-invite .inv-link{filter:blur(7px)}'; document.head.appendChild(s); });`;
// SHORTCUT (named in the header): Text it's sms: link would leave the app for the phone's messages app, which a test
// browser hasn't got; the tap is stopped there.
const NOSMS = `document.addEventListener('click', function (e) { var a = e.target && e.target.closest && e.target.closest('#oot-invite .inv-text'); if (a) { e.preventDefault(); window.__textedAt = Date.now(); } }, true);`;
const mate = (page, name) => page.locator('#ml [data-mid]', { hasText: name }).first();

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

test('TUT-2BAND A second band: Dana starts The Low Tide Trio, gives it a look, invites Pat (in the app) and Maya (new), makes Pat an Admin, and switches back to Harbor Street Band', { timeout: 600000 }, async () => {
  if (RECORD && !haveTrioArt) throw new Error('waiting for Rich\'s Low Tide Trio logo and photo in ' + ART);
  const art = haveTrioArt ? TRIO_ART : HARBOR_ART;
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUT2B-pat', [], L.INIT, L.VCTX);   // filmed: Pat joins the trio
  pat.t0 = Date.now();
  const dana = await J.phone('TUT2B-dana', [], L.INIT + '\n' + BLUR + '\n' + NOSMS, L.VCTX);
  dana.t0 = Date.now();
  const dp = dana.page;
  dp.on('dialog', (x) => x.dismiss().catch(() => {}));
  const pp = pat.page;
  // Off camera: the lesson band before the trio (Harbor Street Band and its history; no Low Tide Trio, no Maya).
  await lessonBand(J, testEnv, { pat, dana }, { trio: false });
  assert.equal(Object.values(await listDocs(testEnv, 'bands')).filter((b) => b.name === TRIO).length, 0, 'TRUTH: no trio yet');
  await J.openTab(pp, 'home', '#home-menu-btn');
  await J.openTab(dp, 'home', '#home-menu-btn');
  await homeHasArt(dp);
  if (RECORD) await dp.waitForTimeout(6500);   // the "joined" toasts have gone

  // ── Dana's phone: the scenario, the new band, its look. ──
  let g = R.seg.start(dana, 'dana');
  await P.hold(dana, 1200);
  R.say(dana, 'hook');
  await P.settle(dana);
  R.say(dana, 'hook2');
  await P.show(dana, dp.locator('#oot-band-bar .bb-name'));   // take-9 review: the band named, ringed
  await P.settle(dana);
  R.say(dana, 'anyone');   // Dana's own role, ringed: a musician here, not an admin
  assert.equal((await dp.innerText('#oot-band-bar .bb-role')).trim(), 'Musician');
  await P.show(dana, dp.locator('#oot-band-bar .bb-role'));
  await P.settle(dana);
  R.say(dana, 'dots');
  await P.quick(dana, dp.locator('#home-menu-btn'));
  const mk = dp.locator('#home-menu-popup .hm-new-band');
  await mk.waitFor({ state: 'visible' });
  // Review r1 (Dec 17): swiped all the way down, as a thumb would, so no section label is cut in half at the top.
  // MENU RULE (bandleader, Dec 17): the menu stays open and is seen; no option is listed or rung.
  // Take-8 review: the swipe jumped to the bottom before this line, hiding Help & tutorials as it was named. The menu
  // now sits at the top while the line is said; the thumb swipe (stepped, not one jump) comes with "Create another band".
  R.say(dana, 'more');
  await R.untilWords();
  // Take-10 review: the swipe inside "create" put the ring up late (tap 0.69 s after its words), and the lower half of
  // the menu showed only 0.8 s. The thumb swipe now comes in a quiet beat after the menu line, the whole menu is seen,
  // then "create" is said with the ring up from its start.
  // Take-40 review: the stepped wheel swipe still moved the menu 180-300 px a frame on film (a snap); it glides to
  // the menu's end instead (eased, ~2 ms a px), as a thumb would. SHORTCUT: a finger swipe.
  if (RECORD) { await glide(dp, mk, { to: 1e6, ms: 900 }); await dp.waitForTimeout(1200); }
  else await mk.evaluate((e) => e.scrollIntoView({ block: 'end' }));
  R.say(dana, 'create');
  await P.tap(dana, mk, 'Create another band', mk.locator('.songs-sheet-btn-label'));
  await J.waitOnb(dp, 'create-band');
  R.say(dana, 'name');
  await dp.locator('#oot-onboard .onb-band-name').click();
  await R.type(dana, '#oot-onboard .onb-band-name', TRIO);
  // Take-8 review: a 0.6 s hold here put the tap 0.75 s after "band"; the kit's tap now lands as the line ends.
  R.seg.badgeAtNextTap(g, dana, "BANDLEADER · Dana's phone");   // from Create my band on, Dana leads The Low Tide Trio (Owner)
  // The app's welcome note is said while it's up (TOAST-HELD); the line answers its "invite" with "first, its look".
  await toastTap(R, P, dana, '#oot-onboard .onb-create-band', 'Create my band', 'welcome', /^Welcome to The Low Tide Trio! Start with your logo and band photo\.$/);
  await J.waitOnb(dp, 'none');
  await J.homeShows(dp, TRIO);
  // Review r1 (Dec 17): the welcome note sat on the Add a band photo box; it clears before the next line.
  await dp.locator('#app-toast').filter({ hasText: /^Welcome to The Low Tide Trio/ }).waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  const addLogo = dp.locator('#oot-home-logo .oot-logo-add'), addPhoto = dp.locator('#oot-home-photo .oot-home-photo-add');
  await addLogo.waitFor({ state: 'visible', timeout: 20000 });
  await addPhoto.waitFor({ state: 'visible', timeout: 20000 });
  R.say(dana, 'addlogo');
  await P.tap(dana, addLogo, 'Add your logo');
  await dp.waitForSelector('#oot-media[data-slot="logo"]');
  let choose = dp.locator('#oot-media label.pc-pick-choose');
  await choose.waitFor({ state: 'visible' });
  // Review r1 (Dec 17): Choose a photo is tapped on camera; the phone's picker is answered by the test.
  R.say(dana, 'logopick');
  let [chooser] = await Promise.all([dp.waitForEvent('filechooser'), P.quick(dana, choose)]);
  await chooser.setFiles(art.logo);   // SHORTCUT: the phone's file picker answered by the test (setFiles)
  await dp.waitForSelector('#oot-media .med-save', { state: 'visible' });
  await dp.waitForFunction(() => /^Save$/.test((document.querySelector('#oot-media .med-save') || {}).textContent || ''));
  // Take-40 review: 5.3 s without words while the logo was read and cleaned up; the line has already been said, so
  // the 2 s settle after it only added dead air. A short hold instead.
  // (take-41: the hold that was here and the waits round the glide below came to 3.8 s without words; trimmed)
  // Take-8 review: Circle was already on (the app picks it for a round logo), so tapping it changed nothing on screen.
  // The line says what the app did, with Circle ringed.
  // Take-66 (Dec 25): under load the app's round-logo check can land just after Save shows; wait for it (never tapped).
  await dp.waitForFunction(() => (document.querySelector('#oot-media .med-shape[data-v="circle"]') || {}).getAttribute?.('aria-pressed') === 'true', null, { timeout: 10000 }).catch(() => {});
  assert.equal(await dp.getAttribute('#oot-media .med-shape[data-v="circle"]', 'aria-pressed'), 'true');
  // Take-9 review: the app's own "Cleaned up for you…" note scrolled away just before this line. The note and Circle are
  // both kept in view; the note is ringed on "a round badge", Circle on "picks Circle", and Original shape is named.
  const logoNote = dp.locator('#oot-media .med-note', { hasText: 'Cleaned up for you' });
  assert.match(await logoNote.innerText(), /so the app cut it to a circle[\s\S]*Want the square back\? Choose Original shape\./);
  // Take-10 review: an instant scroll here and the kit's own jumps to Circle and Save read as hard cuts; the sheet now
  // glides to the note (top), with Circle and Original shape below it in view.
  // Take-40 review: the browser's smooth scroll still stepped ~100 px a frame; the note glides to the top instead.
  const toTop = (e) => { let sc = e.parentElement; for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
    const hb = [...sc.children].filter((c) => getComputedStyle(c).position === 'sticky').reduce((m, c) => Math.max(m, c.getBoundingClientRect().bottom), sc.getBoundingClientRect().top);
    return Math.round(e.getBoundingClientRect().top - hb - 8); };
  if (RECORD) { await glide(dp, logoNote, { by: await logoNote.evaluate(toTop), ms: 600 }); await dp.waitForTimeout(100); }   // SHORTCUT: a finger scroll, off the line
  else await logoNote.evaluate((e) => e.scrollIntoView({ block: 'start' }));
  R.say(dana, 'logocircle');
  await RR.along(dana, 'logocircle', [[logoNote, 'spots a round badge'], [dp.locator('#oot-media .med-shape[data-v="circle"]'), 'picks Circle']]);
  R.say(dana, 'logoorig');
  await RR.along(dana, 'logoorig', [[dp.locator('#oot-media .med-shape[data-v="original"]'), 'Original shape']]);
  // Take-40 review: the jump to Save was 280 px in a frame (66.9 s); it glides there (SHORTCUT: a finger scroll).
  // Take-41 review: ~1,300 px in 0.5 s read as a fling; slower, as a thumb would.
  if (RECORD) await glide(dp, dp.locator('#oot-media .med-save'), { margin: 60, ms: 1400, maxMs: 1800 });
  else await dp.locator('#oot-media .med-save').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  R.say(dana, 'logosave');
  await toastTap(R, P, dana, '#oot-media .med-save', 'Save', 'logosaved', /^Band logo saved$/);
  await dp.waitForSelector('#oot-media', { state: 'detached' });
  await dp.waitForSelector('#oot-band-logo');
  assert.equal(await addLogo.count(), 0, 'the Add your logo button is gone');
  R.say(dana, 'addphoto');
  await P.tap(dana, addPhoto, 'Add a band photo', '#oot-home-photo .oot-home-photo-add b');
  await dp.waitForSelector('#oot-media[data-slot="home"]');
  choose = dp.locator('#oot-media label.pc-pick-choose');
  await choose.waitFor({ state: 'visible' });
  R.say(dana, 'photopick');
  [chooser] = await Promise.all([dp.waitForEvent('filechooser'), P.quick(dana, choose)]);
  await chooser.setFiles(art.photo);   // SHORTCUT: the phone's file picker answered by the test (setFiles)
  await dp.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await P.hold(dana, 600);   // take-40 review: 4.5 s without words here (the settle's 2 s came after the photo loaded)
  R.say(dana, 'photowhole');   // Rich's photo is wide, with a musician at each edge: Fill the frame would crop them
  await P.tap(dana, '#oot-media .med-fit[data-v="fit"]', 'Show the whole photo');
  // Rich (requests 156, 158): the editor's own hint says what this choice does; ringed briefly, not read out.
  const fitHint = dp.locator('#oot-media .med-drag-hint');
  assert.equal((await fitHint.innerText()).trim(), 'The whole photo shows. The space around it is a soft, blurred copy of the photo.');
  // Take-9 review: the hint was ringed in silence; it is now said.
  R.say(dana, 'photowhole2');
  await RR.along(dana, 'photowhole2', [[fitHint, 'The whole photo shows']]);
  if (RECORD) await glide(dp, dp.locator('#oot-media .med-save'), { margin: 60, ms: 700 });   // take-40 review: Save's ring jumped the sheet 121 px
  R.say(dana, 'photosave');
  await toastTap(R, P, dana, '#oot-media .med-save', 'Save', 'photosaved', /^Band photo saved/);
  await dp.waitForSelector('#oot-media', { state: 'detached' });
  await dp.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  assert.equal(await addPhoto.count(), 0, 'the Add a band photo button is gone');
  // Rich (request 156): where to change it later: Home ⋮ → Change band photo. MENU RULE (bandleader, Dec 17): the open
  // menu is seen with its own line (no option listed or rung), then the item is tapped for real and its screen closed.
  R.say(dana, 'changefit');
  await P.quick(dana, dp.locator('#home-menu-btn'));
  const chPhoto = dp.locator('#home-menu-popup .hm-change-photo');
  await chPhoto.waitFor({ state: 'visible' });
  // Request 345 (Dec 20): the menu line was said earlier in this lesson, so it isn't said again; the menu stays
  // open a moment so the viewer sees it, then the next line taps the item.
  // Take-8/10/11 reviews: 4.2, 3.5, then 2.7 s of still menu. No extra wait now: the kit keeps a tap's result on screen
  // 1.9 s before the next ring (TIMING), and that is the moment the menu is seen.
  R.say(dana, 'changephoto');
  await P.tap(dana, chPhoto, 'Change band photo', '#home-menu-popup .hm-change-photo .songs-sheet-btn-label');
  await dp.waitForSelector('#oot-media[data-slot="home"]');
  R.say(dana, 'lookvideo');   // the lesson with the details, named as Help names it
  await P.settle(dana);
  R.say(dana, 'menuclose');
  await P.quick(dana, dp.locator('#oot-media .med-close'));
  await dp.locator('#oot-media').waitFor({ state: 'detached', timeout: 10000 });
  // CLOSE-BACK-ALL (Dec 25): closing a screen opened from Home ⋮ puts the menu back; it gets its own line and its own tap.
  const menuBack = dp.locator('#home-menu-popup[data-oot-returned]');
  await menuBack.waitFor({ state: 'visible', timeout: 5000 });
  R.say(dana, 'menuclose2');
  await P.quick(dana, dp.locator('#home-menu-popup .songs-sheet-x'));
  await dp.locator('#home-menu-popup').waitFor({ state: 'detached', timeout: 10000 });
  await R.until(1, 0.3);   // silence gate (Dec 14 take: 4.5 s before "Now invite people")

  // ── Dana's phone: a link each for Pat and Maya (links work once). ──
  R.say(dana, 'invitehow');
  await P.settle(dana);
  R.say(dana, 'mates');
  await P.tap(dana, '#tb-band', 'Mates');
  const invBtn = dp.locator('#oot-mates-invite .oot-invite-btn');
  await invBtn.waitFor({ state: 'visible' });
  const links = {};
  // Pat's link, every tap said: Invite a musician → name → Create invitation link → Copy link ("then paste it into a
  // text" is said while the Link copied note is up).
  R.say(dana, 'jolink');
  await P.tap(dana, invBtn, 'Invite a musician');
  await dp.waitForSelector('#oot-invite .inv-create');
  R.say(dana, 'jofor');
  await dp.locator('#oot-invite .inv-for').click();
  await R.type(dana, '#oot-invite .inv-for', CAST.pat.name, 30);
  await P.tap(dana, '#oot-invite .inv-create', 'Create invitation link');
  await dp.waitForSelector('#oot-invite .inv-link');
  // Review Dec 14: Text it, not Copy link and paste (the app's own one-tap way to text it).
  R.say(dana, 'jocopy');
  await P.tap(dana, '#oot-invite .inv-text', 'Text it');
  assert.match(await dp.getAttribute('#oot-invite .inv-text', 'href'), /^sms:/, 'Text it opens the messages app');
  await dp.waitForFunction(() => window.__textedAt, null, { timeout: 5000 });
  links.pat = await dp.inputValue('#oot-invite .inv-link');   // SHORTCUT: handed to that phone by the test
  R.say(dana, 'jotext');
  await P.show(dana, dp.locator('#oot-invite .inv-text'));
  await P.settle(dana);
  // appfix-g: Invite another starts the next person's link without leaving the sheet.
  R.say(dana, 'another');
  await P.tap(dana, '#oot-invite .inv-another', 'Invite another');
  await dp.waitForSelector('#oot-invite .inv-create');
  // Maya's link "the same way", shown quickly (Rich, request 140): the same taps under one line, made with the app's
  // own buttons but without tap outlines, so the kit's one-line-per-tap check isn't bent (named in the header).
  R.say(dana, 'mayalink');
  const brisk = async (loc) => { await loc.waitFor({ state: 'visible', timeout: 15000 }); await loc.click(); if (RECORD) await dp.waitForTimeout(450); };
  if (RECORD) await dp.waitForTimeout(500);
  await dp.locator('#oot-invite .inv-for').click();
  await R.type(dana, '#oot-invite .inv-for', MAYA.name, 15);
  await brisk(dp.locator('#oot-invite .inv-create'));
  await dp.waitForSelector('#oot-invite .inv-link');
  await brisk(dp.locator('#oot-invite .inv-text'));
  links.maya = await dp.inputValue('#oot-invite .inv-link');   // SHORTCUT: handed to that phone by the test
  assert.notEqual(links.maya, links.pat, 'one link per person');
  await P.settle(dana);
  R.seg.end(g, dana);

  // ── Pat's phone: already in the app and signed in. ──
  await pp.goto(links.pat);   // SHORTCUT: the link Dana texted, opened by the test
  await J.waitOnb(pp, 'join');
  assert.equal((await pp.innerText('#oot-onboard .onb-title')).trim(), 'Join ' + TRIO + '?');
  assert.match(await pp.innerText('#oot-onboard'), new RegExp('Invited by ' + CAST.dana.name + '\\. You.re signed in as ' + LB_CAST.pat.email));
  if (RECORD) await pp.waitForTimeout(2200);   // take-8 review: the launch splash was still fading at the cut
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1300);   // take-9 review: Pat's phone up before it's named; take-40: 2 s here made 3.6 s without words
  R.say(pat, 'jophone');
  await P.show(pat, pp.locator('#oot-onboard .onb-card'));
  await P.settle(pat);
  R.say(pat, 'joscreen');
  await P.show(pat, pp.locator('#oot-onboard .onb-title'));
  await P.settle(pat);
  R.say(pat, 'jojoin');
  await freshenInvites(links.pat);   // INVITE-CLOCK (kit): only Pat's invitation (Maya's keeps its story date, review r2-C)
  await toastTap(R, P, pat, '#oot-onboard .onb-join', 'Join band', 'jojoined', /^You joined The Low Tide Trio\.$/);
  await J.waitOnb(pp, 'none');
  await J.homeShows(pp, TRIO);
  R.say(pat, 'joswitch');
  await P.tap(pat, '#oot-band-bar .bb-switch', 'Switch');
  await J.waitOnb(pp, 'choose-band');
  const patBands = pp.locator('#oot-onboard .onb-band');
  assert.deepEqual((await patBands.locator('b').allInnerTexts()).sort(), [BAND, TRIO].sort(), 'Pat is in both bands');
  R.say(pat, 'jolist');
  await R.showEach(pat, [pp.locator('#oot-onboard .onb-band', { hasText: BAND }), pp.locator('#oot-onboard .onb-band', { hasText: TRIO })]);
  await P.settle(pat);
  R.seg.end(g, pat);

  // ── Maya's phone: new to the app. ──
  const maya = await J.phone('TUT2B-maya', [], L.INIT, L.VCTX);
  maya.t0 = Date.now();
  const mp = maya.page;
  await mp.goto(links.maya);   // SHORTCUT: the link Dana sent, opened by the test
  await J.waitOnb(mp, 'invite');
  assert.match(await mp.innerText('#oot-onboard'), new RegExp(CAST.dana.name + ' invited you to ' + TRIO));
  if (RECORD) await mp.waitForTimeout(2200);   // take-8 review: the launch splash was still up at the cut
  g = R.seg.start(maya, 'maya');
  await P.hold(maya, 1300);   // take-9 review: Maya's phone up before it's named; take-40: 2 s here made 4.0 s without words
  R.say(maya, 'maya');
  await P.show(maya, mp.locator('#oot-onboard .onb-card'));
  await P.settle(maya);
  R.say(maya, 'mayasteps');   // review Dec 14: the sign-up is taught in Invite your musicians; here it's pointed at
  await P.show(maya, mp.locator('#oot-onboard .onb-go-create'));
  await R.until(1, 0.3);   // silence gate (Dec 14 take: 4.2 s at the change back to Dana's phone)
  R.seg.end(g, maya);
  // Off camera: Pat goes back to the trio from the list and adds his photo there.
  await pp.locator('#oot-onboard .onb-band', { hasText: TRIO }).click();
  await J.waitOnb(pp, 'none');
  await myPhoto(J, pp, 'pat');
  // Off camera, through the app's own screens: Maya makes an account and joins.
  await mp.click('#oot-onboard .onb-go-create');
  await J.waitOnb(mp, 'create-account');
  await mp.fill('#oot-onboard .onb-name', MAYA.name);
  await mp.fill('#oot-onboard .onb-email', MAYA.email);
  await mp.fill('#oot-onboard .onb-password', PW);
  await mp.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box
  await mp.click('#oot-onboard .onb-submit');
  await J.waitOnb(mp, 'join');
  await freshenInvites(links.maya);
  await mp.click('#oot-onboard .onb-join');
  await J.waitOnb(mp, 'none');

  // ── Back on Dana's phone: both on Mates, Pat made an Admin, then the switch. ──
  await dp.click('#oot-invite .inv-close');   // off camera, while the other phones are shown: Dana closes the invite screen
  await dp.waitForSelector('#oot-invite', { state: 'detached' });
  // Off camera, through the app's own screens: Pat's and Dana's profile photos in the new band, and the trio's
  // instruments (content audit: initials and "+ Add your instrument" showed in the trio).
  await myPhoto(J, dp, 'dana');
  await setInstruments(J, dp, 'trio');
  await J.openTab(dp, 'band', '#band-roster-menu-btn');
  await mate(dp, CAST.pat.name).waitFor({ state: 'attached', timeout: 20000 });
  await mate(dp, MAYA.name).waitFor({ state: 'attached', timeout: 20000 });
  // Review Dec 14: a segment's footage starts 0.5 s before R.seg.start, so the invite sheet's close (and its badge) must be
  // settled before it, or the cut flashes the closing sheet under the old BANDMATE badge.
  if (RECORD) await dp.waitForTimeout(1500);
  g = R.seg.start(dana, 'dana');
  (g.badges = g.badges || []).push({ t: g.s, text: "BANDLEADER · Dana's phone" });   // still on The Low Tide Trio, which Dana leads: from the segment's first frame
  await P.hold(dana, 800);
  R.say(dana, 'closeback');
  await R.showEach(dana, [mate(dp, CAST.pat.name), mate(dp, MAYA.name)]);
  await P.settle(dana);
  // Dana makes Pat an Admin of the trio (the lesson band's trio has Pat as an Admin).
  R.say(dana, 'padmin');
  await P.quick(dana, mate(dp, CAST.pat.name).locator('.oot-pop-kebab'));
  const chg = dp.locator('.cal-ev-menu .mbr-role-item');
  await chg.waitFor({ state: 'visible' });
  assert.match(flat(await chg.innerText()), /Change role… Now: Musician$/);
  R.say(dana, 'padmore');   // MENU-RULE: the open menu is seen, its options neither listed nor ringed
  await P.settle(dana);
  R.say(dana, 'padmin2');
  await P.quick(dana, chg);
  await dp.waitForSelector('#oot-roles .roles-row');
  const patRole = dp.locator('#oot-roles .roles-row', { hasText: CAST.pat.name });
  R.say(dana, 'padmin3');
  await toastTap(R, P, dana, patRole.locator('.roles-set[data-role="admin"]'), 'Admin', 'padmin4', /^Role updated$/);
  await dp.locator('#oot-roles').waitFor({ state: 'detached', timeout: 10000 });
  R.say(dana, 'twobands');
  await P.show(dana, dp.locator('#oot-band-bar .bb-switch'));
  await P.settle(dana);
  R.say(dana, 'switch');
  await P.tap(dana, '#oot-band-bar .bb-switch', 'Switch');
  await J.waitOnb(dp, 'choose-band');
  const hsb = dp.locator('#oot-onboard .onb-band', { hasText: BAND });
  R.say(dana, 'both');
  await R.showEach(dana, [dp.locator('#oot-onboard .onb-bands')]);   // review r2-C: both bands, not Harbor Street alone before its tap
  await R.until(1, 0.3);   // silence gate (Dec 14 take: 3.7 s here)
  R.say(dana, 'pick');
  R.seg.badgeAtNextTap(g, dana, "BANDMATE · Dana's phone");   // Harbor Street Band, where Dana plays sax
  await P.tap(dana, hsb, BAND, hsb.locator('b'));
  await J.waitOnb(dp, 'none');
  await J.homeShows(dp, BAND);
  // The switch keeps the tab: Harbor Street's Mates, its five people as they were, and no Maya.
  await mate(dp, CAST.pat.name).waitFor({ state: 'visible', timeout: 20000 });
  assert.equal(await mate(dp, MAYA.name).count(), 0, 'Maya is not on Harbor Street\'s Mates');
  // Take-9 review: the band's parts were named over the band list, where none shows; now over the tabs, each ringed.
  R.say(dana, 'own');
  await RR.along(dana, 'own', [[dp.locator('#tb-songs'), 'songs'], [dp.locator('#tb-cal'), 'calendar'], [dp.locator('#tb-chat'), 'chat'], [dp.locator('#tb-pay'), 'pay']]);
  R.say(dana, 'nothing');
  await P.show(dana, dp.locator('#ml'));
  await P.settle(dana);
  R.say(dana, 'removed');   // Rich (request 131); review r1: no ring, nothing is tapped
  await P.settle(dana);
  R.say(dana, 'next');
  await P.settle(dana);
  await P.hold(dana, 700);   // take-41 review: 2 s + 1.5 s made a 3.6 s silent tail
  R.seg.end(g, dana);
  R.allQuotedChecked();
  console.log('[TUT-2BAND taps]', JSON.stringify(P.taps()));

  const bands = await listDocs(testEnv, 'bands');
  const trio = Object.entries(bands).find(([, b]) => b.name === TRIO), hs = Object.entries(bands).find(([, b]) => b.name === BAND);
  assert.ok(trio && hs, 'both bands exist');
  const role = async (id) => Object.values(await listDocs(testEnv, `bands/${id}/memberships`)).filter((m) => m.displayName === CAST.dana.name).map((m) => m.role);
  assert.deepEqual(await role(trio[0]), ['owner'], 'Dana owns the new band');
  assert.deepEqual(await role(hs[0]), ['member'], 'and is still a musician in Harbor Street Band');
  const roleOf = async (id, name) => Object.values(await listDocs(testEnv, `bands/${id}/memberships`)).filter((m) => m.displayName === name).map((m) => m.role);
  assert.deepEqual(await roleOf(trio[0], CAST.pat.name), ['admin'], 'Pat joined the trio and Dana made him an Admin');
  assert.deepEqual(await roleOf(trio[0], MAYA.name), ['member'], 'Maya joined the trio as a musician');
  assert.deepEqual(await roleOf(hs[0], MAYA.name), [], 'nothing crossed: Maya is not in Harbor Street Band');
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vs = RECORD ? await dp.video().path() : null, vj = RECORD ? await pp.video().path() : null, vm = RECORD ? await mp.video().path() : null;
  await pat.ctx.close(); await dana.ctx.close(); await maya.ctx.close();
  if (RECORD) keepCut(L, { dana: vs, pat: vj, maya: vm }, R);
  if (RECORD) console.log('[TUT-2BAND cut]', JSON.stringify(cut2(L, { dana: vs, pat: vj, maya: vm }, R.cues, R.segs)));
});
