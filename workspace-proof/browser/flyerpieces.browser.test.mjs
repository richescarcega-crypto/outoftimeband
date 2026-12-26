// Browser story FB1 (FLYER-B, option B approved Dec 22): the poster-first flyer editor with movable pieces.
//
// Jordan leads "The Velvet Lanterns" (fictional, made from the sign-up screen) and invites Sam. Jordan adds the band's
// logo and band photo from Home, books "Harvest Night" at Copper Kettle Hall, then: Make flyer → the poster fills the
// screen (Size ▾ · Undo · ⋮ · × on it; Photo · hint · one gold Save at the foot) → Size ▾ → Post → taps the logo (handles,
// A− A+ Reset next to it) → drags it (a "was here" outline while dragging) → A+ makes it bigger → Undo and A+ again →
// Size ▾ → Story: the logo is in Story's own spot → drags it over the people in the photo: "The logo may cover someone"
// → Fix it puts it in a free corner → pinches it smaller with two fingers → ⋮ → Put pieces back and Undo → Save.
// He closes the flyer, opens it again and finds both sizes as he left them. Sam, on his own phone, opens the gig's
// flyer and sees the saved poster: the image the band gets, with the logo in the corner.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the emulator build stands in for staging, and the phones are emulated;
//   - the invitation link is handed from Jordan's phone to Sam's by the test (a person would text it);
//   - the logo and band photo files are handed to the app's own file picker with setInputFiles (the phone's photo
//     library can't be driven);
//   - a mouse drag stands in for a finger drag; the two-finger pinch is sent as raw touch points through the browser's
//     input channel (CDP Input.dispatchTouchEvent) because Playwright has no two-finger gesture;
//   - checks only (no action): the saved flyer document is read from the emulator (listDocs), and Sam's saved image is
//     sampled for colour with page.evaluate to confirm the logo is drawn in the corner. The light-mode picture of Layouts
//     flips body.light with page.evaluate (a picture only; nothing is asserted from it). Nothing is seeded, no sign-in
//     or config is injected, and no app function is called through page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, homeMenuImage, flyerSize, flyerOption } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'The Velvet Lanterns';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const OUT = process.env.OOT_FB_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-fb-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const shot = async (page, name) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
/** Where each piece is on the page now ({ logo: [x, y, w, h] } in the poster's own pixels), as the editor marks it. */
const pieces = async (page) => JSON.parse((await page.getAttribute('#oot-flyer .fly-canvas', 'data-pieces')) || '{}');
const logoNow = async (page) => (await pieces(page)).logo;
/** Waits until the logo's box changes from `was` (the poster redraws on the next frame). */
async function logoChanged(page, was) {
  await page.waitForFunction((w) => { const p = JSON.parse(document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-pieces') || '{}'); return p.logo && JSON.stringify(p.logo) !== JSON.stringify(w); }, was, { timeout: 10000 });
  return logoNow(page);
}
const centre = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];
async function upload(page, file) {
  await page.setInputFiles('#oot-media .med-file', path.join(FIX, file));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
}
/** A drag on the poster from a piece's centre by (dx, dy) screen pixels, in small steps like a finger. */
async function dragPiece(page, piece, dx, dy, mid) {
  const r = await page.locator(`#oot-flyer .fly-piece[data-piece="${piece}"]`).boundingBox();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 6 });
  if (mid) await mid();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}
async function openFlyer(page, d) {
  await J.openGig(page, { months: monthsFrom(d), day: d.getDate() });
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer .fly-canvas[data-pieces], #oot-flyer[data-view="saved"] .fly-saved-img', { timeout: 20000 });
}

test('FB1 poster-first flyer: Size ▾, select and drag the logo, A+, per-size placement, Fix it, pinch, Undo; saved, reopened, and seen by a bandmate', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const jordan = await J.phone('FB-jordan', [], null, CTX), sam = await J.phone('FB-sam', [], null, CTX);
  const page = jordan.page, sp = sam.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); sp.on('pageerror', (e) => errors.push('sam: ' + String(e)));

  // ── Jordan starts the band from the sign-up screen, invites Sam, and adds the logo and band photo from Home. ──
  await J.startBand(jordan, 'Jordan Vale', 'jordan@example.test', BAND);
  const link = await J.inviteLink(page);
  await J.join(sam, link, 'Sam Ortiz', 'sam@example.test', BAND);
  await J.openTab(page, 'home', '#oot-home-photo');
  await homeMenuImage(page, 'logo'); await upload(page, 'round-logo-white-bg.jpg');
  await waitForToast(page, (t) => t.text.startsWith('Band logo saved'), 15000);
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  if (await page.locator('#oot-home-photo .oot-home-photo-add').count()) await page.click('#oot-home-photo .oot-home-photo-add'); else await homeMenuImage(page, 'home');
  await page.waitForSelector('#oot-media[data-slot="home"]'); await upload(page, 'flyer-stage-crowd-busy.jpg');
  await waitForToast(page, (t) => t.text.startsWith('Band photo saved'), 15000);
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  const g = plus(6);
  await J.addGig(page, { months: monthsFrom(g), day: g.getDate(), name: 'Harvest Night', venue: 'Copper Kettle Hall', street: '12 Main St', city: 'Springfield', settime: '8:00' });

  // ── 1. Gig → Make flyer: the poster fills the screen, the tools float on it, one gold Save at the foot. ──
  await openFlyer(page, g);
  assert.equal(await page.getAttribute('#oot-flyer', 'data-view'), 'edit');
  assert.equal(await page.getAttribute('#oot-flyer .fly-canvas', 'data-design'), 'band-photo', 'the band photo with the gig on it');
  const cv = await page.locator('#oot-flyer .fly-canvas').boundingBox();
  assert.ok(cv.width >= 389 && cv.x <= 0.5, 'Story fills the phone edge to edge: ' + JSON.stringify(cv));
  assert.equal(flat(await page.innerText('#oot-flyer .fly-size')), 'Story');
  assert.equal(flat(await page.innerText('#oot-flyer .fly-edit-status')), 'Not saved yet');
  assert.equal(flat(await page.innerText('#oot-flyer .fly-hint')), 'Tap a piece to move it · pinch to resize');
  assert.equal(await page.locator('#oot-flyer button.oot-btn-primary').count(), 1, 'one gold button: Save');
  assert.equal(flat(await page.innerText('#oot-flyer .fly-save')), 'Save');
  assert.equal(await page.isDisabled('#oot-flyer .fly-undo'), true, 'nothing to undo yet');
  for (const b of await page.$$('#oot-flyer .fly-fbtn, #oot-flyer .fly-photo, #oot-flyer .fly-save')) { const r = await b.boundingBox(); assert.ok(r.width >= 44 && r.height >= 44, 'touch area ≥ 44px'); }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, 'nothing wider than the phone');
  const p0 = await pieces(page);
  assert.deepEqual(Object.keys(p0).sort(), ['details', 'logo', 'name'], 'the logo, band name and gig details are pieces');
  const storyLogo0 = p0.logo;
  await shot(page, 'fb1-a-story');

  // ⋮ → Flyer options: the app's standard ⋮ sheet with every other tool.
  await page.click('#oot-flyer .fly-more');
  await page.waitForSelector('.oot-action-backdrop .cal-ev-menu[data-for="flyer-editor"]');
  assert.deepEqual(await page.$$eval('.cal-ev-menu[data-for="flyer-editor"] .songs-sheet-btn-label', (l) => l.map((x) => x.textContent)), ['Change photo', 'Change the look', 'Edit words', 'Special message', 'Layouts', 'Use a finished poster', 'Send feedback']);
  assert.equal(flat(await page.innerText('.cal-ev-menu[data-for="flyer-editor"] .fly-opt-message .songs-sheet-btn-val')), 'Off');
  await shot(page, 'fb1-b-options');

  // ⋮ → Layouts (FLYER-B-LAYOUTS): only layouts that fit this flyer, each drawn as a small poster; over a band photo
  // nothing big goes across the middle. Logo in the corner moves the logo to the quieter top corner, under the Story's top
  // bar; Undo puts it back.
  await page.click('.cal-ev-menu[data-for="flyer-editor"] .fly-opt-layouts');
  await page.waitForSelector('#oot-flyer-layouts .fly-layout[data-drawn="1"]');
  assert.deepEqual(await page.$$eval('#oot-flyer-layouts .fly-layout', (b) => b.map((x) => [x.dataset.layout, x.getAttribute('aria-pressed')])),
    [['standard', 'true'], ['corner', 'false']], 'a band photo already keeps everything at the foot, so that is not offered twice');
  assert.equal(await page.$$eval('#oot-flyer-layouts .fly-layout', (b) => b.every((x) => x.dataset.drawn === '1')), true, 'every layout is drawn');
  await shot(page, 'fb1-b2-layouts');
  await page.evaluate(() => document.body.classList.add('light')); await shot(page, 'fb1-b2-layouts-light'); await page.evaluate(() => document.body.classList.remove('light'));   // picture only
  let m1 = await page.evaluate(() => window.__toasts.length);
  await page.click('#oot-flyer-layouts .fly-layout[data-layout="corner"]');
  await page.waitForFunction((n) => window.__toasts.slice(n).some((t) => t.text === 'Layout: Logo in the corner — drag any piece to fine-tune'), m1);
  await page.waitForFunction((was) => { const p = JSON.parse(document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-pieces') || '{}'); return p.logo && p.logo[1] !== was; }, storyLogo0[1]);
  const corner = await logoNow(page);
  assert.ok((corner[0] <= 70 || corner[0] + corner[2] >= 1010) && corner[1] >= 245 && corner[1] <= 300 && corner[2] <= 1080 * 0.25, 'logo in the quieter top corner, under the top bar: ' + corner);
  assert.deepEqual((await pieces(page)).details, p0.details, 'the details stay where they were');
  await page.waitForTimeout(900);   // the "may cover someone" check runs 350 ms after a change
  assert.equal(await page.isHidden('#oot-flyer .fly-face'), true, 'no "move it to the corner?" for a logo already in the corner');
  await shot(page, 'fb1-b3-corner');
  await page.click('#oot-flyer .fly-undo');
  await page.waitForFunction((was) => { const p = JSON.parse(document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-pieces') || '{}'); return p.logo && p.logo[1] === was; }, storyLogo0[1]);
  assert.deepEqual(await pieces(page), p0, 'Undo puts the layout back');

  // ── 2. Size ▾ → Post. ──
  await flyerSize(page, 'feed');
  assert.equal(flat(await page.innerText('#oot-flyer .fly-size')), 'Post');
  const post0 = await logoNow(page);

  // ── 3. Tap the logo: selected, with handles and A− A+ Reset beside it. Then drag it up and left. ──
  await page.locator('#oot-flyer .fly-piece[data-piece="logo"]').click();
  await page.waitForSelector('#oot-flyer .fly-piece[data-piece="logo"][aria-pressed="true"]');
  assert.equal(await page.locator('#oot-flyer .fly-piece-on .fly-hdl').count(), 4, 'four handles');
  assert.deepEqual(await page.$$eval('#oot-flyer .fly-pbar button', (b) => b.map((x) => x.textContent)), ['A−', 'A+', 'Reset']);
  assert.equal(flat(await page.innerText('#oot-flyer .fly-hint')), 'Logo selected · drag it, or pinch to resize');
  for (const b of await page.$$('#oot-flyer .fly-pbar button')) { const r = await b.boundingBox(); assert.ok(r.height >= 44, 'A− A+ Reset ≥ 44px'); }
  const scale = 1080 / cv.width;   // the poster's pixels per screen pixel
  let sawGhost = false;
  await dragPiece(page, 'logo', -90, -120, async () => { sawGhost = await page.locator('#oot-flyer .fly-ghost', { hasText: 'was here' }).count() === 1; await shot(page, 'fb1-c-dragging'); });
  assert.ok(sawGhost, '"was here" shows where the logo was while it moves');
  const post1 = await logoChanged(page, post0);
  const [cx0, cy0] = centre(post0), [cx1, cy1] = centre(post1);
  assert.ok(Math.abs((cx1 - cx0) / scale + 90) < 12 && Math.abs((cy1 - cy0) / scale + 120) < 12, 'the logo followed the finger: ' + JSON.stringify([post0, post1]));
  assert.equal(await page.locator('#oot-flyer .fly-ghost').count(), 0, 'the outline goes when the finger lifts');
  assert.equal(await page.isDisabled('#oot-flyer .fly-undo'), false);
  assert.equal(flat(await page.innerText('#oot-flyer .fly-edit-status')), 'Not saved yet');

  // ── 4. A+ makes it bigger, about its centre; Undo takes that back; A+ again. ──
  await page.click('#oot-flyer .fly-pbar .fly-pa-bigger');
  const post2 = await logoChanged(page, post1);
  assert.ok(Math.abs(post2[2] / post1[2] - 1.15) < 0.03, 'A+ is 15% bigger: ' + post1[2] + ' → ' + post2[2]);
  assert.ok(Math.abs(centre(post2)[0] - cx1) < 3 && Math.abs(centre(post2)[1] - cy1) < 3, 'it grows in place');
  await page.click('#oot-flyer .fly-undo');
  assert.deepEqual(await logoChanged(page, post2), post1, 'Undo takes back A+');
  await page.click('#oot-flyer .fly-pbar .fly-pa-bigger');
  const postFinal = await logoChanged(page, post1);
  assert.deepEqual(postFinal, post2);
  await shot(page, 'fb1-d-post-moved');

  // ── 5. Size ▾ → Story: Story keeps its own placement (the logo is where Story put it). ──
  await flyerSize(page, 'phone');
  assert.deepEqual(await logoNow(page), storyLogo0, 'moving the logo on Post leaves Story alone');
  await flyerSize(page, 'feed');
  assert.deepEqual(await logoNow(page), postFinal, 'and Post still has its move');
  await flyerSize(page, 'phone');

  // ── "The logo may cover someone": dragged up over the people in the photo; Fix it moves it to a free corner. ──
  const sl = storyLogo0, H = 1920 / scale;
  await dragPiece(page, 'logo', -25, -(centre(sl)[1] / scale - 0.3 * H));   // over the edge of a face in the photo
  const over = await logoChanged(page, storyLogo0);
  assert.ok(centre(over)[1] < 0.4 * 1920, 'the logo is up among the people: ' + JSON.stringify(over));
  await page.waitForSelector('#oot-flyer .fly-face:not([hidden])', { timeout: 10000 });
  assert.equal(flat(await page.innerText('#oot-flyer .fly-face')), 'The logo may cover someone. Move it to the corner? Fix it Keep it here');
  await shot(page, 'fb1-e-may-cover');
  await page.click('#oot-flyer .fly-face-fix');
  const fixed = await logoChanged(page, over);
  await waitForToast(page, (t) => t.text === 'Logo moved to the corner — Undo puts it back');
  const others = await pieces(page);
  const nearCorner = (fixed[0] < 120 || fixed[0] + fixed[2] > 1080 - 120) && (fixed[1] < 0.2 * 1920 || fixed[1] + fixed[3] > 1920 - 120);
  assert.ok(fixed[1] >= 0.12 * 1920 - 1, 'below the Story\'s top band (Instagram\'s buttons and the editor\'s own)');
  assert.ok(nearCorner, 'the logo sits in a corner: ' + JSON.stringify(fixed));
  for (const k of ['name', 'details']) { const o = others[k]; const ov = Math.max(0, Math.min(fixed[0] + fixed[2], o[0] + o[2]) - Math.max(fixed[0], o[0])) * Math.max(0, Math.min(fixed[1] + fixed[3], o[1] + o[3]) - Math.max(fixed[1], o[1])); assert.equal(ov, 0, 'a free corner, clear of the ' + k); }
  await page.waitForSelector('#oot-flyer .fly-face[hidden]', { state: 'attached', timeout: 10000 });
  await shot(page, 'fb1-f-fixed');

  // ── Pinch: two fingers on the selected logo make it smaller (raw touch points; see the shortcuts above). ──
  await page.locator('#oot-flyer .fly-piece[data-piece="logo"]').click();
  const lr = await page.locator('#oot-flyer .fly-piece[data-piece="logo"]').boundingBox();
  const cdp = await jordan.ctx.newCDPSession(page);
  const mx = lr.x + lr.width / 2, my = lr.y + lr.height / 2;
  const touch = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: mx - d, y: my, id: 1 }, { x: mx + d, y: my, id: 2 }] });
  await touch('touchStart', 40);
  for (const d of [36, 32, 28, 26]) await touch('touchMove', d);
  await touch('touchEnd', 0);
  const pinched = await logoChanged(page, fixed);
  assert.ok(pinched[2] < fixed[2] * 0.8, 'pinching in makes it smaller: ' + fixed[2] + ' → ' + pinched[2]);
  await page.click('#oot-flyer .fly-undo');
  assert.deepEqual(await logoChanged(page, pinched), fixed, 'Undo takes the pinch back');

  // ⋮ → Put pieces back puts Story's pieces where they started; Undo brings the fixed spot back.
  await flyerOption(page, 'fly-opt-reset');
  assert.deepEqual(await logoChanged(page, fixed), storyLogo0);
  await page.click('#oot-flyer .fly-undo');
  const storyFinal = await logoChanged(page, storyLogo0);
  assert.deepEqual(storyFinal, fixed);

  // ── 6. Save; close; open again: both sizes are as he left them. ──
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => t.text === 'Flyer saved');
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const doc = Object.entries(await listDocs(testEnv, `bands/${B}/flyers`)).find(([id]) => !id.includes('__v'))[1];
  assert.deepEqual(Object.keys(doc.pieces).sort(), ['feed', 'phone'], 'each size\'s placement is saved with the flyer');
  assert.deepEqual(Object.keys(doc.pieces.feed), ['logo']); assert.ok(Math.abs(doc.pieces.feed.logo.s - 1.15) < 0.001);
  assert.deepEqual(Object.keys(doc.pieces.phone), ['logo']); assert.equal(doc.pieces.phone.logo.s, 1);
  await page.click('#oot-flyer .fly-close');
  await page.waitForSelector('#oot-flyer', { state: 'detached' });
  await J.closeOverlays(page);
  await openFlyer(page, g);
  await page.click('#oot-flyer .oot-pop-kebab');
  await page.locator('.cal-ev-menu .fly-edit').click();
  await page.waitForSelector('#oot-flyer[data-view="edit"] .fly-canvas[data-pieces]');
  await page.waitForFunction((w) => document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-pieces').includes(JSON.stringify(w)), storyFinal, { timeout: 10000 });
  assert.deepEqual(await logoNow(page), storyFinal, 'Story reopens with the logo in the corner');
  assert.equal(flat(await page.innerText('#oot-flyer .fly-edit-status')), 'Editing version 1');
  await flyerSize(page, 'feed');
  assert.deepEqual(await logoNow(page), postFinal, 'Post reopens with its own move and size');
  await page.click('#oot-flyer .fly-close');
  await page.waitForSelector('#oot-flyer', { state: 'detached' });

  // ── 7. Sam, on his own phone, opens the gig's flyer: the saved poster, logo in the corner. ──
  await J.openGig(sp, { months: monthsFrom(g), day: g.getDate() });
  await sp.click('#r366-gig-flyer');
  await sp.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  assert.equal(await sp.getAttribute('#oot-flyer .fly-saved-img', 'src'), doc.export, 'Sam sees exactly the saved image');
  assert.equal(await sp.locator('#oot-flyer .fly-edit, #oot-flyer[data-view="edit"]').count(), 0, 'Sam views it; he can\'t change it');
  // Check only: the logo (a red disc) is drawn where Jordan put it on Story, and not where Story first put it.
  const red = (box) => sp.$eval('#oot-flyer .fly-saved-img', (img, b) => {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 1080, 1920);
    const d = x.getImageData(Math.round(b[0] + b[2] * 0.3), Math.round(b[1] + b[3] * 0.3), Math.round(b[2] * 0.4), Math.round(b[3] * 0.4)).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 90 && d[i + 2] < 90) n++;
    return n / (d.length / 4);
  }, box);
  assert.ok(await red(storyFinal) > 0.3, 'the logo is in the corner on Sam\'s phone');
  assert.ok(await red(storyLogo0) < 0.1, 'and no longer in its first spot');
  await shot(sp, 'fb1-g-sam-sees');
  assert.deepEqual(errors, []);
  await jordan.ctx.close(); await sam.ctx.close();
});
