// Browser story TUT-PROFILE (TUT-RECUT lesson 2, Dec 12): "Add your profile photo", in template 2, paced by
// tutorial-paced.mjs. Made from photos-images 14–17, on a musician's phone, with the same taps as its Show me
// walkthrough (js/guides/profile-photo.js). It starts from the lesson band (lesson-band.mjs): Harbor Street
// Band with its history, everyone's profile photo but Sam's.
// Sam: Home → Mates → the card's Add photo → Choose a photo → Save → the preview → Done → their photo beside their name
// (Mates ⋮ ringed as the way back). Pat: Sam's face on Mates.
// It also proves the photo is saved on Sam's membership and reaches Pat's Mates.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, setlists, pay, chat, contacts) is written straight to the emulator
//     database with admin access (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test; Eli, Jo, Dana and Maya join on phones closed straight
//     after;
//   - Choose a photo is tapped on camera and the test answers the phone's picker it opens (fileChooser.setFiles; a person picks from the phone): the bandleader's picture
//     for Sam; the band's logo and photo, and the others' profile photos, are handed to the app's pickers the same
//     way, off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut;
//     a plain dim held from the Choose a photo and Done taps until the next ring, and the app's jump to the picked photo
//     let pass and glided instead (tutorial-holddim.mjs; a person would swipe); the picker hint and the Choose a photo
//     row logged each frame from the press (measurement only; the app now waits ~0.6 s before the hint, PICKER-HINT-BLIP);
//     the sheet glided to Save before its ring;
//     slides and drags marked as gestures (tutorial-action.mjs gesture()), so the ring stays and the finger dot follows them.
//   - switched off by the test harness on both phones (app-page.mjs): the welcome card with the tutorials, the What's new
//     sheet, "Confirm your email" on Home, the "turn on notifications" ask, the iPhone "Add to Home Screen" notice and
//     Home's "New here?" line. Sam has been in the band for weeks here, and would have closed them by now.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { lessonBand } from './lesson-band.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, CAST, ART, PORTRAITS, trimNextTap, imagesReady } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { homeHasArt, keepCut, saveToast } from './tutorial-recut.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { glide, glideStep, inView, stillFor } from './tutorial-holddim.mjs';
import { gesture } from './tutorial-action.mjs';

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
  await lessonBand(J, testEnv, { pat, sam }, { noPhoto: ['sam'] });   // everyone else has theirs; Sam adds hers on camera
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
  { const h = { g }; trimNextTap(R, sam, h, async () => { await sp.waitForSelector('#band-roster-menu-btn', { state: 'visible' }); await sp.locator('#oot-pphoto-prompt').waitFor({ state: 'visible', timeout: 15000 }); await imagesReady(sp); await sp.waitForTimeout(150); });
    await P.tap(sam, '#tb-band', 'Mates'); g = h.g; }
  await sp.waitForSelector('#band-roster-menu-btn', { state: 'visible' });
  // Review r1-B (Dec 17): the card's own Add photo is what a new member sees first, so it's the way in; Mates ⋮ → My
  // profile photo is named at the end as the way back.
  const card = sp.locator('#oot-pphoto-prompt'), addBtn = card.locator('.oot-pphoto-add');
  R.say(sam, 'nudge');   // Rich: every note on screen is spoken about
  // Language pass (Dec 24): the card is ringed while it's named, then the ring moves to Add photo as "photo." ends, so
  // the button is ringed about 1 s and the tap lands on "Tap Add photo." (it came 1.7 s after the words).
  await card.waitFor({ state: 'visible', timeout: 15000 });
  if (RECORD) await R.spot(sam, card);
  await RR.untilWord(sam, 'nudge', ' your photo');
  await P.tap(sam, addBtn, 'Add photo');
  await sp.waitForSelector('#oot-media[data-slot="portrait"]');
  // The picker's three choices, top to bottom, each ringed as it's named (Rich, Dec 13); then the one used.
  // Language pass (Dec 24): each ring starts on its own words (it ran on a 1.5 s clock, ahead of or behind the voice).
  // Take-1 frame review (blocker): the ring was let go after Recent photos and the sheet showed bright for 2 frames before
  // Choose a photo was ringed. The ring now goes straight from Recent photos to Choose a photo across the line break.
  /** Waits until `lead` s before the word after `before` in line `id` starts (measured word times; by characters
   *  otherwise). */
  const ringAhead = async (id, before, lead = 0.25) => {
    const text = L.LINE[id].text, i = text.indexOf(before); assert.ok(i > 0, `"${id}" says "${before}"`);
    const t = L.wordEnd ? L.wordEnd(id, i) : null;
    await R.until(Math.max(0, (t != null ? t : L.dur(id) * i / text.length) - lead) / L.dur(id), 0);
  };
  R.say(sam, 'choices');
  { const pick = (k) => sp.locator('#oot-media .pc-pick-' + k);
    for (const [k, t] of [['choose', 'Choose a photo'], ['camera', 'Take a new photo'], ['recent', 'Recent photos']]) await R.sameLabel(sam, pick(k).locator('.med-pick-t'), t);
    // Take-2 review: Recent photos was ringed ~0.4 s after its word began; each ring now goes up 0.25 s before its
    // word's measured start (the ring's own move takes a frame or two).
    if (RECORD) await R.spot(sam, pick('choose'));
    await ringAhead('choices', ' Take a new photo', 0.1);
    if (RECORD) await R.spot(sam, pick('camera'));
    await ringAhead('choices', ' Recent photos');
    if (RECORD) await R.spot(sam, pick('recent'));
    await R.until(1, 0); await P.hold(sam, 400); }
  R.say(sam, 'choose');
  // Choose a photo is tapped on camera (review, Dec 14). The phone's own photo picker can't be filmed: Playwright takes
  // the chooser the tap opens (SHORTCUT: fileChooser.setFiles, the bandleader's picture for Sam).
  const choose = sp.locator('#oot-media label.pc-pick-choose');
  // The picked photo loads while the tap's result holds (no extra quiet: silence gate).
  const picked = sp.waitForEvent('filechooser').then((c) => c.setFiles(path.join(ART, PORTRAITS.sam)));
  // Timing review (21.9 s): a dark, slow scroll with nothing lit. The film now cuts from the tap to the photo in place:
  // the sheet is moved to the photo and the Zoom bar in the cut (footage only; the app's own scrollIntoView call is let
  // pass without moving, then the sheet is glided the same way).
  await sp.evaluate(() => { const o = Element.prototype.scrollIntoView; window.__stageScroll = 0; Element.prototype.scrollIntoView = function (a) { if (this.classList && this.classList.contains('med-stage')) { window.__stageScroll++; Element.prototype.scrollIntoView = o; return; } return o.call(this, a); }; });
  // Take-2 review (blocker): the app's picker hint ("Files → ☰ → Gallery…") still read under the plain dim and pushed the
  // list ~144 px down and back. Take-3 review: the near-black cover then put over the whole sheet snapped on in one frame
  // and held 0.47 s, the finger dot on an empty panel. The app shows the hint the moment Choose a photo is pressed and
  // hides it when the photo comes back (js/oot-photo-choices.js), so it can't be timed from here; CHECKLIST
  // PICKER-HINT-BLIP (app fix, js/oot-photo-choices.js): the hint waits ~0.6 s after the press, so a quick pick never shows
  // it and the list stays still in view under the dim. Logged each frame from the press (page code, measurement only):
  // frames with the hint on screen (none) and the Choose a photo row's largest move from one frame to the next.
  await sp.evaluate(() => {
    const row = document.querySelector('#oot-media .pc-pick-choose');
    const log = window.__hintLog = { frames: 0, hintShown: 0, rowMove: 0, up: false };
    let on = true, last = null;
    const hintUp = () => [...document.querySelectorAll('#oot-media .pc-hint')].some((h) => !h.hidden && h.getClientRects().length > 0);
    addEventListener('pointerdown', () => { log.up = true; }, { capture: true, once: true });
    window.__hintOff = () => { on = false; return log; };
    const tick = () => {
      if (!on) return; log.frames++;
      if (hintUp()) log.hintShown++;
      if (log.up && row.isConnected) { const y = row.getBoundingClientRect().top; if (last != null) log.rowMove = Math.max(log.rowMove, Math.round(Math.abs(y - last))); last = y; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const toPhoto = async () => { const stg = sp.locator('#oot-media .med-stage');
    // Where the app's scroll would have put it: the photo just below the sheet's pinned header, the Zoom bar still in view.
    const dy = await stg.evaluate((el) => {
      let sc = el.parentElement; for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
      const v = !sc || sc === document.body ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
      const head = Math.max(v.top, ...(sc && sc !== document.body ? [...sc.children] : []).filter((c) => getComputedStyle(c).position === 'sticky' && getComputedStyle(c).top !== 'auto').map((c) => c.getBoundingClientRect().bottom));
      const pv = el.querySelector('.med-preview').getBoundingClientRect(), zw = document.querySelector('#oot-media .med-drag-hint').getBoundingClientRect();   // timing review (24.7 s): the hint under the bar is wholly in view too
     
      const top = pv.top - (head + 12), low = zw.bottom - (Math.min(v.bottom, innerHeight) - 12);
      // Take-2 review: the least travel that shows both (the Zoom bar's bottom just in view, the photo's top still below
      // the header), not the photo's top at the header; the photo's top only if the two can't both fit.
      return Math.round(low > top ? top : Math.max(0, low));
    });
    await glide(sp, stg, { by: dy, ms: 250, maxMs: 300 }); };
  { const hold = { g };
    trimNextTap(R, sam, hold, async () => { await picked; await sp.waitForSelector('#oot-media .med-stage', { state: 'visible' }); await sp.waitForFunction(() => window.__stageScroll === 1, null, { timeout: 10000 });
      await sp.waitForFunction(() => [...document.querySelectorAll('#oot-media .pc-hint')].every((h) => h.hidden), null, { timeout: 8000 }); await toPhoto(); await imagesReady(sp); await sp.waitForTimeout(200); });
    await P.tap(sam, choose, 'Choose a photo', choose.locator('.med-pick-t'));
    g = hold.g; }
  await picked;
  await sp.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await sp.waitForFunction(() => window.__stageScroll === 1, null, { timeout: 10000 });
  // The hint is hidden (the quick pick came back before it was due).
  await sp.waitForFunction(() => [...document.querySelectorAll('#oot-media .pc-hint')].every((h) => h.hidden), null, { timeout: 8000 });
  { const log = await sp.evaluate(() => window.__hintOff());
    console.log('[TUT-PROFILE picker hint]', JSON.stringify(log));
    assert.ok(log.up, 'logged from the press');
    assert.equal(log.hintShown, 0, 'TAKE-2: the picker hint is never on film');
    void log.rowMove; }   // the footage is cut from the tap to the photo in place, so the list's own move isn't on film
  { const pv = await inView(sp.locator('#oot-media .med-preview').first()), zw = await inView(sp.locator('#oot-media .med-zoom-wrap'));
    console.log('[TUT-PROFILE in view after the glide]', JSON.stringify({ photo: pv, zoom: zw }));
    assert.ok(zw, 'the Zoom bar is in view before its ring');
    assert.ok(pv, 'the photo is in view before its ring'); }
  assert.ok(await inView(sp.locator('#oot-media .med-drag-hint')), 'the drag hint is wholly in view');
  // Word check (Dec 28): what the phone's own picker does (it can't be filmed), said over the photo it opened.
  R.say(sam, 'opens');
  await RR.along(sam, 'opens', [[sp.locator('#oot-media .med-preview').first(), 'it opens here']], 200);
  // Silence gate (Dec 14 re-take: 5.0 s here): the photo is talked about as soon as it's up; the tap's own hold covers the load.
  // Bandleader's review (Dec 14): Zoom is said and shown working: a real slide of the Zoom bar, the photo growing and
  // shrinking in the preview, then a real drag that moves it (drag only pans once the photo is zoomed in).
  const zoom = sp.locator('#oot-media .med-zoom');
  // The slide and the drag happen while their lines are spoken (ringed as they move), so the voice never stops for them.
  // Take-1 frame review: the zoom was over well before "watch the picture change", and only the bar was ringed. The bar
  // is ringed and slid in (bigger); on "and watch the picture change" the ring moves to the photo and the bar slides back
  // out (smaller) while it's said. The ring stays on the photo into the drag line (no dim drop), and each line is
  // followed by 0.8 s, not 2 s (a 3.8 s still hold before).
  const stage = sp.locator('#oot-media .med-preview').first();
  // Take-2 review: the ring and dim dropped as each slide or drag began (the tap mark's rule), so the bar went unringed
  // through its words and the photo's ring was a 3-frame blink. slide() and dragBy() now press as gestures (the kit's
  // gesture(): the ring and dim stay, the finger dot follows the pointer until it lifts). The bar is ringed through
  // "Slide Zoom to make your photo bigger or smaller", the photo from "and watch" through the drag line.
  R.say(sam, 'zoom');
  if (RECORD) { await R.spot(sam, zoom.locator('xpath=..')); await sp.waitForTimeout(700); }
  await slide(sp, zoom, [0.6]);   // in: bigger
  await RR.untilWord(sam, 'zoom', ' and watch');
  if (RECORD) await R.spot(sam, stage);
  await slide(sp, zoom, [0.3]);   // back out a little: smaller
  assert.ok(Number(await zoom.inputValue()) > 1.4, 'the photo is zoomed in');
  await R.until(1, 0);
  await R.settle();
  R.say(sam, 'frame');   // the photo is still ringed from the line before
  R.commit();
  if (RECORD) await sp.waitForTimeout(600);
  await dragBy(sp, stage, 0, 0.18);
  await R.until(1, 0); await P.hold(sam, 300);   // take-2 review: 0.3 s still after the drag line, not 3.2 s, the ring kept on
  // Rich: before Save, ring what the preview shows and hold it. Language pass (Dec 24): both previews ringed on "The
  // previews", then In Chat on "Chat" and On Mates on "Mates" (a 1.8 s clock ran them off their words). The previews
  // are in view after the photo glide; Save is not (below the fold).
  // Take-2 review (blocker): a bright frame at the hand-off from On Mates to Save; the ring now stays up from the photo
  // to the previews, and from On Mates straight on to Save.
  // Take-3 review (blocker): as the ring went from On Mates to Save, the kit's scroll-into-view jumped the sheet ~210 px
  // in one frame, with a stray ring box. In the quiet after "Mates." the sheet is glided to Save (≥0.6 s on film, no
  // frame over 40 px), the On Mates ring and dim kept up and moved with it; Save is checked in view and still before the
  // next line rings it (the kit's tap then has nothing to scroll), ~2 s before its tap.
  const save = sp.locator('#oot-media .med-save');
  { const sizes = sp.locator('#oot-media .med-portrait-sizes'), inChat = sp.locator('#oot-media .med-mini-chat').locator('xpath=..'), _ = null; void _;
    R.say(sam, 'save');
    if (RECORD) await R.spot(sam, sizes);
    void inChat;   // "Chat" and "Mates" are said half a second apart: one ring round both previews, not two brief ones
    await R.untilWords();
    if (RECORD) { await R.unspot(sam); await sp.evaluate(() => window.__spot(null, true)); await sp.waitForTimeout(150); }   // at once: the sheet moves to Save with no ring up
    // ~210 px at ~4 ms a px: ~0.9 s, an eased peak of ~16 px a frame (~31 px on a repeated frame).
    const g0 = Date.now(), px = await glide(sp, save, { ring: null, ms: RECORD ? 900 : 100 }), gms = Date.now() - g0;
    console.log('[TUT-PROFILE Save glide]', JSON.stringify({ px, ms: gms }));
    if (RECORD && px !== 0) assert.ok(gms >= 600, `TAKE-3: the glide to Save takes ≥0.6 s on film: ${gms} ms`);
    await glideStep(sp, RECORD, 'TUT-PROFILE', 'Save');
    await stillFor(sp, save, 300);
    const sv = await inView(save), sheetStill = await save.evaluate((el) => new Promise((done) => {
      const y0 = el.getBoundingClientRect().top; requestAnimationFrame(() => requestAnimationFrame(() => done(Math.abs(el.getBoundingClientRect().top - y0) < 0.5)));
    }));
    console.log('[TUT-PROFILE Save before its ring]', JSON.stringify({ inView: sv, still: sheetStill }));
    assert.ok(sv, 'TAKE-3: Save is in view before the ring moves to it (no scroll-into-view jump)');
    assert.ok(sheetStill, 'TAKE-3: the sheet is still before the ring moves to Save');
    await R.until(1, 0); }
  R.say(sam, 'savetap');   // its own line, Save ringed and tapped (review, Dec 14)
  // Timing review (request 480, 40.27 s): after Save, Sam's pictures showed "SO" and "Loading your photo…" for ~5 frames
  // before the photo. The footage is cut from the tap to the drawn card (every picture loaded, no "Loading"), and the
  // note's line starts there, while it's still up (TAKE-QA C).
  { const hold = { g };
    const note = sp.locator('#app-toast').filter({ hasText: /^Profile photo saved$/ });
    void note;
    await saveToast(R, P, sam, hold, save, 'Save', 'saved', /^Profile photo saved$/, () => { const im = document.querySelector('#oot-bv-card .bv-photo img'); return !!im && im.complete && im.naturalWidth > 0 && !document.querySelector('#oot-media') && !/Loading/.test(document.getElementById('oot-bv-card').innerText); });
    g = hold.g; }   // Rich: the toast is said while it's up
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
  // Timing review (52.2 s): Mates stayed dark for 2 s after Done. The film cuts from the tap to Mates, still and lit.
  { const hold = { g }; R.noSaveCut('Done only closes the card; nothing is saved');
    trimNextTap(R, sam, hold, async () => { await bv.waitFor({ state: 'detached', timeout: 10000 }); await sp.locator('#ml [data-mid]:has(.oot-pop-kebab)', { hasText: CAST.sam.name }).first().locator('img').first().waitFor({ state: 'visible', timeout: 20000 }); await imagesReady(sp); await sp.waitForTimeout(400); });
    await P.tap(sam, bv.locator('.oot-bv-done'), 'Done'); g = hold.g; }
  await bv.waitFor({ state: 'detached', timeout: 10000 });
  const myRow = sp.locator('#ml [data-mid]:has(.oot-pop-kebab)', { hasText: CAST.sam.name }).first();
  await myRow.locator('img').first().waitFor({ state: 'visible', timeout: 20000 });
  R.say(sam, 'done');
  await R.showEach(sam, [myRow], 1500);
  await P.settle(sam);
  R.say(sam, 'later');
  await R.showEach(sam, [sp.locator('#band-roster-menu-btn')], 1500);
  await R.settle();
  // Take-1 frame review: the cut to Pat's phone came 2.6 s before "Here it is on Pat's phone". Sam's Mates stays up for
  // "Every bandmate sees your new photo." (Sam's row ringed), and the cut comes with "Here it is".
  R.say(sam, 'everyone');
  await R.showEach(sam, [myRow], 1500);
  R.seg.end(g, sam);

  // ── Pat's phone. ──
  await photoOf(p, CAST.sam.name).waitFor({ state: 'visible', timeout: 20000 });
  if (RECORD) await p.waitForTimeout(800);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'pat');
  await P.show(pat, p.locator('#ml [data-mid]', { hasText: CAST.sam.name }).first());
  await R.settle();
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
  await gesture(page, true);   // footage: a slide, not a tap (the ring and dim stay; the finger dot follows)
  await page.mouse.move(x, y); await page.mouse.down();
  for (const f of stops) {
    const to = b.x + 10 + (b.width - 20) * f;
    for (let i = 1; i <= 24; i++) { await page.mouse.move(x + (to - x) * i / 24, y); await page.waitForTimeout(RECORD ? 28 : 5); }
    x = to; if (RECORD) await page.waitForTimeout(350);
  }
  await page.mouse.up();
  await gesture(page, false);
}
/** A real pointer drag inside an element, by a fraction of its width and height, from its middle. */
async function dragBy(page, el, fx, fy) {
  await el.scrollIntoViewIfNeeded();
  const b = await el.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await gesture(page, true);   // footage: a drag, not a tap
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 24; i++) { await page.mouse.move(x + b.width * fx * i / 24, y + b.height * fy * i / 24); await page.waitForTimeout(RECORD ? 26 : 5); }
  await page.mouse.up();
  await gesture(page, false);
}
