// Browser story TUT-2BAND (TUT-RECUT lesson 7a; rebuilt Dec 13 for Rich's request 140): "Start or join a second band,
// and switch between them", in template 2, paced by tutorial-paced.mjs.
// Sam's phone (a musician in Harbor Street Band): the scenario, Sam's Musician pill
// ringed ("any member can start a band") → Home ⋮ → Create another band → "The Low Tide Trio" → Create my band → the
// new band's Home: + Add your logo → the logo → Circle → Save, Add a band photo → the photo → Show the whole photo (its hint ringed) → Save, each Add button gone,
// Home ⋮ seen again and Change band photo tapped (requests 156, 158), its screen closed with the X, and a pointer to Make it your band → Mates → Invite a musician for Jo (Create invitation link, Text it), then
// Invite another and Maya's link the same way, shown quickly (request 140).
// Jo's phone (already in the app and signed in): the link asks "Join The Low Tide Trio?" → Join band → Switch lists both
// bands. Maya's phone (new to the app): the invitation, with a pointer to Invite your musicians for the sign-up (review
// Dec 14: the steps are taught there; here they're done off camera). Back on Sam's phone (its invite screen closed off camera
// while Jo's and Maya's phones were shown): Jo and Maya on Mates → Switch → both
// bands → Harbor Street Band (the switch keeps the tab: its Mates as they were, without Maya) → the removal line → Next.
// It also proves: Sam owns the new band and is still a musician in Harbor Street Band; Jo and Maya are musicians in the
// trio and not in Harbor Street (each band's songs, gigs, chat and pay live under that band in the rules, read only by
// its members: "nothing crosses between bands").
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - Harbor Street Band, its people, logo and photo are made off camera through the app's screens (band()); Ed and
//     Dana join on phones closed straight after;
//   - each picture is handed to the picker with setInputFiles: Rich's Low Tide Trio logo and photo;
//   - the links are handed to Jo's and Maya's phones by the test (page.goto), as if opened from a text; Text it is
//     tapped on camera, but the phone's messages app can't be filmed, so the test stops that tap before it leaves the
//     app (a click listener added by an init script on Sam's phone, in the plain run too);
//   - Maya's account and Join band are done off camera on Maya's phone, through the app's own screens;
//   - Maya's link is made "the same way" under one line (Rich, request 140), with the app's own buttons but no tap
//     outlines (the one-line-per-tap rule is waived there, at his request);
//   - Sam's X on the invite screen after Maya's link is tapped off camera (the app's own button), while Jo's and Maya's
//     phones are shown;
//   - Maya Torres is a fictional outsider; their whose-phone badge is added to the cast by this test, at run time;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off (composeBrowserRules default);
//   - footage only: the invitation link blurred on Sam's phone (a style added by an init script), the gold ring and dim,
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
import { RECORD, lesson, recorder, cut2, BAND, CAST, freshenInvites } from './tutorial-kit.mjs';
import { paced, ART, HARBOR_ART } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { band, homeHasArt, keepCut, held, toastTap } from './tutorial-recut.mjs';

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
const MAYA = { name: 'Maya Torres', email: 'maya@example.test', badge: "BANDMATE · Maya's phone", bg: '0x4a9eff', ink: '0xffffff' };
// Footage only: the invitation link is blurred on Sam's phone (a test address, and a real one would be private).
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

test('TUT-2BAND A second band: Sam starts The Low Tide Trio, gives it a look, invites Jo (in the app) and Maya (new), and switches back to Harbor Street Band', { timeout: 600000 }, async () => {
  if (RECORD && !haveTrioArt) throw new Error('waiting for Rich\'s Low Tide Trio logo and photo in ' + ART);
  const art = haveTrioArt ? TRIO_ART : HARBOR_ART;
  CAST.maya = CAST.maya || MAYA;   // SHORTCUT: the fictional outsider's badge, added at run time (CAST itself is unchanged)
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUT2B-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const sam = await J.phone('TUT2B-sam', [], L.INIT + '\n' + BLUR + '\n' + NOSMS, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  sp.on('dialog', (x) => x.dismiss().catch(() => {}));
  const jo = await J.phone('TUT2B-jo', [], L.INIT, L.VCTX);
  jo.t0 = Date.now();
  const jp = jo.page;
  await band(J, pat, ['sam', 'ed', 'jo', 'dana'], { sam, jo });
  await J.openTab(jp, 'home', '#home-menu-btn');
  await J.openTab(sp, 'home', '#home-menu-btn');
  await homeHasArt(sp);
  if (RECORD) await sp.waitForTimeout(6500);   // the "joined" toasts have gone

  // ── Sam's phone: the scenario, the new band, its look. ──
  let g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');
  await P.settle(sam);
  R.say(sam, 'hook2');
  await P.show(sam, sp.locator('#oot-band-bar .bb-name'));   // take-9 review: the band named, ringed
  await P.settle(sam);
  R.say(sam, 'anyone');   // Sam's own role, ringed: a musician here, not an admin
  assert.equal((await sp.innerText('#oot-band-bar .bb-role')).trim(), 'Musician');
  await P.show(sam, sp.locator('#oot-band-bar .bb-role'));
  await P.settle(sam);
  R.say(sam, 'dots');
  await P.quick(sam, sp.locator('#home-menu-btn'));
  const mk = sp.locator('#home-menu-popup .hm-new-band');
  await mk.waitFor({ state: 'visible' });
  // Review r1 (Dec 17): swiped all the way down, as a thumb would, so no section label is cut in half at the top.
  // MENU RULE (bandleader, Dec 17): the menu stays open and is seen; no option is listed or rung.
  // Take-8 review: the swipe jumped to the bottom before this line, hiding Help & tutorials as it was named. The menu
  // now sits at the top while the line is said; the thumb swipe (stepped, not one jump) comes with "Create another band".
  R.say(sam, 'more');
  await R.untilWords();
  // Take-10 review: the swipe inside "create" put the ring up late (tap 0.69 s after its words), and the lower half of
  // the menu showed only 0.8 s. The thumb swipe now comes in a quiet beat after the menu line, the whole menu is seen,
  // then "create" is said with the ring up from its start.
  await sp.locator('#home-action-sheet').hover();
  for (let k = 0; k < 16; k++) { await sp.mouse.wheel(0, 90); if (RECORD) await sp.waitForTimeout(45); }
  if (RECORD) await sp.waitForTimeout(1200);
  R.say(sam, 'create');
  await P.tap(sam, mk, 'Create another band', mk.locator('.songs-sheet-btn-label'));
  await J.waitOnb(sp, 'create-band');
  R.say(sam, 'name');
  await sp.locator('#oot-onboard .onb-band-name').click();
  await R.type(sam, '#oot-onboard .onb-band-name', TRIO);
  // Take-8 review: a 0.6 s hold here put the tap 0.75 s after "band"; the kit's tap now lands as the line ends.
  R.seg.badgeAtNextTap(g, sam, "BANDLEADER · Sam's phone");   // from Create my band on, Sam leads The Low Tide Trio (Owner)
  // The app's welcome note is said while it's up (TOAST-HELD); the line answers its "invite" with "first, its look".
  await toastTap(R, P, sam, '#oot-onboard .onb-create-band', 'Create my band', 'welcome', /^Welcome to The Low Tide Trio! Start with your logo and band photo\.$/);
  await J.waitOnb(sp, 'none');
  await J.homeShows(sp, TRIO);
  // Review r1 (Dec 17): the welcome note sat on the Add a band photo box; it clears before the next line.
  await sp.locator('#app-toast').filter({ hasText: /^Welcome to The Low Tide Trio/ }).waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  const addLogo = sp.locator('#oot-home-logo .oot-logo-add'), addPhoto = sp.locator('#oot-home-photo .oot-home-photo-add');
  await addLogo.waitFor({ state: 'visible', timeout: 20000 });
  await addPhoto.waitFor({ state: 'visible', timeout: 20000 });
  R.say(sam, 'addlogo');
  await P.tap(sam, addLogo, 'Add your logo');
  await sp.waitForSelector('#oot-media[data-slot="logo"]');
  let choose = sp.locator('#oot-media label.pc-pick-choose');
  await choose.waitFor({ state: 'visible' });
  // Review r1 (Dec 17): Choose a photo is tapped on camera; the phone's picker is answered by the test.
  R.say(sam, 'logopick');
  let [chooser] = await Promise.all([sp.waitForEvent('filechooser'), P.quick(sam, choose)]);
  await chooser.setFiles(art.logo);   // SHORTCUT: the phone's file picker answered by the test (setFiles)
  await sp.waitForSelector('#oot-media .med-save', { state: 'visible' });
  await sp.waitForFunction(() => /^Save$/.test((document.querySelector('#oot-media .med-save') || {}).textContent || ''));
  await P.settle(sam);
  // Take-8 review: Circle was already on (the app picks it for a round logo), so tapping it changed nothing on screen.
  // The line says what the app did, with Circle ringed.
  assert.equal(await sp.getAttribute('#oot-media .med-shape[data-v="circle"]', 'aria-pressed'), 'true');
  // Take-9 review: the app's own "Cleaned up for you…" note scrolled away just before this line. The note and Circle are
  // both kept in view; the note is ringed on "a round badge", Circle on "picks Circle", and Original shape is named.
  const logoNote = sp.locator('#oot-media .med-note', { hasText: 'Cleaned up for you' });
  assert.match(await logoNote.innerText(), /so the app cut it to a circle[\s\S]*Want the square back\? Choose Original shape\./);
  // Take-10 review: an instant scroll here and the kit's own jumps to Circle and Save read as hard cuts; the sheet now
  // glides to the note (top), with Circle and Original shape below it in view.
  await logoNote.evaluate((e) => e.scrollIntoView({ block: 'start', behavior: 'smooth' }));   // SHORTCUT: a finger scroll, off the line
  if (RECORD) await sp.waitForTimeout(700);
  R.say(sam, 'logocircle');
  await RR.along(sam, 'logocircle', [[logoNote, 'spots a round badge'], [sp.locator('#oot-media .med-shape[data-v="circle"]'), 'picks Circle']]);
  R.say(sam, 'logoorig');
  await RR.along(sam, 'logoorig', [[sp.locator('#oot-media .med-shape[data-v="original"]'), 'Original shape']]);
  await sp.locator('#oot-media .med-save').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'smooth' }));   // SHORTCUT: a finger scroll
  if (RECORD) await sp.waitForTimeout(500);
  R.say(sam, 'logosave');
  await toastTap(R, P, sam, '#oot-media .med-save', 'Save', 'logosaved', /^Band logo saved$/);
  await sp.waitForSelector('#oot-media', { state: 'detached' });
  await sp.waitForSelector('#oot-band-logo');
  assert.equal(await addLogo.count(), 0, 'the Add your logo button is gone');
  R.say(sam, 'addphoto');
  await P.tap(sam, addPhoto, 'Add a band photo', '#oot-home-photo .oot-home-photo-add b');
  await sp.waitForSelector('#oot-media[data-slot="home"]');
  choose = sp.locator('#oot-media label.pc-pick-choose');
  await choose.waitFor({ state: 'visible' });
  R.say(sam, 'photopick');
  [chooser] = await Promise.all([sp.waitForEvent('filechooser'), P.quick(sam, choose)]);
  await chooser.setFiles(art.photo);   // SHORTCUT: the phone's file picker answered by the test (setFiles)
  await sp.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await P.settle(sam);
  R.say(sam, 'photowhole');   // Rich's photo is wide, with a musician at each edge: Fill the frame would crop them
  await P.tap(sam, '#oot-media .med-fit[data-v="fit"]', 'Show the whole photo');
  // Rich (requests 156, 158): the editor's own hint says what this choice does; ringed briefly, not read out.
  const fitHint = sp.locator('#oot-media .med-drag-hint');
  assert.equal((await fitHint.innerText()).trim(), 'The whole photo shows. The space around it is a soft, blurred copy of the photo.');
  // Take-9 review: the hint was ringed in silence; it is now said.
  R.say(sam, 'photowhole2');
  await RR.along(sam, 'photowhole2', [[fitHint, 'The whole photo shows']]);
  R.say(sam, 'photosave');
  await toastTap(R, P, sam, '#oot-media .med-save', 'Save', 'photosaved', /^Band photo saved/);
  await sp.waitForSelector('#oot-media', { state: 'detached' });
  await sp.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  assert.equal(await addPhoto.count(), 0, 'the Add a band photo button is gone');
  // Rich (request 156): where to change it later: Home ⋮ → Change band photo. MENU RULE (bandleader, Dec 17): the open
  // menu is seen with its own line (no option listed or rung), then the item is tapped for real and its screen closed.
  R.say(sam, 'changefit');
  await P.quick(sam, sp.locator('#home-menu-btn'));
  const chPhoto = sp.locator('#home-menu-popup .hm-change-photo');
  await chPhoto.waitFor({ state: 'visible' });
  // Request 345 (Dec 20): the menu line was said earlier in this lesson, so it isn't said again; the menu stays
  // open a moment so the viewer sees it, then the next line taps the item.
  // Take-8/10/11 reviews: 4.2, 3.5, then 2.7 s of still menu. No extra wait now: the kit keeps a tap's result on screen
  // 1.9 s before the next ring (TIMING), and that is the moment the menu is seen.
  R.say(sam, 'changephoto');
  await P.tap(sam, chPhoto, 'Change band photo', '#home-menu-popup .hm-change-photo .songs-sheet-btn-label');
  await sp.waitForSelector('#oot-media[data-slot="home"]');
  R.say(sam, 'lookvideo');   // the lesson with the details, named as Help names it
  await P.settle(sam);
  R.say(sam, 'menuclose');
  await P.quick(sam, sp.locator('#oot-media .med-close'));
  await sp.locator('#oot-media').waitFor({ state: 'detached', timeout: 10000 });
  await R.until(1, 0.3);   // silence gate (Dec 14 take: 4.5 s before "Now invite people")

  // ── Sam's phone: a link each for Jo and Maya (links work once). ──
  R.say(sam, 'invitehow');
  await P.settle(sam);
  R.say(sam, 'mates');
  await P.tap(sam, '#tb-band', 'Mates');
  const invBtn = sp.locator('#oot-mates-invite .oot-invite-btn');
  await invBtn.waitFor({ state: 'visible' });
  const links = {};
  // Jo's link, every tap said: Invite a musician → name → Create invitation link → Copy link ("then paste it into a
  // text" is said while the Link copied note is up).
  R.say(sam, 'jolink');
  await P.tap(sam, invBtn, 'Invite a musician');
  await sp.waitForSelector('#oot-invite .inv-create');
  R.say(sam, 'jofor');
  await sp.locator('#oot-invite .inv-for').click();
  await R.type(sam, '#oot-invite .inv-for', CAST.jo.name, 30);
  await P.tap(sam, '#oot-invite .inv-create', 'Create invitation link');
  await sp.waitForSelector('#oot-invite .inv-link');
  // Review Dec 14: Text it, not Copy link and paste (the app's own one-tap way to text it).
  R.say(sam, 'jocopy');
  await P.tap(sam, '#oot-invite .inv-text', 'Text it');
  assert.match(await sp.getAttribute('#oot-invite .inv-text', 'href'), /^sms:/, 'Text it opens the messages app');
  await sp.waitForFunction(() => window.__textedAt, null, { timeout: 5000 });
  links.jo = await sp.inputValue('#oot-invite .inv-link');   // SHORTCUT: handed to that phone by the test
  R.say(sam, 'jotext');
  await P.show(sam, sp.locator('#oot-invite .inv-text'));
  await P.settle(sam);
  // appfix-g: Invite another starts the next person's link without leaving the sheet.
  R.say(sam, 'another');
  await P.tap(sam, '#oot-invite .inv-another', 'Invite another');
  await sp.waitForSelector('#oot-invite .inv-create');
  // Maya's link "the same way", shown quickly (Rich, request 140): the same taps under one line, made with the app's
  // own buttons but without tap outlines, so the kit's one-line-per-tap check isn't bent (named in the header).
  R.say(sam, 'mayalink');
  const brisk = async (loc) => { await loc.waitFor({ state: 'visible', timeout: 15000 }); await loc.click(); if (RECORD) await sp.waitForTimeout(450); };
  if (RECORD) await sp.waitForTimeout(500);
  await sp.locator('#oot-invite .inv-for').click();
  await R.type(sam, '#oot-invite .inv-for', MAYA.name, 15);
  await brisk(sp.locator('#oot-invite .inv-create'));
  await sp.waitForSelector('#oot-invite .inv-link');
  await brisk(sp.locator('#oot-invite .inv-text'));
  links.maya = await sp.inputValue('#oot-invite .inv-link');   // SHORTCUT: handed to that phone by the test
  assert.notEqual(links.maya, links.jo, 'one link per person');
  await P.settle(sam);
  R.seg.end(g, sam);

  // ── Jo's phone: already in the app and signed in. ──
  await jp.goto(links.jo);   // SHORTCUT: the link Sam texted, opened by the test
  await J.waitOnb(jp, 'join');
  assert.equal((await jp.innerText('#oot-onboard .onb-title')).trim(), 'Join ' + TRIO + '?');
  assert.match(await jp.innerText('#oot-onboard'), new RegExp('Invited by ' + CAST.sam.name + '\\. You.re signed in as ' + CAST.jo.email));
  if (RECORD) await jp.waitForTimeout(2200);   // take-8 review: the launch splash was still fading at the cut
  g = R.seg.start(jo, 'jo');
  await P.hold(jo, 2000);   // take-9 review: Jo's phone up ~2 s before it's named
  R.say(jo, 'jophone');
  await P.show(jo, jp.locator('#oot-onboard .onb-card'));
  await P.settle(jo);
  R.say(jo, 'joscreen');
  await P.show(jo, jp.locator('#oot-onboard .onb-title'));
  await P.settle(jo);
  R.say(jo, 'jojoin');
  await freshenInvites(links.jo);   // INVITE-CLOCK (kit): only Jo's invitation (Maya's keeps its story date, review r2-C)
  await toastTap(R, P, jo, '#oot-onboard .onb-join', 'Join band', 'jojoined', /^You joined The Low Tide Trio\.$/);
  await J.waitOnb(jp, 'none');
  await J.homeShows(jp, TRIO);
  R.say(jo, 'joswitch');
  await P.tap(jo, '#oot-band-bar .bb-switch', 'Switch');
  await J.waitOnb(jp, 'choose-band');
  const joBands = jp.locator('#oot-onboard .onb-band');
  assert.deepEqual((await joBands.locator('b').allInnerTexts()).sort(), [BAND, TRIO].sort(), 'Jo is in both bands');
  R.say(jo, 'jolist');
  await R.showEach(jo, [jp.locator('#oot-onboard .onb-band', { hasText: BAND }), jp.locator('#oot-onboard .onb-band', { hasText: TRIO })]);
  await P.settle(jo);
  R.seg.end(g, jo);

  // ── Maya's phone: new to the app. ──
  const maya = await J.phone('TUT2B-maya', [], L.INIT, L.VCTX);
  maya.t0 = Date.now();
  const mp = maya.page;
  await mp.goto(links.maya);   // SHORTCUT: the link Sam sent, opened by the test
  await J.waitOnb(mp, 'invite');
  assert.match(await mp.innerText('#oot-onboard'), new RegExp(CAST.sam.name + ' invited you to ' + TRIO));
  if (RECORD) await mp.waitForTimeout(2200);   // take-8 review: the launch splash was still up at the cut
  g = R.seg.start(maya, 'maya');
  await P.hold(maya, 2000);   // take-9 review: Maya's phone up ~2 s before it's named
  R.say(maya, 'maya');
  await P.show(maya, mp.locator('#oot-onboard .onb-card'));
  await P.settle(maya);
  R.say(maya, 'mayasteps');   // review Dec 14: the sign-up is taught in Invite your musicians; here it's pointed at
  await P.show(maya, mp.locator('#oot-onboard .onb-go-create'));
  await R.until(1, 0.3);   // silence gate (Dec 14 take: 4.2 s at the change back to Sam's phone)
  R.seg.end(g, maya);
  // Off camera, through the app's own screens: Maya makes an account and joins.
  await mp.click('#oot-onboard .onb-go-create');
  await J.waitOnb(mp, 'create-account');
  await mp.fill('#oot-onboard .onb-name', MAYA.name);
  await mp.fill('#oot-onboard .onb-email', MAYA.email);
  await mp.fill('#oot-onboard .onb-password', PW);
  await mp.click('#oot-onboard .onb-submit');
  await J.waitOnb(mp, 'join');
  await freshenInvites(links.maya);
  await mp.click('#oot-onboard .onb-join');
  await J.waitOnb(mp, 'none');

  // ── Back on Sam's phone: both on Mates, then the switch. ──
  await sp.click('#oot-invite .inv-close');   // off camera, while the other phones are shown: Sam closes the invite screen
  await sp.waitForSelector('#oot-invite', { state: 'detached' });
  await mate(sp, CAST.jo.name).waitFor({ state: 'attached', timeout: 20000 });
  await mate(sp, MAYA.name).waitFor({ state: 'attached', timeout: 20000 });
  // Review Dec 14: a segment's footage starts 0.5 s before R.seg.start, so the invite sheet's close (and its badge) must be
  // settled before it, or the cut flashes the closing sheet under the old BANDMATE badge.
  if (RECORD) await sp.waitForTimeout(1500);
  g = R.seg.start(sam, 'sam');
  (g.badges = g.badges || []).push({ t: g.s, text: "BANDLEADER · Sam's phone" });   // still on The Low Tide Trio, which Sam leads: from the segment's first frame
  await P.hold(sam, 800);
  R.say(sam, 'closeback');
  await R.showEach(sam, [mate(sp, CAST.jo.name), mate(sp, MAYA.name)]);
  await P.settle(sam);
  R.say(sam, 'twobands');
  await P.show(sam, sp.locator('#oot-band-bar .bb-switch'));
  await P.settle(sam);
  R.say(sam, 'switch');
  await P.tap(sam, '#oot-band-bar .bb-switch', 'Switch');
  await J.waitOnb(sp, 'choose-band');
  const hsb = sp.locator('#oot-onboard .onb-band', { hasText: BAND });
  R.say(sam, 'both');
  await R.showEach(sam, [sp.locator('#oot-onboard .onb-bands')]);   // review r2-C: both bands, not Harbor Street alone before its tap
  await R.until(1, 0.3);   // silence gate (Dec 14 take: 3.7 s here)
  R.say(sam, 'pick');
  R.seg.badgeAtNextTap(g, sam, "BANDMATE · Sam's phone");   // Harbor Street Band, where Sam plays bass
  await P.tap(sam, hsb, BAND, hsb.locator('b'));
  await J.waitOnb(sp, 'none');
  await J.homeShows(sp, BAND);
  // The switch keeps the tab: Harbor Street's Mates, its five people as they were, and no Maya.
  await mate(sp, CAST.pat.name).waitFor({ state: 'visible', timeout: 20000 });
  assert.equal(await mate(sp, MAYA.name).count(), 0, 'Maya is not on Harbor Street\'s Mates');
  // Take-9 review: the band's parts were named over the band list, where none shows; now over the tabs, each ringed.
  R.say(sam, 'own');
  await RR.along(sam, 'own', [[sp.locator('#tb-songs'), 'songs'], [sp.locator('#tb-cal'), 'calendar'], [sp.locator('#tb-chat'), 'chat'], [sp.locator('#tb-pay'), 'pay']]);
  R.say(sam, 'nothing');
  await P.show(sam, sp.locator('#ml'));
  await P.settle(sam);
  R.say(sam, 'removed');   // Rich (request 131); review r1: no ring, nothing is tapped
  await P.settle(sam);
  R.say(sam, 'next');
  await P.settle(sam);
  await P.hold(sam, 1500);
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-2BAND taps]', JSON.stringify(P.taps()));

  const bands = await listDocs(testEnv, 'bands');
  const trio = Object.entries(bands).find(([, b]) => b.name === TRIO), hs = Object.entries(bands).find(([, b]) => b.name === BAND);
  assert.ok(trio && hs, 'both bands exist');
  const role = async (id) => Object.values(await listDocs(testEnv, `bands/${id}/memberships`)).filter((m) => m.displayName === CAST.sam.name).map((m) => m.role);
  assert.deepEqual(await role(trio[0]), ['owner'], 'Sam owns the new band');
  assert.deepEqual(await role(hs[0]), ['member'], 'and is still a musician in Harbor Street Band');
  const roleOf = async (id, name) => Object.values(await listDocs(testEnv, `bands/${id}/memberships`)).filter((m) => m.displayName === name).map((m) => m.role);
  assert.deepEqual(await roleOf(trio[0], CAST.jo.name), ['member'], 'Jo joined the trio as a musician');
  assert.deepEqual(await roleOf(trio[0], MAYA.name), ['member'], 'Maya joined the trio as a musician');
  assert.deepEqual(await roleOf(hs[0], MAYA.name), [], 'nothing crossed: Maya is not in Harbor Street Band');
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vs = RECORD ? await sp.video().path() : null, vj = RECORD ? await jp.video().path() : null, vm = RECORD ? await mp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close(); await jo.ctx.close(); await maya.ctx.close();
  if (RECORD) keepCut(L, { sam: vs, jo: vj, maya: vm }, R);
  if (RECORD) console.log('[TUT-2BAND cut]', JSON.stringify(cut2(L, { sam: vs, jo: vj, maya: vm }, R.cues, R.segs)));
});
