// TABLETS (the bandleader, Dec 25: "We also need to make sure this is going to work on Android tablets and iPads.")
//
//   TAB1 A bandleader starts a band on an iPad mini and a musician joins from the invitation on a Galaxy Tab S4 held
//        sideways. At every tablet size (iPad mini, iPad Pro 11 and Galaxy Tab S4, upright and sideways; iPad gen 7;
//        an 800 × 1280 Android tablet both ways) each of the seven tabs opens from the tab bar with no sideways scroll,
//        the tab bar on screen and tappable, and the app in one centred column.
//   TAB2 The menus and sheets at tablet sizes: every tab's ⋮ menu, Help, Find anything and My notifications open inside
//        the screen with their × on screen and tappable, and still so after the tablet is turned with one open; the ×
//        closes each and the tab bar is back.
//   TAB3 iPad is iPhone's family for Home Screen and alerts. An iPad in Safari that reports itself as a Mac (iPadOS 13+
//        asks for desktop sites) and one that says iPad: "Add GigLine to your Home Screen" says "On iPad" with the
//        iPad's Share (top right); the alerts offer says alerts need the Home Screen (iPadOS 16.4 or later) and has no
//        Turn on alerts; My notifications says the same and Show me how opens the steps. An Android tablet in Chrome is
//        offered Turn on alerts and never the iPhone steps. A Mac with no touch screen is not an iPad.
//   TAB4 Turning (TABLET-ROTATE, the bandleader, Dec 25: "Yes allowed to turn sideways"). The installed app is no
//        longer locked upright: manifest.json and the staging build say "orientation": "any" and no build writes a
//        portrait lock. Phones held sideways (an iPhone at 844 × 390, an Android phone at 915 × 412): the bandleader and
//        the bandmate sign in sideways; every tab has no sideways scroll, the tab bar on screen and tappable, a compact
//        header (72px, not 152) that leaves the tab room to show its content; every ⋮ menu, Help, Find anything and
//        My notifications open inside the screen with a tappable ×; a lesson's video gets a usable height (it was
//        about 90px). Turned back upright, the header is the upright size again (the phone look is unchanged).
//
// SIMULATED, NOT REAL TABLETS: Chromium with Playwright's own device profiles (screen, pixel density, touch, user
// agent). iPad Safari (WebKit) itself, Add to Home Screen and real push alerts need a real iPad (iPadOS 16.4+).
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - accounts are made in the emulator (fictional band and people); the invitation link is handed between devices;
//   - turning a tablet is page.setViewportSize (a resize, as on a real rotation; the user agent stays the device's);
//   - the Mac-reporting iPad: a Safari desktop user agent with navigator.maxTouchPoints set to 5 before the page loads
//     (Chromium reports 1 touch point; a real iPad reports 5);
//   - OneSignal is a stand-in injected before the page loads (as alertsapp's AL3), so the alerts offer can appear;
//   - the shared setup presets the Home Screen notice off on every load; TAB3 clears it once per device;
//   - measuring (boxes, what's under a point, which CSS rules match) is read-only page.evaluate; TAB4 starts the
//     lesson video muted through page.evaluate (autoplay with sound needs a real tap on a real phone).
// Pictures: OOT_WRITE_TABLET_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/tablets/ (OOT_TABLET_OUT=<dir>
// elsewhere; OOT_TABLET_PHASE=before names them for a run against the previous build).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, openHomeMenu, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_TABLET_OUT || (process.env.OOT_WRITE_TABLET_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tablets') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-tab-')));
const PHASE = process.env.OOT_TABLET_PHASE || 'after';   // 'before' when this file runs against the previous build
const dev = (name) => { const d = Object.assign({}, devices[name]); delete d.defaultBrowserType; return d; };
// [device whose user agent shows it, width, height]
const SIZES = {
  'ipad-mini': ['ipad', 768, 1024], 'ipad-mini-land': ['ipad', 1024, 768],
  'ipad-pro11': ['ipad', 834, 1194], 'ipad-pro11-land': ['ipad', 1194, 834],
  'ipad-gen7': ['ipad', 810, 1080],
  'tab-s4': ['android', 712, 1138], 'tab-s4-land': ['android', 1138, 712],
  'android-800x1280': ['android', 800, 1280], 'android-1280x800': ['android', 1280, 800],
};
const TABS = [['home', '#home-menu-btn'], ['cal', '#sc-cal .dc'], ['songs', '#sc-songs'], ['sets', '#setlists-menu-btn'], ['chat', '#chat-threads .chat-band-row'], ['band', '#band-roster-menu-btn'], ['pay', '#pay-menu-btn']];
const KEBAB = { home: '#home-menu-btn', cal: '#cal-viewbar .cal-more', songs: '#songs-menu-btn, #song-search-filter-btn', sets: '#setlists-menu-btn', chat: '#chat-menu-btn', band: '#band-roster-menu-btn', pay: '#pay-menu-btn' };
const BAND = 'Harbor Street Band';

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

/** What a person sees of the page now (read-only): sideways scroll, the tab bar, the app column. */
const layout = (page) => page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight;
  const tabs = document.getElementById('tabs'), tb = document.querySelector('#tabs .tb.on') || document.getElementById('tb-home');
  const tr = tabs.getBoundingClientRect(), br = tb.getBoundingClientRect();
  const hit = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
  const app = document.getElementById('app').getBoundingClientRect();
  return { vw, vh, sideways: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > vw + 1,
    tabbar: { top: Math.round(tr.top), bottom: Math.round(tr.bottom), tappable: !!(hit && tabs.contains(hit)) },
    app: { left: Math.round(app.left), right: Math.round(app.right), width: Math.round(app.width) } };
});
/** The layer on top and its × (read-only): inside the screen, × on screen and the thing under its centre. */
// The card a person sees in each layer (the part that must fit the screen).
const CARD = { '.oot-action-backdrop': '.oot-action-sheet', '#oot-help': '.hlp-card', '#oot-find': '.fnd-card', '#oot-prefs': '.oot-sheet-card' };
const topLayer = (page, sel) => page.evaluate(([q, cq]) => {
  const vw = innerWidth, vh = innerHeight;
  const els = Array.from(document.querySelectorAll(q)).filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const el = els[els.length - 1];
  if (!el) return null;
  const panel = (cq && Array.from(el.querySelectorAll(cq)).filter((c) => c.getClientRects().length).pop()) || el;
  const pr = panel.getBoundingClientRect();
  const x = Array.from(el.querySelectorAll('.oot-close, [aria-label^="Close"], .songs-sheet-x')).find((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden');
  let close = null;
  if (x) { const r = x.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    close = { onScreen: r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh, tappable: !!(hit && (hit === x || x.contains(hit))), w: Math.round(r.width), h: Math.round(r.height) }; }
  return { inside: pr.left >= -1 && pr.right <= vw + 1 && pr.top >= -1 && pr.bottom <= vh + 1, panel: [Math.round(pr.left), Math.round(pr.top), Math.round(pr.width), Math.round(pr.height)], vw, vh, close,
    sideways: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > vw + 1 };
}, [sel, CARD[sel]]);
async function resize(page, k) { await page.setViewportSize({ width: SIZES[k][1], height: SIZES[k][2] }); await page.waitForTimeout(400); }
async function shots(page, name) {
  if (process.env.OOT_WRITE_TABLET_SAMPLES !== '1' && !process.env.OOT_TABLET_OUT) return;
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  for (const light of [false, true]) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, name + '-' + PHASE + (light ? '-light' : '-dark') + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
function checkLayout(L, where) {
  assert.equal(L.sideways, false, where + ': no sideways scroll');
  assert.ok(L.tabbar.bottom <= L.vh + 1 && L.tabbar.top >= 0, where + ': the tab bar is on screen ' + JSON.stringify(L.tabbar));
  assert.ok(L.tabbar.tappable, where + ': the tab bar can be tapped (nothing over it)');
  assert.ok(Math.abs(L.app.left + L.app.right - L.vw) <= 2, where + ': the app column is centred ' + JSON.stringify(L.app));
}
function checkLayer(t, where) {
  assert.ok(t, where + ': it opened');
  assert.equal(t.sideways, false, where + ': no sideways scroll');
  assert.ok(t.inside, where + ': inside the screen ' + JSON.stringify(t.panel) + ' on ' + t.vw + '×' + t.vh);
  assert.ok(t.close && t.close.onScreen && t.close.tappable, where + ': its × is on screen and tappable ' + JSON.stringify(t.close));
}

let S = null;
test('TAB1 iPad and Android tablets: start a band on an iPad mini, join on a Galaxy Tab S4 held sideways; every tab at every size: no sideways scroll, tab bar on screen and tappable, one centred column', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('TAB-pat', [], null, dev('iPad Mini'));
  const sam = await J.phone('TAB-sam', [], null, dev('Galaxy Tab S4 landscape'));
  await J.startBand(pat, 'Pat Rivera', 'pat-tab@example.test', BAND);
  checkLayout(await layout(pat.page), 'iPad mini, new band, Home');
  const link = await J.inviteLink(pat.page);
  await sam.page.goto(link);
  await sam.page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'invite'; }, null, { timeout: 15000 });
  const inv = await sam.page.evaluate(() => { const c = document.querySelector('#oot-onboard .onb-card').getBoundingClientRect(); return { left: c.left, right: c.right, vw: innerWidth, sideways: document.documentElement.scrollWidth > innerWidth + 1 }; });
  assert.equal(inv.sideways, false, 'the invitation page: no sideways scroll');
  assert.ok(inv.left >= 0 && inv.right <= inv.vw, 'the invitation card is on screen');
  await shots(sam.page, 'tab1-invite-tab-s4-land');
  await J.join(sam, link, 'Sam Okafor', 'sam-tab@example.test', BAND);
  S = { pat, sam };
  for (const k of Object.keys(SIZES)) {
    const page = SIZES[k][0] === 'ipad' ? pat.page : sam.page;
    await resize(page, k);
    for (const [id, ready] of TABS) {
      await J.openTab(page, id, ready);
      checkLayout(await layout(page), k + ' ' + id);
    }
    if (k === 'ipad-pro11-land' || k === 'tab-s4') { await J.openTab(page, 'home', '#home-menu-btn'); await shots(page, 'tab1-home-' + k); }
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

test('TAB2 menus and sheets on tablets: every tab\'s ⋮, Help, Find anything and My notifications open inside the screen with a tappable ×, also after turning the tablet; × closes them', { timeout: 900000 }, async () => {
  assert.ok(S, 'TAB1 ran');
  for (const [page, k, turned] of [[S.pat.page, 'ipad-pro11-land', 'ipad-pro11'], [S.sam.page, 'tab-s4', 'tab-s4-land'], [S.pat.page, 'ipad-mini', 'ipad-mini-land']]) {
    await resize(page, k);
    for (const [id, ready] of TABS) {
      await J.openTab(page, id, ready);
      await page.locator(KEBAB[id]).filter({ visible: true }).first().click();
      await page.waitForSelector('.oot-action-backdrop .oot-action-sheet', { state: 'visible' });
      await page.waitForTimeout(350);
      checkLayer(await topLayer(page, '.oot-action-backdrop'), k + ' ' + id + ' ⋮');
      if (id === 'home') {
        // Turned with the menu open: still inside, still closable.
        await resize(page, turned);
        checkLayer(await topLayer(page, '.oot-action-backdrop'), turned + ' home ⋮ after turning');
        await resize(page, k);
      }
      await page.locator('.oot-action-backdrop .songs-sheet-x').last().click();
      await page.waitForFunction(() => !document.querySelector('.oot-action-backdrop'));
      checkLayout(await layout(page), k + ' ' + id + ' after closing ⋮');
    }
    // Help (Home ⋮ → Help & tutorials), turned while open.
    await J.openTab(page, 'home', '#home-menu-btn');
    await openHomeMenu(page);
    await page.click('#home-menu-popup .hm-help');
    await page.waitForSelector('#oot-help .hlp-overview', { state: 'visible' });
    checkLayer(await topLayer(page, '#oot-help'), k + ' Help');
    await resize(page, turned);
    checkLayer(await topLayer(page, '#oot-help'), turned + ' Help after turning');
    if (k === 'ipad-pro11-land') await shots(page, 'tab2-help-' + turned);
    await resize(page, k);
    await page.locator('#oot-help .oot-close:visible, #oot-help [aria-label^="Close"]:visible').first().click();
    await J.closeOverlays(page);
    await page.waitForFunction(() => { const h = document.getElementById('oot-help'); return !h || !h.getClientRects().length; });
    // Find anything.
    await openHomeMenu(page);
    await page.locator('#home-action-sheet .oot-find-entry').click();
    await page.waitForSelector('#oot-find #fnd-input', { state: 'visible' });
    await page.fill('#oot-find #fnd-input', 'setlist');
    await page.waitForTimeout(600);
    checkLayer(await topLayer(page, '#oot-find'), k + ' Find anything');
    await page.locator('#oot-find .oot-close:visible, #oot-find [aria-label^="Close"]:visible').first().click();
    await J.closeOverlays(page);
    // My notifications (a sheet).
    await openHomeMenu(page);
    await page.click('#home-menu-popup .hm-notif');
    await page.waitForSelector('#oot-prefs .np-close', { state: 'visible' });
    checkLayer(await topLayer(page, '#oot-prefs'), k + ' My notifications');
    await page.click('#oot-prefs .np-close');
    await J.closeOverlays(page);
    checkLayout(await layout(page), k + ' after the sheets');
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

/** The OneSignal stand-in (as alertsapp's AL3): the app is set up for phone alerts, nothing reaches OneSignal. */
function oneSignalStandIn() {
  try { localStorage.removeItem('oot_push_prompted'); } catch (e) {}
  try { Object.defineProperty(Notification, 'permission', { get: () => 'default', configurable: true }); } catch (e) {}   // a new device: not asked yet
  const sub = { optedIn: false, async optIn() { sub.optedIn = true; } };
  const OS = { async init() {}, User: { externalId: null, PushSubscription: sub, async getTags() { return {}; }, async addTags() {}, async addTag() {}, async removeTags() {} },
    async login() {}, async logout() {}, Notifications: { permission: false, async requestPermission() {}, addEventListener() {} } };
  window.OneSignal = OS;
  window.OneSignalDeferred = { push(fn) { setTimeout(() => { try { const r = fn(OS); if (r && r.catch) r.catch(() => {}); } catch (e) {} }, 0); } };
  window.OOT_BAND_PUSH = { url: 'http://127.0.0.1:9/push', appId: '00000000-0000-4000-8000-000000000000' };
}
const SAFARI_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
// SHORTCUT: the shared setup presets the Home Screen notice off; this clears it once per device (sessionStorage mark).
const freshNotice = () => { try { if (!sessionStorage.getItem('tab3-cleared')) { localStorage.removeItem('oot_ios_install_done'); sessionStorage.setItem('tab3-cleared', '1'); } } catch (e) {} };
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();

test('TAB3 iPad is treated as iOS for Home Screen and alerts (also when Safari reports a Mac); an Android tablet gets Chrome\'s alerts; a Mac without touch is not an iPad', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const ipads = [
    ['ipad-says-mac', Object.assign(dev('iPad Pro 11 landscape'), { userAgent: SAFARI_MAC }), () => { try { Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5, configurable: true }); } catch (e) {} }],
    ['ipad-gen7', dev('iPad (gen 7)'), null],
  ];
  let n = 0;
  for (const [name, ctx, touch] of ipads) {
    n++;
    const s = await J.phone('TAB3-' + name, [], null, ctx);
    if (touch) await s.page.addInitScript(touch);
    await s.page.addInitScript(oneSignalStandIn); await s.page.addInitScript(freshNotice);
    const page = s.page;
    await J.startBand(s, 'Jo Marsh', `jo${n}-tab@example.test`, 'Jo Marsh Quartet');
    // 1. The Home Screen notice: on iPad, with the iPad's Share (top right in Safari).
    // (Before the fix, an iPad reporting a Mac got "Turn on alerts" here instead, which a Safari tab can't do, and the
    // Home Screen steps never came: the first thing that pops up is photographed before it is checked.)
    await page.waitForSelector('#oot-ios-install .ii-card, #oot-alert-offer', { timeout: 20000 });
    await page.waitForTimeout(600);
    await shots(page, 'tab3-' + name + '-first-popup');
    assert.equal(await page.locator('#oot-alert-offer .aof-on').count(), 0, name + ': not offered Turn on alerts in a Safari tab');
    await page.waitForSelector('#oot-ios-install .ii-card', { timeout: 20000 });
    await page.waitForTimeout(400);
    const notice = flat(await page.innerText('#oot-ios-install'));
    assert.match(notice, /^Add GigLine to your Home Screen On iPad, GigLine needs to be on your Home Screen to send you phone alerts\./, name + ': the notice says iPad');
    assert.match(notice, /Tap Share at the top right\./, name + ': the iPad\'s Share is at the top right');
    const card = await page.locator('#oot-ios-install .ii-card').boundingBox(), vp = page.viewportSize();
    assert.ok(card.x >= 0 && card.x + card.width <= vp.width && card.y + card.height <= vp.height + 0.5, name + ': the notice is fully on screen');
    await page.click('#oot-ios-install .ii-later');
    // 2. The alerts offer: the Home Screen first (iPadOS 16.4+), no Turn on alerts.
    await page.waitForSelector('#oot-alert-offer', { timeout: 20000 }).catch(() => {});
    if (await page.locator('#oot-alert-offer').count()) {
      await shots(page, 'tab3-' + name + '-alerts-offer');
      assert.match(flat(await page.innerText('#oot-alert-offer')), /On iPad, alerts need GigLine on your Home Screen \(iPadOS 16\.4 or later\)/, name + ': the alerts offer');
      assert.equal(await page.locator('#oot-alert-offer .aof-on').count(), 0, name + ': no Turn on alerts in a Safari tab');
      await page.click('#oot-alert-offer .aof-later');
    }
    // 3. My notifications: the same, and Show me how opens the steps.
    await openHomeMenu(page);
    await page.click('#home-menu-popup .hm-notif');
    await page.waitForSelector('#oot-prefs .np-phone', { timeout: 10000 });
    await page.locator('#oot-prefs .np-phone').scrollIntoViewIfNeeded();
    await shots(page, 'tab3-' + name + '-my-notifications');
    assert.equal(await page.getAttribute('#oot-prefs .np-phone', 'data-state'), 'ios-install', name + ': My notifications knows this is an iPad in a Safari tab');
    assert.match(flat(await page.innerText('#oot-prefs .np-phone-state')), /^On iPad, alerts need GigLine on your Home Screen \(iPadOS 16\.4 or later\)\./, name + ': My notifications');
    await page.click('#oot-prefs .np-phone-on');
    await page.waitForSelector('#oot-ios-install', { state: 'visible' });
    assert.match(flat(await page.innerText('#oot-ios-install')), /On iPad/);
    await s.ctx.close();
  }
  // An Android tablet in Chrome: Turn on alerts, never the iPhone steps.
  const a = await J.phone('TAB3-tab-s4', [], null, dev('Galaxy Tab S4'));
  await a.page.addInitScript(oneSignalStandIn); await a.page.addInitScript(freshNotice);
  await J.startBand(a, 'Sam Okafor', 'sam3-tab@example.test', 'Night Shift');
  await a.page.waitForSelector('#oot-alert-offer .aof-on', { timeout: 20000 });
  assert.equal(await a.page.locator('#oot-ios-install').count(), 0, 'Android tablet: no Add to Home Screen steps');
  await a.page.click('#oot-alert-offer .aof-later');
  await openHomeMenu(a.page);
  await a.page.click('#home-menu-popup .hm-notif');
  await a.page.waitForSelector('#oot-prefs .np-phone[data-state="off"]', { timeout: 10000 });
  assert.equal(await a.page.innerText('#oot-prefs .np-phone-on'), 'Turn on phone alerts');
  await a.ctx.close();
  // A Mac with no touch screen (the same Safari user agent, 0 touch points): not an iPad.
  const mac = await J.phone('TAB3-mac', [], null, { viewport: { width: 1280, height: 800 }, userAgent: SAFARI_MAC });
  await mac.page.addInitScript(oneSignalStandIn); await mac.page.addInitScript(freshNotice);
  await J.startBand(mac, 'Dana Reyes', 'dana3-tab@example.test', 'Fictional Fridays');
  await mac.page.waitForSelector('#oot-alert-offer .aof-on', { timeout: 20000 });   // a computer's browser can turn alerts on
  assert.equal(await mac.page.locator('#oot-ios-install').count(), 0, 'a Mac without touch: no iPad steps');
  await mac.page.click('#oot-alert-offer .aof-later');
  await openHomeMenu(mac.page);
  await mac.page.click('#home-menu-popup .hm-notif');
  await mac.page.waitForSelector('#oot-prefs .np-phone', { timeout: 10000 });
  assert.notEqual(await mac.page.getAttribute('#oot-prefs .np-phone', 'data-state'), 'ios-install', 'a Mac without touch is not told to add the app to a Home Screen');
  await mac.ctx.close();
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

/** The phone sizes for TAB4: [device profile, width, height] held sideways. */
const SIDEWAYS = { 'iphone-844x390': ['iPhone 13', 844, 390], 'android-915x412': ['Pixel 7', 915, 412] };
const header = (page) => page.evaluate(() => {
  const sc = document.querySelector('.sc.on'), h = sc && sc.querySelector('.oot-hero-tab, #songs-hero');
  if (!h || !h.getClientRects().length) return null;
  const r = h.getBoundingClientRect(), t = document.getElementById('tabs').getBoundingClientRect();
  return { height: Math.round(r.height), room: Math.round(t.top - r.bottom) };
});
test('TAB4 turning: the app may turn (manifest "any", no portrait lock in any build); phones held sideways sign in, every tab, ⋮ menu, Help, a lesson, Find and My notifications fit with a tappable ×; upright is unchanged', { timeout: 900000 }, async () => {
  assert.ok(S, 'TAB1 ran');
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.orientation, 'any', 'manifest.json lets the installed app turn');
  const staging = fs.readFileSync(path.join(REPO_ROOT, 'staging', 'build-staging.mjs'), 'utf8');
  assert.deepEqual([...staging.matchAll(/orientation:\s*'([a-z-]+)'/g)].map((m) => m[1]), ['any'], 'the staging build writes "orientation": "any"');
  for (const f of fs.readdirSync(path.join(REPO_ROOT, 'production')).filter((n) => /\.m?js$/.test(n))) {
    assert.doesNotMatch(fs.readFileSync(path.join(REPO_ROOT, 'production', f), 'utf8'), /orientation['"]?\s*:\s*['"]portrait/, 'production/' + f + ' writes no portrait lock');
  }
  for (const [k, [name, w, h]] of Object.entries(SIDEWAYS)) {
    const who = k.startsWith('iphone') ? ['Pat', 'pat-tab@example.test'] : ['Sam', 'sam-tab@example.test'];
    const d = Object.assign(dev(name), { viewport: { width: w, height: h } });
    const ph = await J.phone('TAB4-' + who[0], [], null, d);
    const page = ph.page;
    page.setDefaultTimeout(15000);
    // Sign in, held sideways, as a person would on a new phone.
    await page.goto(J.appUrl());
    await J.waitOnb(page, 'welcome');
    await page.click('#oot-onboard .onb-go-signin');
    await J.waitOnb(page, 'sign-in');
    await page.waitForFunction(() => { const s = document.getElementById('oot-splash'); return !s || !s.getClientRects().length || getComputedStyle(s).opacity === '0'; }, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(600);
    await shots(page, 'phone-sideways-signin-' + k);
    await page.fill('#oot-onboard .onb-email', who[1]);
    await page.fill('#oot-onboard .onb-password', PW);
    await page.click('#oot-onboard .onb-submit');
    await J.waitOnb(page, 'none', 20000).catch(async (e) => {
      await page.screenshot({ path: path.join(OUT, 'tab4-signin-stuck-' + k + '.png') });
      throw new Error(k + ': signing in did not finish (screen ' + await page.evaluate(() => { const o = document.getElementById('oot-onboard'); return o.getAttribute('data-onb') + ' · ' + (o.innerText || '').replace(/\s+/g, ' ').slice(0, 200); }) + ')');
    });
    await J.homeShows(page, BAND);
    for (const [id, ready] of TABS) {
      await J.openTab(page, id, ready);
      checkLayout(await layout(page), k + ' ' + id);
      const hd = await header(page);
      if (hd) {
        assert.ok(hd.height <= 80, k + ' ' + id + ': the header is compact sideways ' + JSON.stringify(hd));
        assert.ok(hd.room >= 150, k + ' ' + id + ': the tab has room for its content under the header ' + JSON.stringify(hd));
      }
      if (id === 'chat') {
        const rows = await page.evaluate(() => Array.from(document.querySelectorAll('#chat-threads .chat-thread-row')).map((r) => Math.round(r.getBoundingClientRect().height)));
        assert.ok(rows.length && rows.every((r) => r >= 48), k + ' chat: no conversation row is squeezed ' + JSON.stringify(rows));
      }
      if (['home', 'cal', 'chat', 'pay'].includes(id)) await shots(page, 'phone-sideways-' + id + '-' + k);
      await page.locator(KEBAB[id]).filter({ visible: true }).first().click();
      await page.waitForSelector('.oot-action-backdrop .oot-action-sheet', { state: 'visible' });
      await page.waitForTimeout(350);
      checkLayer(await topLayer(page, '.oot-action-backdrop'), k + ' ' + id + ' ⋮');
      if (id === 'home') await shots(page, 'phone-sideways-home-menu-' + k);
      await page.locator('.oot-action-backdrop .songs-sheet-x').last().click();
      await page.waitForFunction(() => !document.querySelector('.oot-action-backdrop'));
      checkLayout(await layout(page), k + ' ' + id + ' after closing ⋮');
    }
    // Help, and a lesson playing: the video gets a usable share of the short screen.
    await J.openTab(page, 'home', '#home-menu-btn');
    await openHomeMenu(page);
    await page.click('#home-menu-popup .hm-help');
    await page.waitForSelector('#oot-help .hlp-overview', { state: 'visible' });
    checkLayer(await topLayer(page, '#oot-help'), k + ' Help');
    await page.click('#oot-help .hlp-overview');
    await page.waitForSelector('#oot-help .hlp-card.hlp-playing video', { state: 'visible' });
    await page.evaluate(() => { const v = document.querySelector('#oot-help video'); v.muted = true; return v.play().catch(() => {}); });
    await page.waitForTimeout(1200);
    const vid = await page.evaluate(() => { const v = document.querySelector('#oot-help video').getBoundingClientRect(); return { top: Math.round(v.top), bottom: Math.round(v.bottom), height: Math.round(v.height), vh: innerHeight }; });
    assert.ok(vid.height >= 0.4 * vid.vh && vid.top >= 0 && vid.bottom <= vid.vh, k + ': the lesson video has a usable height on screen ' + JSON.stringify(vid));
    checkLayer(await topLayer(page, '#oot-help'), k + ' a lesson playing');
    await shots(page, 'phone-sideways-lesson-' + k);
    // × during a lesson goes back to the list of lessons (by design); × again closes Help.
    await page.locator('#oot-help .hlp-close').click();
    await page.waitForSelector('#oot-help .hlp-player', { state: 'hidden' });
    await page.locator('#oot-help .hlp-close').click();
    await J.closeOverlays(page);
    await page.waitForFunction(() => { const h = document.getElementById('oot-help'); return !h || !h.getClientRects().length; });
    // Find anything.
    await openHomeMenu(page);
    await page.locator('#home-action-sheet .oot-find-entry').click();
    await page.waitForSelector('#oot-find #fnd-input', { state: 'visible' });
    await page.fill('#oot-find #fnd-input', 'setlist');
    await page.waitForTimeout(600);
    checkLayer(await topLayer(page, '#oot-find'), k + ' Find anything');
    await page.locator('#oot-find .oot-close:visible, #oot-find [aria-label^="Close"]:visible').first().click();
    await J.closeOverlays(page);
    // My notifications.
    await openHomeMenu(page);
    await page.click('#home-menu-popup .hm-notif');
    await page.waitForSelector('#oot-prefs .np-close', { state: 'visible' });
    checkLayer(await topLayer(page, '#oot-prefs'), k + ' My notifications');
    await shots(page, 'phone-sideways-notifications-' + k);
    await page.click('#oot-prefs .np-close');
    await J.closeOverlays(page);
    // Turned back upright: the upright phone header is unchanged (142px on a phone this narrow).
    await page.setViewportSize({ width: h, height: w }); await page.waitForTimeout(400);
    await J.openTab(page, 'chat', '#chat-threads .chat-band-row');
    checkLayout(await layout(page), k + ' turned upright');
    assert.equal((await header(page)).height, 142, k + ' turned upright: the upright header size is unchanged');
    await ph.ctx.close();
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});
