// Browser test: the band's logo in the header of all seven tabs (Home, Calendar, Songs, Setlists, Chat, Mates, Pay)
// matches the Songs tab: no white edge around it (Rich, 2026-12-05: "On the other tabs, I see a white border around
// the edge of the logo"). A fictional band; the logo is added through Home like a bandleader does, once as Out of
// Time's original logo (the square with dark corners and a blue rim) and once as a round logo on a checkerboard
// framed as a Circle. Each header is photographed at Galaxy size and the ring around the logo is measured in the
// screenshot's own pixels.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - the band is designated as Out of Time's (window.OOT_R968_BAND_IDS through addInitScript), as the live build
//     does from production/oot-band.json;
//   - image files are handed to the picker with setInputFiles;
//   - a Galaxy is emulated with Playwright (412×860, touch, scale 2.625);
//   - the toast is hidden before a screenshot (page.evaluate), and the logo's box is read with boundingBox.
//
// Screenshots: OOT_WRITE_LOGO_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/tablogo/.
// Run with: npm run test:browser
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const SCALE = 2.625;
const GALAXY = { viewport: { width: 412, height: 860 }, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_LOGO_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tablogo') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-tablogo-'));

// The header logo on each tab (Home: the band logo filling the Home panel).
const TABS = [
  { id: 'home', label: 'Home', sel: '#oot-band-logo' },
  { id: 'cal', label: 'Calendar', sel: '#sc-cal .oot-hero-logo' },
  { id: 'songs', label: 'Songs', sel: '#sc-songs #songs-hero-logo' },
  { id: 'sets', label: 'Setlists', sel: '#sc-sets .oot-hero-logo' },
  { id: 'chat', label: 'Chat', sel: '#sc-chat .oot-hero-logo' },
  { id: 'band', label: 'Mates', sel: '#sc-band .oot-hero-logo' },
  { id: 'pay', label: 'Pay', sel: '#sc-pay .oot-hero-logo' },
];

/** Decode an 8-bit RGB/RGBA PNG (Playwright screenshots) into { w, h, ch, px }. */
function decodePng(buf) {
  let o = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('latin1', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; assert.equal(d[8], 8, '8-bit PNG'); }
    if (type === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  const ch = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * ch, px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? px[row + x - ch] : 0, b = y ? px[row - stride + x] : 0, c = x >= ch && y ? px[row - stride + x - ch] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[row + x] = v & 255;
    }
  }
  return { w, h, ch, px };
}

/** Photograph one tab's header logo and measure the ring just inside its round edge (where the white showed). */
async function tabLogo(page, t, name) {
  await J.openTab(page, t.id, t.sel);
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } });
  await page.waitForTimeout(500);
  const b = await page.locator(t.sel).boundingBox();
  const pad = 10, vp = page.viewportSize();
  const clip = { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad) };
  clip.width = Math.min(vp.width, b.x + b.width + pad) - clip.x; clip.height = Math.min(vp.height, b.y + b.height + pad) - clip.y;
  const file = path.join(OUT, `${name}-${t.id}.png`);
  const png = await page.screenshot({ path: file, clip });
  const im = decodePng(png);
  const at = (x, y) => { const i = (Math.round(y) * im.w + Math.round(x)) * im.ch; return [im.px[i], im.px[i + 1], im.px[i + 2]]; };
  // Centre and radius of the logo in screenshot pixels; the ring is 1.5–5 CSS px inside the edge (border, padding,
  // background — the white edge Rich saw was 3–4 px wide).
  const cx = (b.x - clip.x + b.width / 2) * SCALE, cy = (b.y - clip.y + b.height / 2) * SCALE, r = Math.min(b.width, b.height) / 2 * SCALE;
  const ring = [];
  // Home: the logo is larger than the Home panel, which crops it; only ring points the panel shows count.
  const panel = t.id === 'home' ? await page.locator('#oot-home-logo').boundingBox() : null;
  // …and not under Home's own buttons drawn over the logo (⋮, ✎ Logo, "You: …"), which are not the logo's edge.
  const over = [];
  if (panel) for (const q of ['#home-menu-btn', '#oot-home-logo .oot-logo-edit', '#who-am-i']) {
    for (const h of await page.locator(q).all()) { const bb = await h.boundingBox().catch(() => null); if (bb && await h.isVisible()) over.push(bb); }
  }
  const inBox = (X, Y, q) => X > q.x - 3 && X < q.x + q.width + 3 && Y > q.y - 3 && Y < q.y + q.height + 3;
  const shown = (x, y) => {
    if (!panel) return true;
    const X = x / SCALE + clip.x, Y = y / SCALE + clip.y;
    return X > panel.x + 3 && X < panel.x + panel.width - 3 && Y > panel.y + 3 && Y < panel.y + panel.height - 3 && !over.some((q) => inBox(X, Y, q));
  };
  for (let k = 0; k < 72; k++) {
    const ang = (k / 72) * 2 * Math.PI;
    for (const inset of [1.5, 2.5, 3.5, 4.5]) {
      const x = cx + Math.cos(ang) * (r - inset * SCALE), y = cy + Math.sin(ang) * (r - inset * SCALE);
      if (shown(x, y) && x >= 0 && y >= 0 && x < im.w && y < im.h) ring.push(at(x, y));
    }
  }
  const white = ring.filter((p) => Math.min(...p) > 215).length / ring.length;
  return { tab: t.label, file, white: Math.round(white * 1000) / 1000, box: [Math.round(b.width), Math.round(b.height)] };
}

async function allTabs(page, name) {
  const out = [];
  for (const t of TABS) out.push(await tabLogo(page, t, name));
  return out;
}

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

async function uploadLogo(page, file, shape) {
  await J.openTab(page, 'home', '#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add, #oot-home-logo .oot-logo-edit, #oot-band-logo');
  await page.waitForSelector('#oot-media .med-file-any', { state: 'attached' });
  await page.setInputFiles('#oot-media .med-file-any', file);
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  if (shape) await page.click('#oot-media .med-shape[data-v="' + shape + '"]');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-band-logo');
  await page.waitForTimeout(800);
}

test('TL1 the band logo on all seven tabs matches Songs: no white edge (Out of Time\'s original logo and a round upload; dark and light)', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('TL1-rich', [], null, GALAXY);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Timekeepers');
  const page = rich.page;

  // A round logo on a checkerboard, framed as a Circle (what the logo editor suggests for it).
  await uploadLogo(page, path.join(FIX, 'rich-logo-checker.png'), 'circle');
  const round = await allTabs(page, 'round');

  // Out of Time's original logo (offered once the band is designated as Out of Time's).
  await J.openTab(page, 'home', '#oot-home-logo');
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media .med-band-id code', { state: 'attached' });
  await page.click('#oot-media .med-support > summary');   // BAND-ID-SUPPORT: Rich opens Support details to read it
  const id = await page.innerText('#oot-media .med-band-id code');
  await page.click('#oot-media .med-close');
  await page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, id);
  await page.reload(); await page.waitForSelector('#oot-home-logo');
  await J.openTab(page, 'home', '#oot-band-logo');
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-oot-original');
  await page.waitForFunction(() => document.querySelector('#oot-media .med-shape[data-v="original"]') && document.querySelector('#oot-media .med-shape[data-v="original"]').getAttribute('aria-pressed') === 'true');
  await page.waitForFunction(() => document.querySelector('#oot-media .med-new-only') && getComputedStyle(document.querySelector('#oot-media .med-new-only')).display !== 'none');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForTimeout(1500);
  const original = await allTabs(page, 'original');

  // The same in the light theme (Home ⋮ → Display mode, the real control).
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction(() => document.body.classList.contains('light'));
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => {});
  const light = await allTabs(page, 'light');

  const report = { round, original, light };
  fs.writeFileSync(path.join(OUT, 'tablogo.json'), JSON.stringify(report, null, 2));
  console.log('tab logos (share of near-white pixels in the ring just inside the edge):\n' +
    ['round', 'original', 'light'].map((k) => k + ': ' + report[k].map((r) => `${r.tab} ${r.white}`).join(', ')).join('\n') + '\nscreenshots: ' + OUT);
  for (const k of ['round', 'original', 'light']) {
    const songs = report[k].find((r) => r.tab === 'Songs');
    assert.ok(songs.white < 0.02, `${k}: Songs (the reference) has no white edge (${songs.white})`);
    for (const r of report[k]) assert.ok(r.white < 0.02, `${k}: ${r.tab} has a white edge around the logo (${r.white} of the ring is near-white); Songs has ${songs.white}`);
    // The six small tab logos are the same size as Songs'.
    for (const r of report[k].filter((x) => x.tab !== 'Home' && x.tab !== 'Calendar')) assert.deepEqual(r.box, songs.box, `${k}: ${r.tab} logo size matches Songs`);
  }
});
