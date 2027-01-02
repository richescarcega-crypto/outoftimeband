// Browser story HOME-EDIT-MENU + TUT-PHOTOS (Rich, Dec 8): Home's "✎ Logo" and "Change photo" pills moved into the Home ⋮
// menu as Change logo and Change band photo, for owners and admins only; a new band's empty panels say "Add your logo" /
// "Add a band photo" to the leader (a tap opens the picker) and stay plain for a musician; and Help & tutorials lists the
// lesson "Adding photos and images", which plays with captions.
//
// The whole task, from nothing: Rich signs up and starts a band (no seeded users, roles or records), invites Sam, who
// joins with his own account on his own phone; Rich adds the logo and photo through Home ⋮; Sam's Home shows them.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build stand in for staging; emulator accounts; a fictional band;
//   - phones are emulated (Galaxy width: 412×915 CSS px, 2×, touch);
//   - pictures are handed to the picker with setInputFiles (a person picks them from the gallery or Files);
//   - the invitation link is handed from Rich's phone to Sam's by the test (a person would text it);
//   - the light theme for screenshots is turned on with page.evaluate (body.light), as Display mode does;
//   - the Help video is muted and started with page.evaluate (a person taps play), to read its captions track.
// Screenshots (dark and light) go to OOT_HOME_MENU_SHOTS when set.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys, homeMenuImage } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const BAND = 'Fictional Harbor Lights';
const ART = path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tutorials', 'overview', 'art');
const SHOTS = process.env.OOT_HOME_MENU_SHOTS || '';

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

/** Dark and light screenshots (SHORTCUT: body.light set with page.evaluate). */
async function shots(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const light of [false, true]) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, name + (light ? '-light' : '-dark') + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
const menuLabels = (page) => page.$$eval('#home-action-sheet .songs-sheet-btn-label', (bs) => bs.map((b) => b.childNodes[0].textContent.trim()));
const menuGroups = (page) => page.$$eval('#home-action-sheet .hm-group', (hs) => hs.map((h) => h.textContent.trim()));
// The menu is a bottom sheet over a backdrop: a tap above the sheet closes it, as with every other ⋮.
async function closeMenu(page) { if (await page.locator('#home-menu-popup').count()) { await page.mouse.click(6, 120); await page.waitForSelector('#home-menu-popup', { state: 'detached' }); } }

test('HM1–HM4 Home ⋮ → Change logo / Change band photo for the leader only; empty-state hints for the leader, plain for a musician; the photos lesson in Help', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HM-rich', [], null, GALAXY);
  const p = rich.page;
  await J.startBand(rich, 'Rich Rivera', 'rich@example.test', BAND);
  await J.openTab(p, 'home', '#home-menu-btn');

  // ── HM3: a new band. The leader sees what to add; a tap opens the right picker. ──
  assert.equal((await p.innerText('#oot-home-logo .oot-logo-add')).trim(), '+ Add your logo');
  assert.match(await p.innerText('#oot-home-photo .oot-home-photo-add'), /Add a band photo/);
  await shots(p, 'hm3-leader-empty-hints');
  await p.click('#oot-home-logo .oot-logo-add');
  await p.waitForSelector('#oot-media[data-slot="logo"] .med2-empty');   // MEDIA-SHEET-SIMPLE: + Add your logo, in the preview
  await p.click('#oot-media .med-close');
  await p.click('#oot-home-photo .oot-home-photo-add');
  await p.waitForSelector('#oot-media[data-slot="home"] .med2-empty');
  await p.click('#oot-media .med-close');

  // Sam joins the empty band: plain empty panels, no edit hints, nothing to change in ⋮.
  const link = await J.inviteLink(p);
  const sam = await J.phone('HM-sam', [], null, GALAXY);
  const sp = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForSelector('#oot-home-photo[data-state="empty"]');
  assert.equal(await sp.locator('#oot-home-logo button, #oot-home-photo button').count(), 0, 'a musician gets no edit hints');
  assert.equal(await sp.getAttribute('#oot-home-logo', 'data-state'), 'none');
  assert.match(await sp.innerText('#oot-home-photo'), /Your band photo will appear here once the bandleader adds one\./);
  await shots(sp, 'hm3-member-empty');

  // ── HM1: the leader's ⋮ (Dec 10: the same bottom sheet as every tab's ⋮, grouped; Help first, highlighted until the
  // overview is watched; band identity together under Make it yours; Sign out last). ──
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.waitForSelector('#home-menu-popup.oot-action-backdrop #home-action-sheet.oot-action-sheet');
  const L = await menuLabels(p);
  assert.equal(L.filter((x) => x !== 'Ask Riffley')[0], 'Help & tutorials', 'Help first: ' + L.join(' | '));
  assert.equal(L[L.length - 1], 'Sign out', 'Sign out last');
  assert.deepEqual(await menuGroups(p), ['Help', 'Band', 'Make it yours', 'Me', 'Bands', 'About']);
  // HM-GL (request 302, option E): the GigLine mark with the word GigLine to its right, centered on it top to bottom,
  // above the band's banner; the X stays clear of the word. HOME-MENU-TOP (Jan 2): no title "Menu"; home-riffley has the rest.
  const gl = await p.evaluate(() => {
    const r = (q) => { const e = document.querySelector(q); return e && e.getBoundingClientRect().toJSON(); };
    const img = document.querySelector('#home-action-sheet .hm-glrow img');
    return { mark: r('#home-action-sheet .hm-glrow img'), word: r('#home-action-sheet .hm-glword'), banner: r('#home-action-sheet .hm-banner'),
      x: r('#home-action-sheet .songs-sheet-x'), head: r('#home-action-sheet .songs-sheet-head'),
      onTop: (() => { const m = r('#home-action-sheet .hm-glrow img'); return [2, m.height / 2, m.height - 2].every((y) => document.elementFromPoint(m.left + m.width / 2, m.top + y).closest('.hm-glrow')); })(), loaded: !!(img && img.complete && img.naturalWidth > 0),
      label: document.querySelector('#home-action-sheet .hm-glword')?.getAttribute('aria-label') };
  });
  assert.ok(gl.mark && gl.word && gl.loaded, 'the GigLine mark and word are at the top of the menu');
  assert.equal(gl.label, 'GigLine');   // the screen-reader name comes from OOT_BRAND
  assert.ok(gl.word.left >= gl.mark.right, 'the word sits to the right of the mark');
  assert.ok(Math.abs((gl.word.top + gl.word.height / 2) - (gl.mark.top + gl.mark.height / 2)) <= 1.5, 'the word is centered on the mark top to bottom: ' + JSON.stringify(gl));
  assert.ok(gl.banner.top >= gl.mark.bottom, 'the band sits under the logo row');
  assert.equal(await p.locator('#home-action-sheet .songs-sheet-title').count(), 0, 'no word Menu');
  // HOMEMENU-HEADER-CLIP (Rich, Dec 25: "the logo at the top is cut off"): no part of the mark is hidden
  // behind anything (the logo row is the sheet's header now).
  assert.ok(gl.onTop && gl.head.top <= gl.mark.top && gl.head.bottom >= gl.mark.bottom, 'the whole logo shows: ' + JSON.stringify({ mark: gl.mark, head: gl.head }));
  assert.ok(gl.x.left >= gl.word.right || gl.x.top >= gl.word.bottom, 'the X does not cover the word');
  const i = L.indexOf('Change logo');
  assert.deepEqual(L.slice(i, i + 4), ['Change logo', 'Change band photo', 'Words under the logo', 'Add social links'], 'the tagline moved here from the logo sheet, after the two pictures (MEDIA-SHEET-SIMPLE)');
  assert.equal(await p.locator('#home-action-sheet .hm-help.hm-help-start .hm-new-dot').count(), 1, 'Help is highlighted with a dot before the overview is watched');
  assert.match(await p.innerText('#home-action-sheet .hm-help .songs-sheet-btn-sub'), /A quick overview, then your first steps/);
  // HELP-ROW-GOLD: a filled gold card with navy words, in dark and light.
  for (const mode of ['dark', 'light']) {
    if (mode === 'light') await p.evaluate(() => { if (isDarkMode) toggleDarkMode(); });   // SHORTCUT: the app's own toggle, called through page.evaluate
    const look = await p.$eval('#home-action-sheet .hm-help', (b) => ({ bg: getComputedStyle(b).backgroundImage, ink: getComputedStyle(b.querySelector('.songs-sheet-btn-label')).color }));
    assert.match(look.bg, /linear-gradient\(.*rgb\(245, 197, 24\)/, mode + ': Help is filled gold');
    assert.equal(look.ink, 'rgb(13, 32, 80)', mode + ': navy words on the gold');
  }
  await p.evaluate(() => { if (!isDarkMode) toggleDarkMode(); });
  // The sheet sits at the foot of the screen like the others, and its first row is on top (not under anything).
  const hb = await p.locator('#home-action-sheet .hm-help').boundingBox(), vp = p.viewportSize();
  assert.ok(hb && hb.y > 0 && hb.y + hb.height <= vp.height, 'Help row on screen: ' + JSON.stringify(hb));
  await shots(p, 'hm1-leader-menu');
  // HM-GL-TAP (request 326, MENU-LOGO-TAP): tapping the GigLine logo closes the menu and opens Send feedback.
  await p.click('#home-action-sheet .hm-glrow-btn');
  await p.waitForSelector('#oot-fb', { state: 'visible' });
  assert.equal(await p.locator('#home-menu-popup').count(), 0, 'the menu closed');
  assert.equal(await p.locator('#oot-fb .fb-tab[data-v="send"]').getAttribute('aria-pressed'), 'true', 'on Send feedback');
  await p.click('#oot-fb .fb-x');
  await p.waitForSelector('#oot-fb', { state: 'detached' });

  // Change logo → the logo picker; saving puts it on Home, with nothing drawn over it.
  await homeMenuImage(p, 'logo');
  await p.setInputFiles('#oot-media .med-file', path.join(ART, 'harbor-street-logo.png'));   // SHORTCUT: setInputFiles
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await p.click('#oot-media .med-save');
  await waitForToast(p, (t) => t.text === 'Band logo saved');
  await p.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await p.waitForSelector('#oot-band-logo');
  // Change band photo → the band photo picker; saving puts it on Home.
  await homeMenuImage(p, 'home');
  await p.setInputFiles('#oot-media .med-file', path.join(ART, 'harbor-street-stage.jpg'));   // SHORTCUT: setInputFiles
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await p.click('#oot-media .med-save');
  await waitForToast(p, (t) => t.text.startsWith('Band photo saved'));
  await p.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
  await p.waitForSelector('#oot-home-photo img.oot-home-photo-img');
  // No Logo or Change photo pills; the hints are gone; Facebook / Instagram stay on the photo.
  assert.equal(await p.locator('#oot-home-logo button, #oot-home-photo .oot-home-photo-change, #oot-home-photo .oot-home-photo-add').count(), 0);
  assert.equal(await p.locator('#oot-home-photo .oot-links-add').count(), 0, 'no + Social links over a photo (it stays in ⋮)');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Add social links' }).click();
  await p.fill('#oot-links .links-fb', 'facebook.com/fictionalharborlights');
  await p.fill('#oot-links .links-ig', '@fictionalharborlights');
  await p.click('#oot-links .links-save');
  await waitForToast(p, (t) => t.text === 'Band links saved');
  await p.waitForSelector('#oot-home-photo .oot-home-links .oot-link-ig');
  await p.waitForTimeout(600);
  await shots(p, 'hm1-leader-home');
  // Reopening each item shows the saved image, ready to reframe or replace.
  await homeMenuImage(p, 'home');
  await p.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { state: 'visible' });   // the saved photo, ready to reframe
  await p.click('#oot-media .med-close');
  await homeMenuImage(p, 'logo');
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });   // the saved logo, ready to reframe
  await p.click('#oot-media .med-close');
  // Home ⋮ is back after the chooser's × (CLOSE-BACK-ALL: closing a screen with its × brings back the ⋮ it was opened from, at once since MENU-RETURN-FLASH).
  await p.waitForSelector('#home-menu-popup[data-oot-returned]');
  assert.ok((await menuLabels(p)).includes('Band links'));
  await closeMenu(p);

  // ── HM2: Sam (musician) sees the band's logo and photo, and neither item in ⋮. ──
  await sp.waitForSelector('#oot-band-logo', { timeout: 20000 });
  await sp.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  await sp.waitForSelector('#oot-home-photo .oot-link-fb', { timeout: 20000 });
  assert.equal(await sp.locator('#oot-home-logo button, #oot-home-photo button').count(), 0);
  await sp.click('#home-menu-btn');
  const SL = await menuLabels(sp);
  for (const x of ['Change logo', 'Change band photo', 'Add social links', 'Band links']) assert.ok(!SL.includes(x), 'a musician has no ' + x + ': ' + SL.join(' | '));
  assert.equal(await sp.locator('#home-menu-popup .hm-change-logo, #home-menu-popup .hm-change-photo').count(), 0);
  await shots(sp, 'hm2-member-menu');
  await closeMenu(sp);
  await shots(sp, 'hm2-member-home');

  // ── HM4: Help & tutorials → Your band & members (TUTORIALS-REORG) → Add your band's logo and photo (Dec 14: Adding photos and images retired): listed, plays with captions; the places it names exist. ──
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await p.waitForSelector('#oot-help .hlp-topic');
  const start = p.locator('#oot-help .hlp-topic[data-t="band"] .hlp-tbtn');
  assert.match(await start.innerText(), /Your band & members\s*\d+/);
  await start.click();
  const row = p.locator('#oot-help .hlp-panel:not([hidden]) .hlp-item', { hasText: 'Add your band\'s logo and photo' });
  assert.equal(await row.count(), 1);
  await shots(p, 'hm4-help-list');
  await row.click();
  await p.waitForSelector('#oot-help .hlp-player:not([hidden]) video');
  assert.equal(await p.innerText('#oot-help .hlp-ptitle'), 'Add your band\'s logo and photo');
  await p.waitForFunction(() => { const v = document.querySelector('#oot-help video'); return v && v.readyState >= 1 && v.duration > 60; }, null, { timeout: 15000 });
  await p.evaluate(() => { const v = document.querySelector('#oot-help video'); v.muted = true; return v.play().catch(() => {}); });   // SHORTCUT
  await p.waitForFunction(() => { const t = document.querySelector('#oot-help video').textTracks[0]; return t && t.cues && t.cues.length > 0; }, null, { timeout: 15000 });
  assert.match(await p.evaluate(() => document.querySelector('#oot-help video').textTracks[0].cues[0].text), /^Add your band's logo and a band photo to\s+Home/);
  await p.waitForFunction(() => document.querySelector('#oot-help video').currentTime > 2, null, { timeout: 15000 });
  await shots(p, 'hm4-help-lesson');
  await p.click('#oot-help .hlp-close');
  await p.click('#oot-help .hlp-close');
  // The places the lesson names, on the leader's phone (tutorial-bandlook.browser.test.mjs names each one): Home ⋮ is
  // back after Help's × (CLOSE-BACK-ALL; at once since MENU-RETURN-FLASH).
  await p.waitForSelector('#home-menu-popup[data-oot-returned]');
  assert.equal(await p.locator('#home-menu-popup .hm-change-logo .songs-sheet-btn-label').innerText(), 'Change logo');
  assert.equal(await p.locator('#home-menu-popup .hm-change-photo .songs-sheet-btn-label').innerText(), 'Change band photo');
  await closeMenu(p);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.click('#band-roster-menu-btn');
  assert.equal(await p.locator('#band-roster-action-sheet .songs-sheet-btn-label', { hasText: /^My profile photo$/ }).count(), 1);
  // …and for Sam: My portrait too (every musician sets their own).
  await J.openTab(sp, 'band', '#band-roster-menu-btn');
  await sp.click('#band-roster-menu-btn');
  assert.equal(await sp.locator('#band-roster-action-sheet .songs-sheet-btn-label', { hasText: /^My profile photo$/ }).count(), 1);

  // ── HM5 (Dec 10, "tutorials don't stand out"): Sam joined today, so Home shows "New here? Watch the quick overview" (Dec 14: no length named).
  // Not now hides it for good (after a reload too); on Rich's phone, tapping it plays the overview, and then both the
  // line and the ⋮ dot are gone. ──
  for (const pg of [p, sp]) { await pg.mouse.click(6, 120); await pg.waitForSelector('#band-roster-action-backdrop', { state: 'detached' }); }
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForSelector('#oot-newhere .nh-go', { timeout: 8000 });
  assert.match(await sp.innerText('#oot-newhere .nh-go'), /New here\?\s*Watch the quick overview/);
  await shots(sp, 'hm5-newhere');
  await sp.click('#oot-newhere .nh-x');
  await sp.waitForSelector('#oot-newhere', { state: 'detached' });
  // Closing it says where the overview and the tutorials are from now on (Rich, Dec 13); the menu row says so too.
  await waitForToast(sp, (t) => t.text === "All tutorials, including the overview, are in Home's three-dot menu, under Help & tutorials. You'll find them useful.");
  await sp.click('#home-menu-btn');
  await sp.waitForSelector('#home-action-sheet .songs-sheet-btn-label');
  assert.ok((await menuLabels(sp)).includes('Help & tutorials'), 'the note names the real menu row');
  await closeMenu(sp);
  await sp.reload(); await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForTimeout(3200);
  assert.equal(await sp.locator('#oot-newhere').count(), 0, 'Not now stays hidden after a reload');
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForSelector('#oot-newhere .nh-go', { timeout: 8000 });
  await p.click('#oot-newhere .nh-go');
  await p.waitForSelector('#oot-help .hlp-player:not([hidden]) video');
  assert.match(await p.innerText('#oot-help .hlp-ptitle'), /overview/i);
  await p.click('#oot-help .hlp-close');
  if (await p.locator('#oot-help .hlp-close').count() && await p.locator('#oot-help .hlp-close').isVisible()) await p.click('#oot-help .hlp-close');
  await p.waitForTimeout(1800);
  assert.equal(await p.locator('#oot-newhere').count(), 0, 'gone once the overview has been started');
  await p.click('#home-menu-btn');
  assert.equal(await p.locator('#home-action-sheet .hm-new-dot').count(), 0, 'no dot once watched');
  await closeMenu(p);

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await rich.ctx.close(); await sam.ctx.close();
});
