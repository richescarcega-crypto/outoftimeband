// Browser story TUT-LOOK (Dec 12; Dec 13, Rich's request 129: one video for adding and for changing): the lesson "Make it
// your band: logo and band photo", on two phones, in template 2, paced by tutorial-paced.mjs. Harbor Street Band has its
// five people and no logo or band photo yet, so Pat's Home shows "+ Add your logo" and "Add a band photo". It ends
// "Next: Invite your musicians."
// Pat (MEDIA-SHEET-SIMPLE, Dec 26; re-filmed Dec 27, a3fa0f9: CHECKLIST LESSON-REFILM-MEDIA-SHEETS): both Add buttons named and
// ringed → + Add your logo → Add photo → Choose from phone → an iPhone HEIC photo is turned away with the app's own
// how-to → Add photo → Choose from phone → the PNG logo, cut out round by the app (request 480: its Undo isn't rung
// without a tap) → the preview is the Home logo → slide Zoom down → Save; the Add button is gone and the logo is in its place.
// Add a band photo → Add photo → Choose from phone → it opens whole (slide Zoom up to fill) → Save; its Add button is
// gone too. Home ⋮ (the menu line over the open menu, request 317) → Change logo (request 480: only the item tapped) →
// its current logo, ready to move and zoom, with Change photo → the X → the menu's X
// (request 480: a clean Home; no Sam ending, since Invite your musicians comes next with Pat alone).
//
// It also proves what the app accepts and says: a HEIC file gets "This photo is in HEIC format, which the app can't read
// yet." with how to convert it; the logo is saved cut round at the size dragged; the photo is saved whole; the sheet fits
// the phone (nothing to scroll).
// What the app does not say (CHECKLIST BAND-IMG-SIZE): how many pixels a picture needs, or that one is too small.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after;
//   - each Choose from phone tap opens the phone's picker, which the test answers (fileChooser.setFiles; a person picks from Files or Gallery): the bandleader's
//     Harbor Street Band art and a HEIC test fixture;
//   - the fictional band starts with no logo or photo (harborStreet noArt): made off camera through the app's sign-up;
//   - Zoom is dragged with the mouse (a finger on a phone);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, badges in the cut (toasts are never hidden: the kit waits for them to fade);
//     the dim held from the Change logo tap through its sheet's opening until the logo is ringed (tutorial-holddim.mjs;
//     the plain run proves the held dim with the kit's ring put up by the test); after each Choose from phone tap, a
//     plain dim held until the next ring with the sheet settled (CHECKLIST PICKER-HINT-BLIP);
//   - Zoom's drag is marked a gesture (tutorial-action.mjs gesture()): the ring and dim stay, the finger dot follows;
//   - a plain dim held from each Save tap until Home's new picture has loaded (the app shows its Add button for ~0.2 s
//     first: CHECKLIST HOME-IMAGE-SAVE-LAG);
//   - MEDIA-SWAP / MEDIA-OPEN-FULL (plain run only): a requestAnimationFrame log of the sheet is put in the page and read
//     back (page.evaluate) around the second Choose from phone and the Change logo tap; the taps themselves are real;
//     whether the sheet fits the screen is read the same way.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, FOOTAGE2, saveCut, trimNextTap, imagesReady, toastsGone } from './tutorial-kit.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { inView, holdDim, holdDimPrep, holdDimProof, xStill, stillFor } from './tutorial-holddim.mjs';
import { paced, HARBOR_ART, FIX } from './tutorial-paced.mjs';
import { keepCut, held, toastTap, toastLine } from './tutorial-recut.mjs';
import { gesture } from './tutorial-action.mjs';
const HOME_PHOTO = HARBOR_ART.photo.replace(/\.jpg$/, '-home.jpg');   // BARS (Dec 28): cut to Home's photo shape

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('band-look', { v2: true });
/** MEDIA-SWAP / MEDIA-OPEN-FULL (take-4 frame review): every frame, is the image sheet shown, is its error up, is its
 *  picture (stage) up, and how tall is its content. SHORTCUT (named): page.evaluate puts the log in the page and reads
 *  it back; plain run only. */
const sheetFrames = (p) => p.evaluate(() => {
  const log = window.__medFrames = [];
  const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !(el.closest && el.closest('[data-wait]'));
  requestAnimationFrame(function f() {
    if (window.__medFrames !== log) return;
    const ov = document.getElementById('oot-media'), card = ov && ov.querySelector('.oot-sheet-card');
    log.push({ shown: vis(ov) && vis(card), err: vis(ov && ov.querySelector('.med-error')), stage: vis(ov && ov.querySelector('.med-stage')) || !!(ov && ov.hasAttribute('data-has-cur') && vis(ov.querySelector('.med2-frame'))), h: card ? card.scrollHeight : 0 });
    if (log.length < 1200) requestAnimationFrame(f);
  });
});
const sheetFramesStop = (p) => p.evaluate(() => { const l = window.__medFrames; window.__medFrames = null; return l; });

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

test('TUT-LOOK Make it your band: Pat adds the logo (HEIC turned away, cut out round, Zoom) and the band photo (whole) from a new band\'s Home, then finds Change logo and Change band photo; Sam\'s Home shows it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTLK-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTLK-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init, noArt: true });   // Rich (request 129): a brand-new band, no logo or photo yet
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.openTab(p, 'home', '#home-menu-btn');
  const addLogo = p.locator('#oot-home-logo .oot-logo-add'), addPhoto = p.locator('#oot-home-photo .oot-home-photo-add');
  await addLogo.waitFor({ state: 'visible', timeout: 20000 });
  await addPhoto.waitFor({ state: 'visible', timeout: 20000 });
  if (RECORD) await p.waitForTimeout(6500);   // the off-camera "Saved" toasts (instruments) have gone before the opener

  // ── The logo, added from the new band's Home. ──
  let g = R.seg.start(pat, 'pat');
  let savedZoom = null;   // the logo's Zoom as saved (the Change logo cut waits for it)
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');   // TUTORIAL-STYLE 7: open with what the lesson is for
  await P.settle(pat);
  R.say(pat, 'newhome');   // both Add buttons named and ringed
  // Review Dec 28 (sixth, 0:10.3): 4 bright frames between the two rings; the ring goes straight across.
  await RR.along(pat, 'newhome', [[addLogo, 'button'], [addPhoto, 'each']], 400, true);
  // Take-2 frame review: 3.44 s of quiet before "To add your logo" (trimmed ~0.25 s).
  // Review Dec 28 (0:09): 3.1 s of quiet before "To add your logo"; the pause is shortened.
  await R.until(1, 0); if (RECORD) await p.waitForTimeout(400);   // review Dec 28 (0:10.7): under the 0.6 s bridge, so no bright gap
  R.say(pat, 'addlogo');
  await P.tap(pat, addLogo, 'Add your logo');
  await p.waitForSelector('#oot-media[data-slot="logo"]');
  // MEDIA-SHEET-SIMPLE (Dec 26): the sheet is one preview, one Zoom slider, and Change photo · Save at the foot. With
  // no picture yet the foot's left button reads Add photo; it opens the short menu (Take a photo, Choose from phone, …).
  const addPic = p.locator('#oot-media .med2-change'), choose = p.locator('#oot-media label.pc-pick-choose');
  await addPic.waitFor({ state: 'visible' });
  assert.equal(flat(await addPic.innerText()), 'Add photo');
  if (!RECORD) await p.addScriptTag({ content: FOOTAGE2 });
  // Take-2 frame review (CHECKLIST HOME-IMAGE-SAVE-LAG): after each Save, Home showed its Add button for ~0.2 s before
  // the picture came in. Footage only: a plain dim is held from the Save tap until the picture is loaded and the toast
  // is up; then the toast is ringed and its line said (toastTap's TOAST-HELD check, via toastLine). The app is unchanged.
  // Timing review (Dec 27, must-fix): after each Save the old Home came back ("+ Add your logo", the empty photo box)
  // with the saved note rising over it. The app's editor now closes only once Home has the new picture; the film also
  // cuts from the Save tap to Home with the picture fully in and its note up (saveCut, whose check fails any stale frame).
  const logoRing = async () => {
    const box = await p.evaluate(() => { const a = document.querySelector('#sc-home #oot-home-logo').getBoundingClientRect(), b = document.querySelector('#sc-home #oot-band-logo').getBoundingClientRect(); const x = Math.min(a.left, b.left), y = Math.min(a.top, b.top); let bot = Math.max(a.bottom, b.bottom);
      // Review Dec 28 (89.0–91.0, 93.4–96.9 s): the ring's foot crossed the shortcut cards' top edge just below. The ring
      // (drawn 5 px out, 3 px wide) stops 2 px above whatever sits under the hero's foot.
      const cx = x + (Math.max(a.right, b.right) - x) / 4;   // over the first card, not the gap between the two
      for (let yy = bot - 4; yy < bot + 24; yy += 2) { const e = document.elementFromPoint(cx, yy); if (!e || e.closest('#oot-home-logo, #oot-band-logo')) continue; const t = e.getBoundingClientRect().top; if (t > y + 40) { bot = Math.min(bot, t - 10); break; } }
      return { x, y, width: Math.max(a.right, b.right) - x, height: bot - y }; });
    await p.evaluate((r) => window.__spot(r), box); R.commit(true);
  };
  // Check N (Dec 28): the saved photo's ring overlapped its note ("Band photo saved…", over the tab bar). The photo is
  // ringed down to 12 px above the note.
  const photoRing = async () => {
    const box = await p.evaluate(() => { const a = document.querySelector('#sc-home #oot-home-photo').getBoundingClientRect(), t = document.getElementById('app-toast'), n = t && t.getClientRects().length ? t.getBoundingClientRect() : null;
      const bot = n && n.top < a.bottom ? n.top - 12 - 8 : a.bottom; return { x: a.left, y: a.top, width: a.width, height: bot - a.top }; });
    await p.evaluate((r) => window.__spot(r), box); R.commit(true);
  };
  const savedTap = async (id, re, imgSel, result = null) => {
    const h = { g };
    saveCut(R, pat, h, ([sel, src]) => {
      if (document.getElementById('oot-media')) return false;
      const i = document.querySelector(sel); if (!i || !i.complete || !i.naturalWidth) return false;
      for (let e = i; e && e !== document.body; e = e.parentElement) if (Number(getComputedStyle(e).opacity) < 0.99) return false;
      const t = document.getElementById('app-toast');
      return !!t && t.getClientRects().length > 0 && Number(getComputedStyle(t).opacity) > 0.99 && new RegExp(src).test(t.textContent.trim());
    }, [imgSel, re.source]);
    await P.tap(pat, '#oot-media .med-save', 'Save');
    g = h.g;
    await toastLine(R, P, pat, id, re, result, { inside: true });   // review Dec 28 (sixth): the note is ringed (inside its edge)
  };
  // Add photo, on its own line: the menu opens over the sheet's foot.
  const openMenu = async (id) => {
    R.say(pat, id);
    await P.tap(pat, addPic, 'Add photo');
    await choose.waitFor({ state: 'visible' });
    assert.match(flat(await choose.innerText()), /^🖼️ Choose from phone/);
    // Re-film Dec 27 (TS-QUIET 3.55 s after "tap Add photo"): the kit's tap already holds the open menu 2 s; a
    // settle on top doubled it, so the next line ("tap Choose from phone") now follows the tap's own hold.
    await R.until(1, 0);
  };
  // Review Dec 14: every Choose from phone is tapped on its own line. The phone's own photo picker can't be filmed:
  // Playwright takes the chooser the tap opens (SHORTCUT: fileChooser.setFiles). A plain dim is held from the tap until
  // the next line's first ring (the picker hint and the menu closing settle under it: CHECKLIST PICKER-HINT-BLIP).
  // Timing review of the test takes (Dec 27): after Choose from phone, the sheet as it was (the HEIC error, the empty
  // box) showed again for a few frames before the picked picture. Each pick is cut from the press to the sheet showing
  // what was picked (saveCut; check S fails any frame of the old sheet). `err`: the pick ends on the format error.
  // Review Dec 28 (fourth): the phone's own picker step ("On your phone's next screen, find your picture and tap it.")
  // is said while Choose from phone is still up and ringed, before the press and the cut, not over the result.
  const pick = async (id, file, err, settle, thenId) => {
    R.say(pat, id);
    if (thenId) { await P.show(pat, choose); await R.until(1, 0); R.say(pat, thenId); }
    const picked = p.waitForEvent('filechooser').then((c) => c.setFiles(file));   // loads during the tap's hold
    if (!RECORD && id === 'choose') await holdDimPrep(p, choose);   // the plain run proves the held dim on this one
    await holdDim(p, '#oot-media .med-close', '#oot-media');
    const h = { g };
    saveCut(R, pat, h, (err) => {
      const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
      if (vis(document.querySelector('#oot-media label.pc-pick-choose'))) return false;   // the menu is still up
      const m = document.querySelector('#oot-media'); if (!m) return false;
      if (err) return vis(m.querySelector('.med-error'));
      if (vis(m.querySelector('.med-error')) || !m.hasAttribute('data-ready') || m.hasAttribute('data-loading')) return false;
      const i = m.querySelector('.med-stage img'); return vis(m.querySelector('.med-stage')) && (!i || (i.complete && i.naturalWidth > 0));
    }, err, RECORD ? settle : null);
    // With the picker line said after "tap Choose from phone", the press lands at its end; the label was checked on
    // the line before (it names Choose from phone), so it isn't checked again here.
    // Review Dec 28 (sixth): the steps are read first (ringed, no tap); the tap's own line names Choose from phone.
    await P.tap(pat, choose, 'Choose from phone', choose.locator('.med-pick-t'));
    g = h.g;
    await picked;
  };
  // Review Dec 28 (third): the HEIC detour is cut (its tip was unproven, HARD RULE 12). The logo is picked straight away;
  // the phone's own picker can't be filmed (SHORTCUT: fileChooser.setFiles), so its step is said over the picked logo.
  await openMenu('addpic');
  // Truth review (Dec 28): the logo picked has a real white background, so the trim the lesson names is there to see.
  await pick('choose', HARBOR_ART.logo.replace(/\.png$/, '-white.png'), false, () => stillFor(p, p.locator('#oot-media .med2-frame'), 150, 15000), 'picked');
  await p.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  // The round cut-out is the app's own (silent: no note, no shape buttons); Undo round cut-out is under Change photo.
  const frame = p.locator('#oot-media .med2-frame'), change = p.locator('#oot-media .med2-change'), zoomRow = p.locator('#oot-media .med2-zoomrow');
  const zoomEnds = p.locator('#oot-media .med2-ends').first();
  const ringZoom = async () => { const [a, e] = [await zoomRow.boundingBox(), await zoomEnds.boundingBox()]; const x = Math.min(a.x, e.x), y = Math.min(a.y, e.y); await p.evaluate((r) => window.__spot(r), { x, y, width: Math.max(a.x + a.width, e.x + e.width) - x, height: Math.max(a.y + a.height, e.y + e.height) - y }); R.commit(true); };
  assert.equal(flat(await change.innerText()), 'Change photo');
  assert.equal(await p.getAttribute('#oot-media .med2-m-uncut', 'data-cut'), '1', 'the round logo is cut out round');
  await stillFor(p, frame);
  if (!RECORD) await holdDimProof(p, '#oot-media .med2-frame', 'Choose from phone', 'TUT-LOOK');
  // Request 480 (Dec 27 review S6/T4): Undo round cut-out is no longer ringed in Change photo's menu without a tap
  // (HARD RULE 1, a promise the lesson didn't keep); the logo stays round and the lesson goes on to the preview.
  // Size on Home is the Zoom slider now: dragged down while "slide Zoom down" is said (a finger on a phone; the mouse
  // here), with the ring kept and the finger dot following (gesture()).
  R.say(pat, 'size');
  const slider = p.locator('#oot-media .med-zoom');
  // Timing review (58.5 s, 98 s): the ring cut through "Smaller / Bigger" under the slider, the words that explain it;
  // the slider and its end labels are ringed together.
  // Review Dec 28: the logo is lit with Zoom through the slide (one ring round the preview and the slider).
  if (RECORD) { const [fa, za, ze] = [await frame.boundingBox(), await zoomRow.boundingBox(), await zoomEnds.boundingBox()]; const x = Math.min(fa.x, za.x, ze.x) - 4, y = Math.min(fa.y, za.y, ze.y) - 4;   // review Dec 28: a few px more room
    await p.evaluate((r) => window.__spot(r), { x, y, width: Math.max(fa.x + fa.width, za.x + za.width, ze.x + ze.width) + 4 - x, height: Math.max(fa.y + fa.height, za.y + za.height, ze.y + ze.height) + 4 - y }); R.commit(true); }
  const b = await slider.boundingBox(), at = (v) => b.x + 10 + (b.width - 20) * v / 1000;
  // Review Dec 28 (both reviewers): at 0.7 of the panel the logo's foot was still cut off, in the preview and on Home.
  // The size is worked out from the panel: Home sets a round logo's centre at 54 % of the panel's height
  // (_ootLogoPlaceDefault, y 0.54), so its whole rim shows, with 5 % of the height to spare, at s ≤ 2 (0.46 − 0.05) H / W.
  const pf = await frame.boundingBox();
  const sFit = Math.min(0.7, 2 * (0.46 - 0.05) * pf.height / pf.width);
  const v0 = Number(await slider.inputValue()), target = Math.round(1000 * Math.log(sFit / 0.25) / Math.log(2.5 / 0.25));
  console.log('[TUT-LOOK zoom] preview', Math.round(pf.width) + '×' + Math.round(pf.height), 'size', sFit.toFixed(3), 'slider', target);
  assert.ok(v0 > target + 60, 'the logo starts bigger than 0.7 of the panel: ' + v0);
  await RR.untilWord(pat, 'size', ' Zoom');   // review Dec 28: the slide starts once "slide Zoom" is being said
  const y0 = b.y + b.height / 2, x0 = at(v0);
  await p.mouse.move(x0, y0);
  if (RECORD) await gesture(p, true);
  await p.mouse.down();
  for (let k = 1; k <= 16; k++) { await p.mouse.move(x0 + (at(target) - x0) * k / 16, y0); if (RECORD) await p.waitForTimeout(35); }
  await p.mouse.up();
  if (RECORD) { await gesture(p, false); await R.until(1, 0); await R.unspot(pat); }
  const size = Number(await slider.inputValue()); savedZoom = size;
  assert.ok(Math.abs(size - target) < 40, 'dragged to the size that shows the whole rim: ' + size + ' (aimed at ' + target + ')');
  await P.settle(pat);
  // Review Dec 28 (third): "Your logo will look like this on Home" is said once the logo is whole.
  R.say(pat, 'preview');
  await RR.along(pat, 'preview', [[frame, 'This']], 400, true);   // review Dec 28 (sixth): two lines, one ring
  R.say(pat, 'blurry');
  await RR.along(pat, 'blurry', [[frame, 'logo']]);
  await P.settle(pat);
  // Timing review (Dec 27): "trimmed it to a circle" was said while the logo filled the preview, cut off top and bottom,
  // so no circle showed. It's said once Zoom has shrunk it, with the whole circle in the frame.
  // Review Dec 28 (fourth): the white-background line is cut (the white was never shown).
  // Review Dec 28 (third): the undo and redo of the round cut-out are cut (nobody needs it to add a logo).
  R.say(pat, 'save');   // review Dec 14: Save itself is ringed while "tap Save" is said
  await savedTap('logosaved', /^Band logo saved$/, '#oot-band-logo', logoRing);
  // Review Dec 28 (LOGO-RIM): the saved logo's edge isn't clipped on Home: the whole picture sits inside the hero, above
  // the shortcut cards, with 2 px to spare (read-only).
  // The rim's top, foot, left and right (3 px in from the picture's box) are each inside the hero's clip and on top,
  // not under the shortcut cards (the gold ring and dim, drawn by the test, are looked through).
  { const r = await p.evaluate(() => { const im = document.querySelector('#sc-home #oot-band-logo'), h = document.querySelector('#sc-home #oot-home-logo');
      const a = im.getBoundingClientRect(), hb = h.getBoundingClientRect(), cx = (a.left + a.right) / 2, cy = (a.top + a.bottom) / 2;
      const pts = { top: [cx, a.top + 3], foot: [cx, a.bottom - 3], left: [a.left + 3, cy], right: [a.right - 3, cy] }, bad = [];
      for (const [k, [x, y]] of Object.entries(pts)) {
        const inClip = x >= hb.left && x <= hb.right && y >= hb.top && y <= hb.bottom;
        // A see-through layout box over it (the header row holding ⋮ and the You chip) hides nothing; anything painted does.
        const clear = (e) => { if (e === im || e.tagName === 'IMG' || e.childElementCount === 0 && (e.textContent || '').trim()) return false; const cs = getComputedStyle(e); return cs.backgroundImage === 'none' && /rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) && cs.borderTopWidth === '0px' && cs.boxShadow === 'none'; };
        const hit = document.elementsFromPoint(x, y).find((e) => !(e.id || '').startsWith('__') && !clear(e));
        if (!inClip || hit !== im) bad.push(k + (inClip ? ' under ' + (hit ? hit.tagName + '#' + hit.id + '.' + hit.className + ' in ' + (hit.parentElement && (hit.parentElement.id || hit.parentElement.className)) + ' ' + JSON.stringify(hit.getBoundingClientRect()) : 'nothing') : ' outside the hero'));
      }
      return { bad, img: [a.top, a.bottom].map(Math.round), hero: [hb.top, hb.bottom].map(Math.round) }; });
    console.log('[TUT-LOOK rim]', JSON.stringify(r));
    assert.deepEqual(r.bad, [], 'LOGO-RIM: the saved logo shows whole on Home: ' + JSON.stringify(r)); }
  await p.waitForSelector('#oot-media', { state: 'detached' });
  await p.waitForSelector('#oot-band-logo');
  assert.equal(await p.locator('#oot-home-logo .oot-logo-add').count(), 0, 'the Add button is gone once the logo is saved');
  R.say(pat, 'logohome');
  // TAKE-QA (Dec 28): the logo sits 15 px lower than its holder (#oot-home-logo), so a ring on the holder cut off the
  // logo's foot (D) and a ring on the logo alone crossed "You: Pat Rivera" (A). The ring goes round both (logoRing; the
  // saved line before rings it too, check R).
  if (RECORD) { await logoRing(); await R.until(1, 0); await p.waitForTimeout(400); await R.unspot(pat); }
  await P.settle(pat);

  // ── The band photo, added the same way. It opens whole (PHOTO-ZOOM-FROM-WHOLE). ──
  R.say(pat, 'addphoto');
  // Take of Dec 28 (rule 14: 3.6 s without words before "Tap Add photo."): the sheet is up well inside 1.2 s.
  R.afterNextTap(() => p.waitForTimeout(RECORD ? 1200 : 0));
  await P.tap(pat, addPhoto, 'Add a band photo', '#oot-home-photo .oot-home-photo-add b');
  await p.waitForSelector('#oot-media[data-slot="home"]');
  await addPic.waitFor({ state: 'visible' });
  // Timing review (Dec 27): Choose from phone was ringed through "A sharp, well-lit photo…", before its words. The tip
  // has its own line, said before the menu opens (nothing is said over an open menu, HARD RULE 1), with nothing ringed;
  // the tap's line rings Choose from phone as it starts.
  // Review Dec 28 (sixth, 0:58): the tip played over an empty frame; it's said over the whole photo instead.
  await openMenu('addpic3');
  // The bandleader (Dec 28, BARS): a photo already Home's photo shape (1.08 : 1 at this phone size, the same fictional
  // band scene trimmed top and bottom, no face cut), so it fills the frame edge to edge from the moment it opens.
  await pick('choose3', HOME_PHOTO, false, () => stillFor(p, p.locator('#oot-media .med2-frame'), 150, 15000), 'picked3');   // SHORTCUT: fileChooser.setFiles
  await p.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });
  await stillFor(p, frame);
  assert.equal(await slider.inputValue(), '0', 'the whole photo: the smallest zoom');
  // It fills the frame at the whole photo, so the app offers a close-up, not "Slide Zoom to fill" (check P).
  assert.equal(flat(await p.innerText('#oot-media .med2-hint')), 'Slide Zoom for a close-up');
  console.log('[TUT-BANDLOOK frame]', JSON.stringify(await p.evaluate(() => { const r = document.querySelector('#oot-media .med2-frame').getBoundingClientRect(); return { w: r.width, h: r.height, a: +(r.width / r.height).toFixed(3) }; })));
  R.say(pat, 'whole');
  await RR.along(pat, 'whole', [[frame, 'whole photo']], 400, true);   // review Dec 28 (fourth): kept up into the Save line
  if (RECORD) await p.waitForTimeout(350);   // take of Dec 28: its caption was up 1.40 s (1.5 s at least); the ring stays up   // review Dec 28 (third): the Close-up half wasn't shown, so it's dropped
  R.say(pat, 'photosave');
  await savedTap('photosaved', /^Band photo saved/, '#oot-home-photo img.oot-home-photo-img', photoRing);
  await p.waitForSelector('#oot-media', { state: 'detached' });
  await p.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  assert.equal(await p.locator('#oot-home-photo .oot-home-photo-add').count(), 0, 'the Add button is gone once the photo is saved');
  // Review Dec 28: the green note goes before the whole band photo is ringed.
  await toastsGone(p);
  R.say(pat, 'photohome');
  await P.show(pat, p.locator('#oot-home-photo'));
  await P.settle(pat);
  R.say(pat, 'changewho');   // review Dec 28: who can change them, then the three dots
  // Review Dec 28 (third, 2:09): Pat's Owner pill, then the logo and the photo, each ringed as it's named.
  { const ownerPill = p.locator('#oot-band-bar .bb-role');
    assert.equal(flat(await ownerPill.innerText()), 'Owner', 'Pat is an owner');
    await RR.along(pat, 'changewho', [[ownerPill, 'owners'], [logoRing, 'logo'], [p.locator('#sc-home #oot-home-photo'), 'photo']]); }

  // ── Changing them later: Home ⋮, each row named and ringed (no change made: naming them reads better). ──
  R.say(pat, 'changedots');
  // Timing review (Dec 27, 119.0 s): the menu showed a frame with its header empty before the GigLine logo drew in.
  // Cut from the ⋮ press to the menu with its pictures loaded.
  { const hm = { g };
    trimNextTap(R, pat, hm, async () => { await p.locator('#home-menu-popup .hm-change-logo').waitFor({ state: 'visible', timeout: 10000 }); await imagesReady(p); await stillFor(p, p.locator('#home-menu-popup'), 150, 10000); });
    await P.quick(pat, p.locator('#home-menu-btn'));
    g = hm.g; }
  const chLogo = p.locator('#home-menu-popup .hm-change-logo');
  await chLogo.waitFor({ state: 'visible', timeout: 10000 });
  // HARD RULE (the bandleader, request 317): the open menu is seen while the menu line is said; nothing is ringed.
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  // Request 480 (T4): only the item tapped is named and ringed (no "Change band photo works the same way").
  // Review Dec 28 (141.1 s): the menu is left up about 2 s (the trim's 0.9 s and this) before Change logo is ringed.
  if (RECORD) await p.waitForTimeout(1200);
  R.say(pat, 'changelogo');
  assert.ok(await inView(chLogo), 'Change logo is in view before its ring');
  // The dim is held from the tap, through the logo sheet's opening, until the next line rings the logo.
  if (!RECORD) await holdDimPrep(p, chLogo);
  await holdDim(p, '#oot-media .med2-frame', '#oot-media');
  // Timing review (Dec 27): a bright Home showed for 0.1 s between the menu and the logo sheet. Cut from the tap to the
  // sheet with its logo in.
  const hc = { g };
  // Timing review (123.8 s): the sheet's first frames had Zoom at its smallest before the saved size came in; the cut
  // now waits for Zoom at the logo's saved size.
  trimNextTap(R, pat, hc, async () => { await p.waitForSelector('#oot-media[data-slot="logo"][data-ready]:not([data-loading]) .med-stage', { state: 'visible', timeout: 15000 }); await p.waitForFunction((v) => { const z = document.querySelector('#oot-media .med-zoom'); return !!z && Math.abs(Number(z.value) - v) < 40; }, savedZoom, { timeout: 15000 }); await stillFor(p, p.locator('#oot-media .med2-frame'), 300, 15000); });
  // MEDIA-OPEN-FULL (take-4 frame review): the sheet is never seen without its logo, and opens at its full height.
  if (!RECORD) await sheetFrames(p);
  await P.tap(pat, chLogo, 'Change logo', chLogo.locator('.songs-sheet-btn-label'));
  g = hc.g;
  await p.waitForSelector('#oot-media[data-slot="logo"][data-ready]:not([data-loading]) .med-stage', { state: 'visible', timeout: 15000 });
  if (!RECORD) {
    await p.waitForTimeout(500);
    const log = await sheetFramesStop(p), up = log.filter((f) => f.shown);
    console.log('[TUT-LOOK MEDIA-OPEN-FULL frames]', log.length, 'shown', up.length, JSON.stringify(up.slice(0, 3)));
    assert.ok(up.length > 3, 'MEDIA-OPEN-FULL: the sheet was seen opening');
    up.forEach((f, i) => assert.ok(f.stage, `MEDIA-OPEN-FULL: shown frame ${i} has no logo in the sheet: ${JSON.stringify(up.slice(Math.max(0, i - 2), i + 2))}`));
    assert.ok(Math.abs(up[up.length - 1].h - up[0].h) <= 40, `MEDIA-OPEN-FULL: the sheet opens at its full height (first ${up[0].h} px, last ${up[up.length - 1].h} px)`);
  }
  if (!RECORD) await holdDimProof(p, '#oot-media .med2-frame', 'Change logo', 'TUT-LOOK');
  // The whole sheet fits the phone: the logo, Zoom, and Change photo · Save, nothing to scroll.
  assert.ok(await p.locator('#oot-media .med2-main').evaluate((m) => m.scrollHeight <= m.clientHeight + 1), 'the sheet fits the screen');   // read-only
  assert.ok(await inView(frame) && await inView(change), 'the logo and Change photo are in view');
  await stillFor(p, frame);
  R.say(pat, 'changephoto');
  // Review Dec 28: Zoom resizes it, Change photo swaps it; each ringed as it's named.
  // Review Dec 28 (third): a change needs Save, so Save is ringed as it's named. Nothing is touched here: the X closes
  // with nothing changed (the app's coming "Discard changes?" only asks after a change).
  await RR.along(pat, 'changephoto', [[[zoomRow, zoomEnds], 'Slide Zoom'], [change, 'Change photo'], [p.locator('#oot-media .med-save'), 'Save']]);   // review Dec 28 (fifth): Save is ringed on "Then tap Save", grey as it is (nothing is named under another button's ring)
  const medX = p.locator('#oot-media .med-close');
  R.say(pat, 'closelogo');
  R.earlyNextTap(0.1);   // review Dec 28: the X landed 0.22 s late
  await xStill(p, medX, () => P.tap(pat, medX, null), { record: RECORD, tag: 'TUT-LOOK' });
  await p.waitForSelector('#oot-media', { state: 'detached', timeout: 10000 });
  // Request 480 (S5, 2:22): closing the sheet puts Home's menu back (CLOSE-BACK-ALL); it is closed too, on its own line,
  // so the lesson ends on a clean Home.
  const menuBack = p.locator('#home-menu-popup[data-oot-returned]');
  await menuBack.waitFor({ state: 'visible', timeout: 5000 });
  // Review Dec 28 (2:24): the photo is changed from the menu's Change band photo. HARD RULE 1: the menu's options are not
  // listed or ringed; the one item tapped is named and ringed by its tap, and its sheet shows Change photo for the photo.
  R.say(pat, 'menuphoto');
  { const chPhoto = p.locator('#home-menu-popup .hm-change-photo');
    assert.ok(await inView(chPhoto), 'Change band photo is in view before its ring');
    const hp = { g };
    trimNextTap(R, pat, hp, async () => { await p.waitForSelector('#oot-media[data-slot="home"][data-ready]:not([data-loading]) .med-stage', { state: 'visible', timeout: 15000 }); await imagesReady(p); await stillFor(p, p.locator('#oot-media .med2-frame'), 300, 15000); });
    await P.tap(pat, chPhoto, 'Change band photo', chPhoto.locator('.songs-sheet-btn-label'));
    g = hp.g; }
  await p.waitForSelector('#oot-media[data-slot="home"][data-ready]:not([data-loading]) .med-stage', { state: 'visible', timeout: 15000 });
  assert.ok(await inView(change), 'the photo sheet shows Change photo');
  R.say(pat, 'photosheet');
  await RR.along(pat, 'photosheet', [[change, 'Change photo'], [p.locator('#oot-media .med-save'), 'Save']]);   // review Dec 28 (fifth)
  // Review Dec 28 (second): the sheet is closed, then the menu it came back to, and the finished Home is said.
  R.say(pat, 'closephoto');
  await xStill(p, medX, () => P.tap(pat, medX, null), { record: RECORD, tag: 'TUT-LOOK' });
  await p.waitForSelector('#oot-media', { state: 'detached', timeout: 10000 });
  await menuBack.waitFor({ state: 'visible', timeout: 5000 });
  R.say(pat, 'menuclose');
  R.earlyNextTap(0.06);
  await P.tap(pat, p.locator('#home-menu-popup .songs-sheet-x'), null);
  await p.locator('#home-menu-popup').waitFor({ state: 'detached', timeout: 10000 });
  R.say(pat, 'everyone');   // review Dec 28 (third, 2:48): the logo, then the photo, on the payoff line
  await RR.along(pat, 'everyone', [[logoRing, 'logo'], [p.locator('#sc-home #oot-home-photo'), 'photo']]);
  // Request 480 (F9): the lesson no longer ends on Sam's phone. Band-look comes before Invite your musicians in Help, where
  // the band is still just Pat ("It's just you so far"), so the band's members aren't shown here.
  // Review Dec 28 (third, option a): the payoff holds on a clear Home for 2 s, then the film cuts to Help & tutorials,
  // and the Up next card sits over that instead of the logo and photo.
  // The finished Home is on screen through the whole payoff line (about 4 s), then 1.2 s more with nothing ringed; with the
  // cut's own lead-in, the quiet across it stays under rule 14's 3.5 s (2 s here made 3.9 s).
  await R.until(1, 0); await R.unspot(pat);
  await P.hold(pat, 1200);
  R.seg.end(g, pat);
  // Off camera, between the two pieces: Help & tutorials, where the next lesson is listed. Not Mates: this band already
  // has members (they joined off camera for the test), and the next lesson starts from a band of one.
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup .hm-help').click();
  await p.waitForSelector('#oot-help .hlp-overview', { state: 'visible' });
  await imagesReady(p);
  if (RECORD) await p.waitForTimeout(1300);   // the end marker clears (kit: 1.25 s)
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 800);   // take of Dec 28: 4.3 s of quiet across the cut with 1.2 s here (rule 14: 3.5 s at most)
  R.say(pat, 'next');   // TUT-RECUT: every video leads to the next lesson in Help
  await P.settle(pat);
  await P.hold(pat, 300);   // TAKE-QA E: 3.07 s after the last word was over the 3 s limit
  R.seg.end(g, pat);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  R.allQuotedChecked();
  console.log('[TUT-LOOK taps]', JSON.stringify(P.taps()));

  // What it left behind: a round logo at the dragged size, the whole band photo.
  const br = (await listDocs(testEnv, `bands/${B}/branding`)).current || {};
  assert.ok(br.logo && br.logo.assetId && br.homePhoto && br.homePhoto.assetId, 'logo and photo saved');
  assert.equal(br.homePhoto.fit, true, 'saved as Show the whole photo');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-LOOK cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs)));
});
