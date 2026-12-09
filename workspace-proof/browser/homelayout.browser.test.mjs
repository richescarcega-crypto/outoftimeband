// Browser tests: the private-band Home layout against Out of Time's original (r968) Home, at
// the same Galaxy width, in installed-app height and in-browser height (with a toolbar).
// Local emulators, fictional images; everything through the screens.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; r968 is this repo's legacy page, served the same way;
//   - phones are emulated with Playwright: 412 CSS px wide; installed app = 860 tall, Chrome with its
//     toolbar = 770 tall (the toolbar's height is taken from the page). Real Galaxy screenshots are Rich's;
//   - image files are handed to the picker with setInputFiles.
//
// Screenshots: OOT_WRITE_LAYOUT_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/homelayout/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, newMusicianPage, openApp } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const MODES = { app: { width: 412, height: 860 }, browser: { width: 412, height: 770 } };
const OUT = process.env.OOT_WRITE_LAYOUT_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'homelayout') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-layout-'));

/** Heights (CSS px) of the three Home panels and the space they share. */
const panels = (page) => page.evaluate(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return b.height > 0 ? { top: Math.round(b.top), h: Math.round(b.height), bottom: Math.round(b.bottom) } : null; };
  const vis = (sel) => Array.from(document.querySelectorAll(sel)).find((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0);
  const hero = r(document.querySelector('#sc-home .hero'));
  const gig = r(vis('#oot-twin') || vis('#next-gig-countdown') || vis('#no-gigs-card'));
  const photo = r(document.getElementById('home-social-row'));
  const tabs = r(document.getElementById('tabs'));
  const bar = r(document.getElementById('oot-band-bar'));
  const logo = r(document.getElementById('oot-band-logo')) || r(document.querySelector('#sc-home .hero-l'));
  return { hero, gig, photo, tabs, bar, logo, usable: tabs.top - (bar ? bar.bottom : 0) };
});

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

const GALAXY_CTX = (vp) => ({ viewport: vp, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
const hideToast = (page) => page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = 'none'; const b = document.getElementById('app-banner'); if (b) b.style.display = 'none'; });

test('HL1 the private-band Home matches the original: big logo panel, compact gig card, the group photo as tall as the original, in app and browser heights; with and without a gig; a band without artwork', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const ref = {};
  const r968 = await newMusicianPage('HL1-r968', server.origin, GALAXY_CTX(MODES.app));
  await openApp(r968.page, '', server.origin);
  for (const [mode, vp] of Object.entries(MODES)) {
    await r968.page.setViewportSize(vp); await r968.page.waitForTimeout(1200);
    ref[mode] = await panels(r968.page);
    await r968.page.screenshot({ path: path.join(OUT, `original-${mode}.png`) });
  }
  await r968.ctx.close();

  const rich = await J.phone('HL1-rich', [], null, GALAXY_CTX(MODES.app));
  await J.startBand(rich, 'Rich', 'rich@example.test', 'OOT Staging Band');
  // A band without artwork: Add band logo, band name, Add band photo; same panel sizes.
  await J.openTab(rich.page, 'home', '#oot-home-logo');
  let P = await panels(rich.page);
  assert.ok(P.photo.h >= ref.app.photo.h - 2, 'no artwork: photo panel at least as tall as the original (' + P.photo.h + ' vs ' + ref.app.photo.h + '; the twin pills are shorter than the old gig card)');
  await hideToast(rich.page);
  await rich.page.screenshot({ path: path.join(OUT, 'staging-no-artwork-app.png') });
  // Rich's artwork: the round logo on a white square, made a circle that fills; the group photo.
  await rich.page.click('#oot-home-logo .oot-logo-add');
  await rich.page.setInputFiles('#oot-media .med-file-any', path.join(FIX, 'round-logo-white-bg.jpg'));
  await rich.page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await rich.page.click('#oot-media .med-shape[data-v="circle"]');
  await rich.page.fill('#oot-media .med-zoom', '1.6');
  // The band-bar icon can be framed on its own (tighter, so it reads at 28 px).
  await rich.page.click('#oot-media .med-target[data-v="icon"]');
  assert.equal(await rich.page.getAttribute('#oot-media .med-shape[data-v="circle"]', 'aria-pressed'), 'true', 'the icon starts from the Home framing');
  await rich.page.fill('#oot-media .med-zoom', '2');
  await rich.page.click('#oot-media .med-target[data-v="logo"]');
  assert.equal(await rich.page.inputValue('#oot-media .med-zoom'), '1.6', 'each framing keeps its own zoom');
  await rich.page.click('#oot-media .med-save');
  await waitForToast(rich.page, (t) => t.text === 'Band logo saved');
  await rich.page.click('#oot-home-photo .oot-home-photo-add');
  await rich.page.setInputFiles('#oot-media .med-file-any', path.join(FIX, 'group-six-landscape.jpg'));
  await rich.page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await rich.page.click('#oot-media .med-fit[data-v="fit"]');
  await rich.page.click('#oot-media .med-save');
  await rich.page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  await rich.page.waitForSelector('#oot-band-bar .bb-mark img');
  for (const [mode, vp] of Object.entries(MODES)) {
    await rich.page.setViewportSize(vp); await rich.page.waitForTimeout(1200);
    P = await panels(rich.page);
    assert.ok(P.photo.h >= ref[mode].photo.h - 2, mode + ': group photo at least as tall as the original (' + P.photo.h + ' vs ' + ref[mode].photo.h + ')');
    assert.ok(P.gig.h <= ref[mode].gig.h, mode + ': the twin pills take no more room than the original gig card (' + P.gig.h + ' vs ' + ref[mode].gig.h + ')');
    assert.equal(P.tabs.top, ref[mode].tabs.top, mode + ': tabs in the same place');
    assert.ok(P.logo.h >= 0.8 * P.hero.h, mode + ': the logo fills its panel (' + P.logo.h + ' of ' + P.hero.h + ')');
    assert.equal(await rich.page.isVisible('#sc-home .hero-tagline'), false, mode + ': no second band name under the logo');
    assert.equal(await rich.page.locator('#oot-home-logo .oot-logo-btn').count(), 0, mode + ': nothing drawn over the logo (Change logo is in Home ⋮)');
    assert.ok(await rich.page.isVisible('#home-menu-btn'), mode + ': Home menu reachable above the logo');
    await hideToast(rich.page);
    await rich.page.screenshot({ path: path.join(OUT, `staging-after-${mode}.png`) });
  }
  // A scheduled gig: same three panels.
  await rich.page.setViewportSize(MODES.app);
  const d = new Date(); d.setDate(d.getDate() + 5);
  const months = d.getMonth() !== new Date().getMonth() ? 1 : 0;
  await J.addGig(rich.page, { months, day: d.getDate(), name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30', settime: '8' });
  await J.openTab(rich.page, 'home', '#oot-twin .oot-pill-gig');
  await rich.page.waitForTimeout(1200);
  P = await panels(rich.page);
  const refGig = ref.app;
  assert.ok(Math.abs(P.photo.h - refGig.photo.h) <= 2 || P.photo.h >= refGig.photo.h - 2, 'with a gig: photo keeps its room (' + P.photo.h + ')');
  await hideToast(rich.page);
  await rich.page.screenshot({ path: path.join(OUT, 'staging-with-gig-app.png') });
  await rich.ctx.close();
});
