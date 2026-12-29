// Browser tests: HOME-GAPS (Rich, Dec 8). On Home the stack is logo panel → the twin pills → band photo. Between them
// the page's blue showed as 8 px bands (about 21 px on Rich's Galaxy) while the screen-edge margins are a 2 px strip.
// Now the gaps above and below the pills are no wider than the side margin (+2 px), and the freed room goes to the
// two panels: the logo keeps its width and centre (the extra height split evenly above and below it), and the band
// photo shows at its true shape with nothing cut off its left and right edges.
//
// HOME-PILLS-FILL (Rich, Dec 8, later): the twin pills reach the same thin strip on the left and right (and are at most
// 6 px apart), and are slimmer: at most PILL_MAX px tall (the same with the two-line no-gig encouragement), never
// under 44 px, every line inside its pill at ≥ 10 px and whole or ellipsized. The height they free goes to the logo
// panel when the photo already shows whole (more of the logo, its width and centre unchanged), and to the photo when
// an announcement squeezes Home (HG1 step 5: under Rich's announcement the photo starts higher and shows more than HOME-GAPS left it,
// on his Galaxy and on Dana's iPhone).
//
// Checked in a private band (accounts version) at Galaxy (412 × 892) and iPhone (390 × 844 and Safari's 390 × 664)
// sizes, dark and light; with no logo, no photo and no events (both pills "nothing booked" / the no-gig
// encouragement), one pill filled, both filled; a photo framed on another phone (taller and shorter); and in the
// original app (r968) mode, which already had 2 px gaps. The staging build itself is checked in SB2.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright; accounts are made in the emulator;
//   - the bands are fictional ("OOT Staging Band", "Night Shift"); Out of Time's logo is offered through the band ID
//     injected with an init script (as the staging build does with staging/oot-band.json);
//   - light mode is set through the app's saved preference before load;
//   - image files are handed to the picker with setInputFiles;
//   - the "before" numbers HG1 step 5 compares with were measured on the HOME-GAPS build (commit 170b361) with
//     browser/home-gaps-shots.mjs, the same band, photo and screen;
//   - the measurements (boxes, natural sizes, object-fit, the logo's CSS variables) are read with page.evaluate
//     (browser/home-geometry.mjs).
//
// Screenshots: OOT_WRITE_GAPS_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/homegaps/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, newMusicianPage, openApp } from './app-page.mjs';
import { homeMenuImage, journeys, supportBandId, mediaMenuItem, mediaPick, mediaFill } from './journeys.mjs';
import { homeGeometry } from './home-geometry.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const phoneCtx = (width, height, scale) => ({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
const GALAXY = phoneCtx(412, 892, 2.625), IPHONE = phoneCtx(390, 844, 3), IPHONE_SAFARI = phoneCtx(390, 664, 3);
const PILL_MAX = 79, PILL_MAX_EMPTY = 79, PILL_REF = 86;   // px (Galaxy and iPhone widths): 66 from HOME-PILLS-FILL until HOME-PILL-TITLES (request 492) made the title the biggest line; PILL_REF: before both
const OUT = process.env.OOT_WRITE_GAPS_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'homegaps') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-homegaps-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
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

const light = (s) => s.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
const shot = async (page, name) => {
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, name + '.png') });
};
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
/** Home, settled (the photo decoded, the panels sized). */
async function settle(page) { await page.waitForTimeout(1200); }
/** The logo's framing as Home applies it: its share of the width, its centre (shares), the panel's extra height. */
const logoVars = (page) => page.evaluate(() => {
  const ls = document.getElementById('oot-home-logo'), cs = getComputedStyle(ls);
  return { w: ls.clientWidth, h: ls.clientHeight, s: parseFloat(cs.getPropertyValue('--lg-s')) || 0.9, y: parseFloat(cs.getPropertyValue('--lg-y')) || 0.5, grow: parseFloat(cs.getPropertyValue('--oot-hero-grow')) || 0 };
});

/** The gaps (and, where shown, the logo and photo) Rich asked for. `where` names the moment in failure messages. */
async function checkHome(page, where, { logo = false, photo = false, wholeHeight = true } = {}) {
  const g = await homeGeometry(page);
  const why = where + ': ' + JSON.stringify(g);
  assert.ok(g.margin != null && g.margin <= 4, 'thin side margins: ' + why);
  assert.ok(g.gapAbove != null && g.gapAbove >= 0 && g.gapAbove <= g.margin + 2, 'logo panel → event row no wider than the side margin: ' + why);
  assert.ok(g.gapBelow != null && g.gapBelow >= 0 && g.gapBelow <= g.margin + 2, 'event row → photo panel no wider than the side margin: ' + why);
  if (g.mode === 'band') {
    assert.ok(g.gapTabs != null && g.gapTabs >= 0 && g.gapTabs <= g.margin + 2, 'photo panel → tab bar no wider than the side margin (HOME-PHOTO-BOTTOM): ' + why);
    assert.equal(g.mid, 'oot-twin'); assert.equal(g.next, 'home-social-row');
    // HOME-PILLS-FILL: the pills reach the thin strip on both sides, sit close together, centred, and are slimmer.
    const [a, b] = g.pills, row = g.event;
    assert.ok(Math.abs((a[0] - g.hero[0]) - (g.hero[0] + g.hero[2] - (b[0] + b[2]))) <= 1, 'pills centred: ' + why);
    assert.ok(a[0] <= g.margin + 2 && g.vw - (b[0] + b[2]) <= g.margin + 2, 'pills reach the side strip (outer margins ≤ side margin + 2 px): ' + why);
    assert.ok(Math.abs(a[1] - b[1]) <= 0.5 && b[0] - (a[0] + a[2]) <= 6, 'one row, the pills at most 6 px apart: ' + why);
    const empty = await page.locator('#oot-twin .oot-pill-empty').count();
    for (const p of [a, b]) {
      assert.ok(p[3] >= 44 && p[3] <= (empty ? PILL_MAX_EMPTY : PILL_MAX) && Math.abs(p[1] - row[1]) <= 0.5, 'slim pills (44–' + (empty ? PILL_MAX_EMPTY : PILL_MAX) + ' px): ' + why);
    }
    for (const t of g.pillText.flat()) {
      assert.ok(t.font >= 10, 'readable text (≥ 10 px, the pill label\'s size before): ' + why);
      assert.ok(t.inside && !t.overY && (!t.overX || t.ellipsis), 'every line inside its pill, whole or ellipsized: ' + JSON.stringify(t) + ' ' + why);
    }
  }
  if (logo) {
    const L = g.logo;
    assert.ok(L, 'logo shown: ' + why);
    assert.ok(L.fit === 'contain' || Math.abs(L.boxRatio / L.naturalRatio - 1) <= 0.01, 'logo never stretched (contain, or a box of its own shape): ' + why);
    assert.ok(Math.abs(L.drawnRatio / L.naturalRatio - 1) <= 0.01 && L.cutX === 0, 'logo drawn whole across: ' + why);
    assert.ok(Math.abs(L.centreX) <= 1, 'logo centred left to right: ' + why);
    if (g.mode === 'band') {
      const v = await logoVars(page);
      // Same width as before the change: its share of the panel's width (r968's ~97.5% for the round logo).
      assert.ok(Math.abs(L.box[2] - Math.min(v.s * v.w, v.s * 412)) <= 1, 'logo width unchanged by the taller panel: ' + why);
      // Its centre sits where its framing puts it on the panel's base height: the extra height is split evenly.
      const baseH = v.h - v.grow;   // the panel inside its 1 px border, less what Home added
      assert.ok(v.grow >= 6, 'the logo panel gained the freed room: ' + why);
      assert.ok(Math.abs(L.centreY - (v.y - 0.5) * baseH) <= 1, 'extra height split evenly above and below the logo (' + L.centreY + ' vs ' + ((v.y - 0.5) * baseH).toFixed(1) + '): ' + why);
    }
  }
  if (photo) {
    const P = g.photo;
    assert.ok(P, 'photo shown: ' + why);
    assert.ok(Math.abs(P.drawnRatio / P.naturalRatio - 1) <= 0.01, 'photo drawn at its true shape: ' + why);
    assert.ok(P.cutX <= 0.5, 'nothing cut off the photo\'s left and right edges: ' + why);
    if (wholeHeight) assert.ok(P.cutY <= 1, 'the whole photo shows: ' + why);
    else assert.ok(Math.abs(P.box[3] - (g.photoPanel[3] - 2)) <= 1.5, 'a photo taller than the room fills the panel\'s height (trimmed evenly top and bottom): ' + why);
    if (P.fit === 'contain') assert.ok(g.photoBackdrop, 'a photo drawn inside its panel has its blurred copy around it (no blue showing): ' + why);
    else assert.ok(Math.abs(P.box[2] - (g.photoPanel[2] - 2)) <= 1 && Math.abs(P.box[3] - (g.photoPanel[3] - 2)) <= 1, 'the photo fills its panel edge to edge: ' + why);
  }
  return g;
}
async function designateAndOriginalLogo(page) {
  const id = await supportBandId(page);   // BAND-ID-SUPPORT: Home ⋮ → App version & updates → Support details
  await page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, id);
  await page.reload(); await page.waitForSelector('#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add');
  await mediaMenuItem(page, '.med-oot-original');   // Change photo → Out of Time's original logo
  await page.waitForSelector('#oot-media[data-ready]:not([data-asset]) .med-save:not([disabled])');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  return id;
}
async function addPhoto(page, file, whole) {
  if (await page.locator('#oot-home-photo .oot-home-photo-add').count()) await page.click('#oot-home-photo .oot-home-photo-add'); else await homeMenuImage(page, 'home');
  await mediaPick(page, path.join(FIX, file));   // opens whole (PHOTO-ZOOM-FROM-WHOLE)
  if (!whole) await mediaFill(page);             // slide Zoom to fill the frame
  await page.click('#oot-media .med-save');
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  await page.waitForFunction(() => { const i = document.querySelector('#oot-home-photo img.oot-home-photo-img'); return i && i.complete && i.naturalWidth > 0; });
}

test('HG1 Rich’s band on his Galaxy (dark): thin gaps and slim full-width pills from a new band with nothing booked to a logo, photo, gig and rehearsal; the logo keeps its width and centre, the photo shows whole; Dana sees the same on her iPhone (light); an announcement pushes less down', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HG1-rich', [], null, GALAXY);
  const page = rich.page;
  // 1. A brand-new band: no logo, no photo, no events — both pills say nothing is booked (the no-gig encouragement).
  await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
  await J.openTab(page, 'home', '#oot-home-logo'); await page.waitForSelector('#oot-twin .oot-pill-gig.oot-pill-empty'); await settle(page);
  const empty = await checkHome(page, 'new band');
  assert.equal(await page.getAttribute('#oot-twin .oot-pill-reh', 'data-state'), 'none');
  assert.equal(empty.photoState, 'empty');
  assert.ok(await page.isVisible('#oot-home-logo .oot-logo-add') && await page.isVisible('#oot-home-photo .oot-home-photo-add'), 'Add band logo and Add band photo show');
  await shot(page, 'hg1-1-new-band');
  // NL-BOOK-HINT: + Book a gig says what to do next on the Calendar, and that works: the day opens Add event.
  await page.click('#oot-twin .oot-pill-gig');
  await waitForToast(page, (t) => t.text === 'Tap the day of the gig to book it.');
  await page.locator('#sc-cal .dc:not(.pa)', { has: page.locator('.dn', { hasText: /^28$/ }) }).first().click();
  await page.locator('#evm.on button', { hasText: 'Show, performance' }).waitFor({ state: 'visible' });
  await shot(page, 'hg1-1b-book-hint'); await page.goto(J.appUrl()); await J.homeShows(page, 'OOT Staging Band');
  // 2. Out of Time's logo, and a photo framed on this phone.
  const bandId = await designateAndOriginalLogo(page);
  await addPhoto(page, 'group-six-landscape.jpg');
  await settle(page);
  const framed = await checkHome(page, 'logo and photo', { logo: true, photo: true });
  // HOME-GAPS: 277 → 283 px; HOME-PILLS-FILL: the photo already shows whole, so the pills' freed height goes to the logo.
  assert.ok(framed.hero[3] >= 283 + (PILL_REF - framed.event[3]) - 1, 'the logo panel takes the height the pills freed (283 px before): ' + framed.hero[3] + ' / ' + framed.event[3]);
  assert.ok(framed.photoPanel[3] >= 415 - 0.5, 'the photo panel keeps its HOME-GAPS height (409 px before that): ' + framed.photoPanel[3]);
  // 3. A gig (the gold pill filled, the blue one still empty), then a rehearsal (both filled).
  const D = plus(3);
  await J.addGig(page, { months: monthsFrom(D), day: D.getDate(), name: 'Harbor Night', venue: 'Fictional Ballroom', loadin: '5:30', settime: '8' });
  await J.openTab(page, 'home', '#oot-band-logo'); await page.waitForSelector('#oot-twin .oot-pill-gig[data-state="one"]'); await settle(page);
  await checkHome(page, 'gig only', { logo: true, photo: true });
  await J.addRehearsal(page, { months: monthsFrom(D), day: D.getDate(), title: 'Run-through', loc: 'Garage', start: '1', end: '3' });
  await J.openTab(page, 'home', '#oot-band-logo'); await page.waitForSelector('#oot-twin .oot-pill-reh[data-state="one"]'); await settle(page);
  const both = await checkHome(page, 'gig and rehearsal', { logo: true, photo: true });
  await shot(page, 'hg1-2-galaxy-dark');
  // 4. Dana joins and opens Home on her iPhone in light mode: the photo Rich framed on his Galaxy, full width.
  const dana = await J.phone('HG1-dana', [], null, IPHONE); await light(dana);
  await dana.page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, bandId);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', 'OOT Staging Band');
  await J.openTab(dana.page, 'home', '#oot-band-logo');
  await dana.page.waitForSelector('#oot-twin .oot-pill-reh[data-state="one"]');
  await dana.page.waitForFunction(() => { const i = document.querySelector('#oot-home-photo img.oot-home-photo-img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 20000 });
  await settle(dana.page);
  const d = await checkHome(dana.page, 'Dana, iPhone light', { logo: true, photo: true, wholeHeight: false });
  assert.equal(d.theme, 'light');
  await dana.page.click('#home-menu-btn');
  assert.equal(await dana.page.locator('#home-menu-popup .hm-change-photo, #home-menu-popup .hm-change-logo').count(), 0, 'a bandmate has no Change band photo or Change logo');
  await J.closeSheet(dana.page);
  await shot(dana.page, 'hg1-3-dana-iphone-light');
  // 5. HOME-PILLS-FILL: Rich posts an announcement from the Home menu. It shows first on Home on both phones; under it
  // the logo, the slimmer pills and the photo. The announcement and the logo panel stay where they were; HOME-GAPS
  // (same band, photo and Galaxy screen) had the pills' top at 408.8 px and the photo panel at 496.8 px, 333.2 px tall:
  // now the photo starts higher and shows more of itself (less trimmed top and bottom).
  await J.closeOverlays(page); await J.openTab(page, 'home', '#home-menu-btn');   // the invite left Rich on Mates
  await page.click('#home-menu-btn');
  await page.locator('button:visible, div[role="menuitem"]:visible', { hasText: 'Announcements' }).first().click();
  await page.click('#oot-ann .ann-composer > summary');
  await page.fill('#oot-ann .ann-new', 'Load-in moves to 5:30 on Saturday. Bring the long XLR cables.');
  await page.click('#oot-ann .ann-post');
  await page.locator('#oot-ann .ann-row', { hasText: 'Load-in moves to 5:30' }).waitFor();
  await page.click('#oot-ann .ann-close');
  await page.waitForSelector('#announce-card .ann-b-card'); await settle(page);
  const ra = await checkHome(page, 'Rich, announcement', { logo: true, photo: true, wholeHeight: false });
  assert.ok(ra.ann && ra.ann.top <= 42.5 && ra.ann.bottom <= ra.hero[1], 'the announcement first, under the band bar: ' + JSON.stringify(ra.ann));
  // Request 252 (Dec 15, approved): the announcement's border went from 1 px to 4 px, 6 px taller in all.
  assert.ok(ra.event[1] <= 408.8 + 6 + 0.5, 'the pills no lower under the announcement (408.8 px before, + 6 px for the thicker red border): ' + ra.event[1]);
  assert.ok(ra.photoPanel[1] <= 496.8 - (PILL_REF - PILL_MAX) + 6 && ra.photoPanel[3] >= 333.2 + (PILL_REF - PILL_MAX), 'the photo starts higher and shows more (496.8 px, 333.2 px tall before; + 6 px for the thicker red border): ' + ra.photoPanel);
  await shot(page, 'hg1-4-galaxy-announcement');
  await dana.page.waitForSelector('#announce-card .ann-b-card', { timeout: 15000 }); await settle(dana.page);
  const da = await checkHome(dana.page, 'Dana, announcement', { logo: true, photo: true, wholeHeight: false });
  assert.ok(da.ann && da.ann.bottom <= da.hero[1] && da.event[1] - da.hero[1] - da.hero[3] <= 4, 'Dana: the announcement, then the logo and the pills: ' + JSON.stringify(da));
  await shot(dana.page, 'hg1-5-dana-announcement');
  console.log('HG1', JSON.stringify({ empty: [empty.gapAbove, empty.gapBelow, empty.margin, empty.pills], rich: [both.gapAbove, both.gapBelow, both.hero[3], both.photoPanel[3], both.pills], dana: [d.gapAbove, d.gapBelow, d.photo.cutX, d.photo.cutY], ann: [ra.ann.top, ra.event[1], ra.photoPanel], danaAnn: [da.ann.top, da.event[1], da.photoPanel] }));
  await dana.ctx.close(); await rich.ctx.close();
});

test('HG2 Night Shift: Pat frames the photo on an iPhone in Safari (shorter room), Sam opens Home on a Galaxy (taller room): the photo shows whole at its own shape and the logo panel takes the rest, split evenly around the wordmark; a member’s empty photo panel', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HG2-pat', [], null, IPHONE_SAFARI); await light(pat);
  const page = pat.page;
  await J.startBand(pat, 'Pat', 'pat@example.test', 'Night Shift');
  await J.openTab(page, 'home', '#oot-home-logo'); await settle(page);
  await checkHome(page, 'Pat, new band, iPhone Safari light');
  // A member before any photo: the empty panel with its note.
  const sam = await J.phone('HG2-sam', [], null, GALAXY);
  await J.join(sam, await J.inviteLink(page), 'Sam', 'sam@example.test', 'Night Shift');
  await J.openTab(sam.page, 'home', '#oot-home-photo .oot-home-photo-empty'); await settle(sam.page);
  await checkHome(sam.page, 'Sam, no photo yet');
  // Pat adds a wide wordmark and a photo, framed on the iPhone.
  await J.closeOverlays(page); await J.openTab(page, 'home', '#oot-home-logo .oot-logo-add');
  await page.click('#oot-home-logo .oot-logo-add');
  await mediaPick(page, path.join(FIX, 'wide-wordmark.png'));
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await addPhoto(page, 'alpha-band-photo.jpg');
  await settle(page);
  await checkHome(page, 'Pat, iPhone Safari', { logo: true, photo: true });
  await shot(page, 'hg2-1-pat-iphone-safari-light');
  // Sam's Galaxy has more room than the photo's shape needs: the photo stays whole, the logo panel grows.
  await sam.page.reload(); await J.homeShows(sam.page, 'Night Shift');
  await J.openTab(sam.page, 'home', '#oot-band-logo');
  await sam.page.waitForFunction(() => { const i = document.querySelector('#oot-home-photo img.oot-home-photo-img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 20000 });
  await settle(sam.page);
  const s = await checkHome(sam.page, 'Sam, Galaxy dark', { logo: true, photo: true });
  const v = await logoVars(sam.page);
  // A strip framed on a short screen leaves far more room than 48 px: the logo panel takes 48 px of it (plus what the
  // slimmer pills freed) and the photo shows whole over its blurred copy.
  const fr = Math.max(0, PILL_REF - s.event[3]);
  assert.ok(v.grow > 6 && v.grow <= 6 + 48 + fr + 0.5, 'the logo panel takes some of the room the photo doesn\'t need (' + v.grow + ' px, pills freed ' + fr + ')');
  assert.equal(await sam.page.getAttribute('#oot-home-photo', 'data-room'), v.grow > 6 + 47.5 + fr ? 'whole' : null);
  await shot(sam.page, 'hg2-2-sam-galaxy-dark');
  // "Show the whole photo": the panel fills the room, the whole picture inside it at its shape.
  await addPhoto(page, 'group-six-landscape.jpg', true);
  await sam.page.waitForSelector('#oot-home-photo[data-fit="whole"] img.oot-home-photo-img', { timeout: 20000 });
  await settle(sam.page);
  const w = await homeGeometry(sam.page);
  assert.equal(w.photo.fit, 'contain');
  assert.ok(Math.abs(w.photo.drawnRatio / w.photo.naturalRatio - 1) <= 0.01 && w.photo.drawn[0] <= w.photo.box[2] + 0.5 && w.photo.drawn[1] <= w.photo.box[3] + 0.5, 'the whole photo inside its panel: ' + JSON.stringify(w.photo));
  assert.ok(w.gapAbove <= w.margin + 2 && w.gapBelow <= w.margin + 2, 'thin gaps: ' + JSON.stringify(w));
  console.log('HG2', JSON.stringify({ sam: [s.gapAbove, s.gapBelow, s.hero[3], s.photoPanel[3], v.grow], whole: [w.gapAbove, w.gapBelow] }));
  await sam.ctx.close(); await pat.ctx.close();
});

test('HG3 the original app (r968) at Galaxy and iPhone sizes, dark and light: the no-gig card sits between the logo and photo with thin gaps, the logo centred at its true shape', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  for (const [label, ctx, theme] of [['galaxy-dark', GALAXY, 'dark'], ['iphone-light', IPHONE, 'light']]) {
    const r = await newMusicianPage('HG3-' + label, server.origin, ctx);
    if (theme === 'light') await light(r);
    await openApp(r.page, '', server.origin); await settle(r.page);
    const g = await checkHome(r.page, 'r968 ' + label, { logo: true });
    assert.equal(g.mode, 'r968'); assert.equal(g.theme, theme);
    assert.ok(['no-gigs-card', 'next-gig-countdown'].includes(g.mid), 'the gig card between the panels: ' + g.mid);
    await shot(r.page, 'hg3-r968-' + label);
    await r.ctx.close();
  }
});
