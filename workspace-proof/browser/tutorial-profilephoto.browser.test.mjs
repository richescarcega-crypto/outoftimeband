// Browser story TUT-PROFILE (TUT-RECUT lesson 2, Dec 12): "Add your profile photo", in template 2, paced by
// tutorial-paced.mjs. Made from photos-images 14–17, on a musician's phone, with the same taps as its Show me
// walkthrough (js/guides/profile-photo.js). Harbor Street Band has its five people, logo and band photo (off camera).
// Sam: Home → Mates → the card's Add photo → Choose a photo → Save → the preview → Done → their photo beside their name
// (Mates ⋮ ringed as the way back). Pat: Sam's face on Mates.
// It also proves the photo is saved on Sam's membership and reaches Pat's Mates.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test; Ed, Jo and Dana join on phones closed straight after;
//   - Choose a photo is tapped on camera and the test answers the phone's picker it opens (fileChooser.setFiles; a person picks from the phone): the bandleader's picture
//     for Sam; the band's logo and photo, and Pat's and Ed's profile photos, are handed to the app's pickers the same
//     way, off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, CAST, ART, PORTRAITS } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { band, homeHasArt, keepCut, held, toastTap } from './tutorial-recut.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('profile-photo', { v2: true });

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

const photoOf = (page, name) => page.locator('#ml [data-mid]', { hasText: name }).first().locator('.band-member-photo-tap img');

test('TUT-PROFILE Add your profile photo: Sam sets their photo from Mates ⋮, and Pat sees their face on Mates', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTPP-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTPP-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await band(J, pat, ['sam', 'ed', 'jo', 'dana'], { sam }, { noPhoto: ['sam'] });   // Pat and Ed have theirs; Sam adds hers on camera
  // Off camera: Sam's phone has loaded the bandmates' photos once, so Mates doesn't open on initials that then
  // switch to faces (review Dec 14).
  await J.openTab(sp, 'band', '#band-roster-menu-btn');
  await photoOf(sp, CAST.pat.name).waitFor({ state: 'visible', timeout: 20000 });
  await photoOf(sp, 'Jo Marsh').waitFor({ state: 'visible', timeout: 20000 });
  await J.openTab(sp, 'home', '#home-menu-btn');
  await homeHasArt(sp);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  if (RECORD) await sp.waitForTimeout(6500);   // the "joined" toast has gone

  // ── Sam. ──
  let g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  // Language pass (Dec 24): the hook names what the photo gets you, with no ring; Mates is ringed and tapped on its own line.
  R.say(sam, 'hook');
  await R.until(1, 0.3);
  R.say(sam, 'mates');
  await P.tap(sam, '#tb-band', 'Mates');
  await sp.waitForSelector('#band-roster-menu-btn', { state: 'visible' });
  // Review r1-B (Dec 17): the card's own Add photo is what a new member sees first, so it's the way in; Mates ⋮ → My
  // profile photo is named at the end as the way back.
  const card = sp.locator('#oot-pphoto-prompt'), addBtn = card.locator('.oot-pphoto-add');
  R.say(sam, 'nudge');   // Rich: every note on screen is spoken about
  // Language pass (Dec 24): the card is ringed while it's named, then the ring moves to Add photo as "photo." ends, so
  // the button is ringed about 1 s and the tap lands on "Tap Add photo." (it came 1.7 s after the words).
  await card.waitFor({ state: 'visible', timeout: 15000 });
  if (RECORD) await R.spot(sam, card);
  await RR.untilWord(sam, 'nudge', ' Tap Add photo');
  await P.tap(sam, addBtn, 'Add photo');
  await sp.waitForSelector('#oot-media[data-slot="portrait"]');
  // The picker's three choices, top to bottom, each ringed as it's named (Rich, Dec 13); then the one used.
  // Language pass (Dec 24): each ring starts on its own words (it ran on a 1.5 s clock, ahead of or behind the voice).
  R.say(sam, 'choices');
  { const pick = (k) => sp.locator('#oot-media .pc-pick-' + k);
    for (const [k, t] of [['choose', 'Choose a photo'], ['camera', 'Take a new photo'], ['recent', 'Recent photos']]) await R.sameLabel(sam, pick(k).locator('.med-pick-t'), t);
    await RR.along(sam, 'choices', [[pick('choose'), 'Choose a photo'], [pick('camera'), 'Take a new photo'], [pick('recent'), 'Recent photos']]); }
  R.say(sam, 'choose');
  // Choose a photo is tapped on camera (review, Dec 14). The phone's own photo picker can't be filmed: Playwright takes
  // the chooser the tap opens (SHORTCUT: fileChooser.setFiles, the bandleader's picture for Sam).
  const choose = sp.locator('#oot-media label.pc-pick-choose');
  // The picked photo loads while the tap's result holds (no extra quiet: silence gate).
  const picked = sp.waitForEvent('filechooser').then((c) => c.setFiles(path.join(ART, PORTRAITS.sam)));
  await P.tap(sam, choose, 'Choose a photo', choose.locator('.med-pick-t'));
  await picked;
  await sp.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  // Silence gate (Dec 14 re-take: 5.0 s here): the photo is talked about as soon as it's up; the tap's own hold covers the load.
  // Bandleader's review (Dec 14): Zoom is said and shown working: a real slide of the Zoom bar, the photo growing and
  // shrinking in the preview, then a real drag that moves it (drag only pans once the photo is zoomed in).
  const zoom = sp.locator('#oot-media .med-zoom');
  // The slide and the drag happen while their lines are spoken (ringed as they move), so the voice never stops for them.
  R.say(sam, 'zoom');
  if (RECORD) { await R.spot(sam, zoom.locator('xpath=..')); await sp.waitForTimeout(700); }
  await slide(sp, zoom, [0.55, 0.3]);   // in, then back out a little: bigger, then smaller
  assert.ok(Number(await zoom.inputValue()) > 1.4, 'the photo is zoomed in');
  await R.until(1, 0); if (RECORD) await R.unspot(sam);
  await P.settle(sam);
  const stage = sp.locator('#oot-media .med-preview').first();
  R.say(sam, 'frame');
  if (RECORD) { await R.spot(sam, stage); await sp.waitForTimeout(600); }
  await dragBy(sp, stage, 0, 0.18);
  await R.until(1, 0); if (RECORD) await R.unspot(sam);
  await P.settle(sam);
  // Rich: before Save, ring what the preview shows and hold it. Language pass (Dec 24): both previews ringed on "The
  // previews", then In Chat on "Chat" and On Mates on "Mates" (a 1.8 s clock ran them off their words). Both are in
  // view here (no scroll).
  { const inChat = sp.locator('#oot-media .med-mini-chat').locator('xpath=..'), onMates = sp.locator('#oot-media .med-mini-mates').locator('xpath=..');
    R.say(sam, 'save');
    await RR.along(sam, 'save', [[[inChat, onMates], 'The previews'], [inChat, 'Chat'], [onMates, 'Mates']]); }
  R.say(sam, 'savetap');   // its own line, Save ringed and tapped (review, Dec 14)
  await toastTap(R, P, sam, '#oot-media .med-save', 'Save', 'saved', /^Profile photo saved$/);   // Rich: the toast is said while it's up
  await sp.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
  // After Save, Mates shows "How your bandmates see you" (BANDVIEW): their card with the new photo.
  const bv = sp.locator('#oot-bv-card');
  await bv.locator('.bv-photo img').waitFor({ state: 'visible', timeout: 20000 });
  assert.match(await bv.innerText(), /How your bandmates see you/);
  // Review r1-B: the preview card is named as what it is, closed with Done, and then Sam's own row on Mates is ringed.
  R.say(sam, 'preview');
  await R.showEach(sam, [bv], 1500);
  await P.settle(sam);
  R.say(sam, 'donetap');
  await P.tap(sam, bv.locator('.oot-bv-done'), 'Done');
  await bv.waitFor({ state: 'detached', timeout: 10000 });
  const myRow = sp.locator('#ml [data-mid]:has(.oot-pop-kebab)', { hasText: CAST.sam.name }).first();
  await myRow.locator('img').first().waitFor({ state: 'visible', timeout: 20000 });
  R.say(sam, 'done');
  await R.showEach(sam, [myRow], 1500);
  await P.settle(sam);
  R.say(sam, 'later');
  await R.showEach(sam, [sp.locator('#band-roster-menu-btn')], 1500);
  await P.settle(sam);
  R.seg.end(g, sam);

  // ── Pat's phone. ──
  await photoOf(p, CAST.sam.name).waitFor({ state: 'visible', timeout: 20000 });
  if (RECORD) await p.waitForTimeout(800);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'pat');
  await P.show(pat, p.locator('#ml [data-mid]', { hasText: CAST.sam.name }).first());
  await P.settle(pat);
  await R.closing(pat, 'next');   // language pass (Dec 24): 2 s after the last word, not 3.5 s
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-PROFILE taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-PROFILE cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs)));
});

/** A real pointer slide along a range input, from its current value to each fraction of its width in turn. */
async function slide(page, input, stops) {
  await input.scrollIntoViewIfNeeded();
  const b = await input.boundingBox(), y = b.y + b.height / 2;
  const min = Number(await input.getAttribute('min')), max = Number(await input.getAttribute('max'));
  let x = b.x + 10 + (b.width - 20) * ((Number(await input.inputValue()) - min) / (max - min));
  await page.mouse.move(x, y); await page.mouse.down();
  for (const f of stops) {
    const to = b.x + 10 + (b.width - 20) * f;
    for (let i = 1; i <= 24; i++) { await page.mouse.move(x + (to - x) * i / 24, y); await page.waitForTimeout(RECORD ? 28 : 5); }
    x = to; if (RECORD) await page.waitForTimeout(350);
  }
  await page.mouse.up();
}
/** A real pointer drag inside an element, by a fraction of its width and height, from its middle. */
async function dragBy(page, el, fx, fy) {
  await el.scrollIntoViewIfNeeded();
  const b = await el.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 24; i++) { await page.mouse.move(x + b.width * fx * i / 24, y + b.height * fy * i / 24); await page.waitForTimeout(RECORD ? 26 : 5); }
  await page.mouse.up();
}
