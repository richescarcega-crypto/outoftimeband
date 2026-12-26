// Browser story TUT-C (VID-5): the lesson "Create your band", as a new bandleader does it. Re-scripted and re-filmed
// Dec 14 (request 175) in template 2, paced by tutorial-paced.mjs, to the current rules (TUTORIAL-STYLE.md): purpose
// first, one tap per line and every tap shown, no option read-outs, captions under the phone, the whose-phone badge.
// Pat Rivera opens the app for the first time: Create an account → name, email, password → Create account → band
// name → Create my band (the app's welcome note said while it's up) → Home (the tabs ringed) → Add your logo →
// Add picture → Choose from phone → the logo appears, already cut out round by the app → Zoom dragged down until the
// whole logo fits on Home → Save → Add a band photo → Add picture → Choose from phone → the photo, whole → Save → one
// line pointing to "Make it your band"
// (which teaches logo and photo in depth) → Mates → Invite a musician → Dana's name → Create invitation link → the
// link, blurred → Copy link → the invitation listed as Pending. Next: Invite your musicians.
// No approval step: the rules let any signed-in account start a band (up to 3).
//
// It also proves (request 175): the Band logo sheet's preview fits the sheet right after a pick (no wider than its
// card, the page not scrolled sideways, the sheet not scrolling at all: MEDIA-SHEET-SIMPLE), and the welcome note has
// gone before Add a band photo is ringed. (The sheets changed Dec 26 and this lesson is not yet re-filmed: CHECKLIST
// LESSON-REFILM-MEDIA-SHEETS.)
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/create-band/ and tutorials/.
//
// Shortcuts a bandleader can't take (named, per CLAUDE.md):
//   - nothing is seeded: the account, the band, its logo and photo, and the invitation are all made on camera through
//     the app's own screens; Home's "New here?" banner is left as a new account sees it;
//   - Choose from phone is tapped on camera; Playwright hands the file to the chooser it opens (fileChooser.setFiles; a
//     person picks it from their phone's photos, which can't be filmed). The pictures are the bandleader's Harbor Street
//     Band logo and band photo (samples/tutorials/overview/art);
//   - Zoom is dragged with the mouse (a finger on a phone);
//   - the copied link stays on the phone (no bandmate opens it here; Invite your musicians shows that side);
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off (composeBrowserRules default);
//   - footage only: the invitation link blurred (a style added by an init script), the gold ring and dim, tap ripples
//     (page.evaluate), the badge in the cut. Toasts are never hidden: each is said while it's up, or waited out.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, BAND, toastsGone } from './tutorial-kit.mjs';
import { paced, HARBOR_ART } from './tutorial-paced.mjs';
import { held, toastTap } from './tutorial-recut.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('create-band', { v2: true });
const BLUR = `document.addEventListener('DOMContentLoaded', function () { var s = document.createElement('style'); s.textContent = '#oot-invite .inv-link{filter:blur(7px)}'; document.head.appendChild(s); });`;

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

test('TUT-C Create your band: a new bandleader signs up, creates the band, gives it a logo and photo with every tap shown, and sends the first invite link', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  // INIT_NEWHERE: the clock and footage helpers, without dismissing "New here?" (a first-time account sees it).
  const pat = await J.phone('TUTC-pat', [], (L.INIT_NEWHERE || '') + '\n' + (RECORD ? BLUR : ''), L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await p.goto(J.appUrl());
  await J.waitOnb(p, 'welcome');

  // ── First time in the app: an account, then the band. ──
  const g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');   // purpose first
  await P.settle(pat);
  R.say(pat, 'hook2');
  await P.settle(pat);
  R.say(pat, 'create');
  await P.tap(pat, '#oot-onboard .onb-go-create', 'Create an account');
  await J.waitOnb(p, 'create-account');
  R.say(pat, 'account');
  await R.type(pat, '#oot-onboard .onb-name', 'Pat Rivera', 45);
  await R.type(pat, '#oot-onboard .onb-email', 'pat@example.test', 35);
  await R.type(pat, '#oot-onboard .onb-password', PW, 35);
  await p.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box (not narrated yet: the lesson gets its own line when it is re-filmed)
  await P.tap(pat, '#oot-onboard .onb-submit', 'Create account');
  await J.waitOnb(p, 'create-band');
  R.say(pat, 'band');
  await p.locator('#oot-onboard .onb-band-name').click();
  await R.type(pat, '#oot-onboard .onb-band-name', BAND, 45);
  await held(R, pat, '#oot-onboard .onb-band-name', 1200);
  // The app's welcome note is said while it's up and ringed (TOAST-HELD); it has faded before Add a band photo is
  // ringed (the kit's tap waits for it: toastsGone), so it never covers that button on camera.
  await toastTap(R, P, pat, '#oot-onboard .onb-create-band', 'Create my band', 'made', new RegExp('^Welcome to ' + BAND + '! Start with your logo and band photo\\.$'));
  await J.waitOnb(p, 'none');
  await J.homeShows(p, BAND);
  const addLogo = p.locator('#oot-home-logo .oot-logo-add'), addPhoto = p.locator('#oot-home-photo .oot-home-photo-add');
  await addLogo.waitFor({ state: 'visible', timeout: 20000 });
  await addPhoto.waitFor({ state: 'visible', timeout: 20000 });
  R.say(pat, 'home');
  for (const t of ['#tb-home', '#tb-cal', '#tb-band', '#tb-chat']) assert.ok(await p.isVisible(t), t + ' is along the bottom');
  await P.show(pat, p.locator('#tabs'));
  await P.settle(pat);

  // ── The logo: Add your logo → Add picture → Choose from phone → the pick, cut out round → Zoom → Save. ──
  R.say(pat, 'addlogo');
  await P.tap(pat, addLogo, 'Add your logo');
  await p.waitForSelector('#oot-media[data-slot="logo"]');
  // MEDIA-SHEET-SIMPLE (Dec 26): Add picture (the sheet's foot) opens the short menu; Choose from phone is in it.
  const addPic = p.locator('#oot-media .med2-change');
  let choose = p.locator('#oot-media label.pc-pick-choose');
  await addPic.waitFor({ state: 'visible' });
  R.say(pat, 'choose');
  await P.tap(pat, addPic, 'Add picture');
  await choose.waitFor({ state: 'visible' });
  R.say(pat, 'choosephone');
  // The phone's own photo picker can't be filmed: Playwright takes the chooser the tap opens (SHORTCUT: fileChooser.setFiles).
  let chooser = p.waitForEvent('filechooser');
  await P.tap(pat, choose, 'Choose from phone', choose.locator('.med-pick-t'));
  R.say(pat, 'pick');
  await (await chooser).setFiles(HARBOR_ART.logo);
  await p.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  // Request 175: the first view after the pick fits the screen. The preview sits inside its card, nothing scrolls
  // sideways at this phone's width, and nothing scrolls up and down either (MEDIA-SHEET-SIMPLE).
  const fits = await p.evaluate(() => {   // read-only
    const card = document.querySelector('#oot-media .oot-sheet-card'), pv = document.querySelector('#oot-media .med2-frame'), main = document.querySelector('#oot-media .med2-main');
    const c = card.getBoundingClientRect(), v = pv.getBoundingClientRect();
    return { inCard: v.left >= c.left && v.right <= c.right, noSideScroll: card.scrollWidth <= card.clientWidth && document.documentElement.scrollWidth <= innerWidth, fitsTall: main.scrollHeight <= main.clientHeight + 1 };
  });
  assert.deepEqual(fits, { inCard: true, noSideScroll: true, fitsTall: true }, 'the logo preview fits its sheet and the screen');
  const frame = p.locator('#oot-media .med2-frame');
  await R.showEach(pat, [frame]);
  await P.settle(pat);
  assert.equal(await p.getAttribute('#oot-media .med2-m-uncut', 'data-cut'), '1', 'the app cut a round logo out round on its own');
  R.say(pat, 'circle');
  await P.show(pat, frame);   // no settle after: the size line follows (silence gate, take 1: 3.6 s)
  // Zoom (the old Size on Home): at the app's default for a round logo (edge to edge, as Out of Time's own), Home crops
  // its top and bottom. The preview is ringed, then the slider is dragged down until the whole logo shows.
  const slider = p.locator('#oot-media .med-zoom'), zoomRow = p.locator('#oot-media .med2-zoomrow');
  const target = Math.round(1000 * Math.log(0.7 / 0.25) / Math.log(2.5 / 0.25)), v0 = Number(await slider.inputValue());
  assert.equal(v0, Math.round(1000 * Math.log(1 / 0.25) / Math.log(2.5 / 0.25)), 'Zoom starts at the default (the panel\'s width)');
  R.say(pat, 'size');
  if (RECORD) { await R.spot(pat, frame); await p.waitForTimeout(1800); await R.spot(pat, zoomRow); await p.waitForTimeout(700); }
  const b = await slider.boundingBox(), at = (v) => b.x + 10 + (b.width - 20) * v / 1000;
  await p.mouse.move(at(v0), b.y + b.height / 2);
  await p.mouse.down();
  await p.mouse.move(at(target), b.y + b.height / 2, { steps: RECORD ? 24 : 4 });
  await p.mouse.up();
  const size = Number(await slider.inputValue());
  assert.ok(Math.abs(size - target) < 40, 'dragged to about 0.7 of the panel: ' + size);
  if (RECORD) { await R.spot(pat, frame); await R.until(1, 0); await p.waitForTimeout(1200); await R.unspot(pat); }
  await P.settle(pat);
  R.say(pat, 'logosave');
  await toastTap(R, P, pat, '#oot-media .med-save', 'Save', 'logosaved', /^Band logo saved$/);
  await p.waitForSelector('#oot-media', { state: 'detached' });
  await p.waitForSelector('#oot-band-logo');
  assert.equal(await addLogo.count(), 0, 'the Add your logo button is gone');

  // ── The band photo: Add a band photo → Add picture → Choose from phone → the pick, whole → Save. ──
  await toastsGone(p);   // nothing covers Add a band photo when it is ringed
  R.say(pat, 'addphoto');
  await P.tap(pat, addPhoto, 'Add a band photo', '#oot-home-photo .oot-home-photo-add b');
  await p.waitForSelector('#oot-media[data-slot="home"]');
  choose = p.locator('#oot-media label.pc-pick-choose');
  await addPic.waitFor({ state: 'visible' });
  R.say(pat, 'choose2');
  await P.tap(pat, addPic, 'Add picture');
  await choose.waitFor({ state: 'visible' });
  R.say(pat, 'choosephone2');
  chooser = p.waitForEvent('filechooser');
  await P.tap(pat, choose, 'Choose from phone', choose.locator('.med-pick-t'));
  R.say(pat, 'pick2');
  await (await chooser).setFiles(HARBOR_ART.photo);
  await p.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  assert.equal(await p.inputValue('#oot-media .med-zoom'), '0', 'the photo opens whole (PHOTO-ZOOM-FROM-WHOLE)');
  if (RECORD) await p.waitForTimeout(600);
  await R.showEach(pat, [p.locator('#oot-media .med2-frame')]);   // no settle after (silence gate, take 1: 3.8 s)
  R.say(pat, 'photosave');
  await toastTap(R, P, pat, '#oot-media .med-save', 'Save', 'photosaved', /^Band photo saved/);
  await p.waitForSelector('#oot-media', { state: 'detached' });
  await p.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  assert.equal(await addPhoto.count(), 0, 'the Add a band photo button is gone');
  R.say(pat, 'lookvideo');   // band-look teaches logo and photo in depth: one line, over the result
  await R.showEach(pat, [p.locator('#oot-band-logo'), p.locator('#oot-home-photo')], 1500);
  await P.settle(pat);

  // ── The first invite link: Mates → Invite a musician → Dana → Create invitation link → Copy link → Pending. ──
  R.say(pat, 'mates');
  await P.tap(pat, '#tb-band', 'Mates');
  const invBtn = p.locator('#oot-mates-invite .oot-invite-btn');
  await invBtn.waitFor({ state: 'visible' });
  R.say(pat, 'invite');
  await P.tap(pat, invBtn, 'Invite a musician');
  await p.waitForSelector('#oot-invite .inv-create');
  assert.equal(await p.getAttribute('#oot-invite .inv-role[data-v="member"]', 'aria-pressed'), 'true', 'Musician is chosen');
  R.say(pat, 'forwho');
  await p.locator('#oot-invite .inv-for').click();
  await R.type(pat, '#oot-invite .inv-for', 'Dana Reyes', 45);
  await P.tap(pat, '#oot-invite .inv-create', 'Create invitation link');
  await p.waitForSelector('#oot-invite .inv-link');
  R.say(pat, 'blur');
  await P.show(pat, p.locator('#oot-invite .inv-link'));
  await P.settle(pat);
  R.say(pat, 'copy');   // one path, not a read-out of the row (request 175)
  // The "Link copied" note is said while it's up and ringed (TOAST-HELD); take 1 left it unsaid (4.3 s of silence).
  await toastTap(R, P, pat, '#oot-invite .inv-copy', 'Copy link', 'copied', /^Link copied — paste it into a text or email to your bandmate\.$/);
  const pending = p.locator('#oot-invite .inv-row[data-status="pending"]');
  assert.match(flat(await pending.innerText()), /^Pending · for Dana Reyes · works until /);
  R.say(pat, 'list');
  await P.show(pat, pending);
  await P.settle(pat);
  R.say(pat, 'next');   // TUT-RECUT: every video leads to the next lesson (UP NEXT card in the cut)
  await P.settle(pat);
  await P.hold(pat, 1500);
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-C taps]', JSON.stringify(P.taps()));

  // What it left behind: one band, owned by Pat, with its logo (cut round, the size dragged) and photo, and one pending invite.
  const bands = Object.entries(await listDocs(testEnv, 'bands')).filter(([, x]) => x.name === BAND);
  assert.equal(bands.length, 1, 'the new bandleader made exactly one band');
  const B = bands[0][0];
  const br = (await listDocs(testEnv, `bands/${B}/branding`)).current || {};
  assert.ok(br.logo && br.logo.assetId && br.homePhoto && br.homePhoto.assetId, 'logo and photo saved');
  assert.equal(br.logo.shape, 'circle');
  assert.ok(br.logo.place && br.logo.place.s > 0.6 && br.logo.place.s < 0.8, 'the logo is saved at the size dragged');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const vp = RECORD ? await p.video().path() : null;
  const closedAt = Date.now();
  await pat.ctx.close();
  checkRoll(pat, vp, closedAt);
  if (RECORD) keepTake(L, { pat: vp }, R);
  if (RECORD) console.log('[TUT-C cut]', JSON.stringify(cut2(L, { pat: vp }, R.cues, R.segs, R.zooms)));
});
