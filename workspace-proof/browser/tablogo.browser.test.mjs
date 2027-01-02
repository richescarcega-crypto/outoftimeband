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
//   - TL2 names its own beside it;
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
import { journeys, supportBandId, mediaMenuItem, mediaPick, openInvite } from './journeys.mjs';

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
  await mediaPick(page, file);
  // MEDIA-SHEET-SIMPLE: a round logo on a background is cut round by itself; Change photo → the same row undoes or redoes it.
  if (shape) { const cut = await page.getAttribute('#oot-media .med2-m-uncut', 'data-cut'); if ((shape === 'circle') !== (cut === '1')) await mediaMenuItem(page, '.med2-m-uncut'); }
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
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
  const id = await supportBandId(page);   // BAND-ID-SUPPORT: Home ⋮ → App version & updates → Support details
  await page.addInitScript((x) => { window.OOT_R968_BAND_IDS = [x]; }, id);
  await page.reload(); await page.waitForSelector('#oot-home-logo');
  await J.openTab(page, 'home', '#oot-band-logo');
  await page.click('#oot-band-logo');
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await mediaMenuItem(page, '.med-oot-original');   // Change photo → Out of Time's original logo
  await page.waitForSelector('#oot-media[data-ready]:not([data-asset]) .med-save:not([disabled])');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });   // this save is done (the toast log keeps earlier ones)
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

// LOGO-EARLY-TAP: Home draws the logo from the phone's saved copy before the app knows who you are. A bandleader's tap in that moment
// opens the sheet once, as soon as it's known; a musician's and a sub's opens nothing; nobody gets it after going on to something else.
// Shortcuts: the phone is slowed 6 times (CDP), so the moment is long enough to tap in; fingers are sent by position; who the app thinks
// you are is read at each tap, and an opening where the tap came too late to be early is tried again, never counted as a pass.
test('TL2 a tap on the band logo before the app knows who you are: the bandleader gets one sheet, a musician and a sub none, nobody after moving on', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('TL2-pat', [], null, GALAXY), jo = await J.phone('TL2-jo', [], null, GALAXY), rosa = await J.phone('TL2-rosa', [], null, GALAXY);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await uploadLogo(pat.page, path.join(FIX, 'rich-logo-checker.png'), 'circle');
  await J.join(jo, await J.inviteLink(pat.page), 'Jo Park', 'jo@example.test', 'Harbor Street Band');
  await J.openTab(pat.page, 'band', '#band-roster-menu-btn'); await openInvite(pat.page);
  await pat.page.click('#oot-invite .inv-role[data-v="guest"]');
  await pat.page.click('#oot-invite .inv-create'); await pat.page.waitForSelector('#oot-invite .inv-link');
  const subLink = await pat.page.inputValue('#oot-invite .inv-link'); await pat.page.click('#oot-invite .inv-close');
  await J.join(rosa, subLink, 'Rosa Diaz', 'rosa@example.test', 'Harbor Street Band');
  const done = [];
  for (const [who, s, role] of [['bandleader', pat, 'owner'], ['musician', jo, 'member'], ['sub', rosa, 'guest']]) {
    const page = s.page, cdp = await page.context().newCDPSession(page);
    await J.openTab(page, 'home', '#oot-band-logo'); await page.waitForTimeout(1500);   // the logo is in this phone's saved copy
    await page.addInitScript(() => { window.__taps = []; window.__sheets = 0; window.__said = [];
      addEventListener('click', (e) => __taps.push([(e.target.closest('[id]') || {}).id, _ootMyBandRole()]), true);
      document.addEventListener('DOMContentLoaded', () => { new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.id === 'oot-media') __sheets++; }))).observe(document.body, { childList: true });
        const t = document.getElementById('app-toast'); new MutationObserver(() => { const x = t.textContent.trim(); if (x && __said.at(-1) !== x) __said.push(x); }).observe(t, { childList: true, subtree: true, characterData: true }); }); });
    const spot = async (sel) => { const b = await page.locator(sel).boundingBox(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; };
    const tap = async (at) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const logo = await spot('#oot-band-logo'), songs = await spot('#tb-songs'), menu = await spot('#home-menu-btn');
    for (const [then, next] of [['stays', null], ['stays, tapping twice', logo], ['goes to Songs', songs], ['opens Home \u22ee', menu]]) {
      let early = false, what;
      for (let i = 0; i < 12 && !early; i++) {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 }); await page.reload({ waitUntil: 'commit' });
        await page.waitForFunction(() => { const i = document.getElementById('oot-band-logo'), o = document.getElementById('oot-onboard'); if (!i || !i.complete || !i.getBoundingClientRect().width || (o && o.style.display !== 'none')) return false; const b = i.getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === i; }, null, { timeout: 60000 });
        await tap(logo); if (next) await tap(next);
        await page.waitForFunction((r) => _ootMyBandRole() === r, role, { timeout: 60000 });
        await page.waitForTimeout(3000); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await page.waitForTimeout(1500);
        what = await page.evaluate(() => ({ taps: __taps, sheets: __sheets, open: !!document.querySelector('#oot-media .med-stage'), said: __said, tab: document.querySelector('.sc.on').id }));
        early = what.taps.length === (next ? 2 : 1) && what.taps.every((t) => t[1] === null) && what.taps[0][0] === 'oot-band-logo';
      }
      console.log('TL2 ' + who + ' ' + then + ' ' + JSON.stringify(what)); done.push(who);
      assert.ok(early, who + ', ' + then + ': no tap came before the app knew who they are: ' + JSON.stringify(what));
      const want = who === 'bandleader' && (!next || next === logo) ? 1 : 0;
      assert.equal(what.sheets, want, who + ', ' + then + ': sheets opened ' + JSON.stringify(what)); assert.equal(what.open, !!want);
      if (next === songs) assert.equal(what.tab, 'sc-songs');
      assert.ok(!what.said.some((x) => /loading|can.t open|Only the bandleader/.test(x)), who + ' is told nothing: ' + JSON.stringify(what.said));
      if (want) { await page.click('#oot-media .med-close'); await page.waitForSelector('#oot-media', { state: 'detached' }); }
    }
  }
  assert.equal(done.length, 12);
});
