// TABLETS (the bandleader, Dec 25: "We also need to make sure this is going to work on Android tablets and iPads.")
// An audit walk, not a test: the lesson band (Harbor Street Band) started, joined and lived in on tablets, then every
// tab, every ⋮ menu row, Help with a lesson playing, Find anything, Stage mode, Play along, the flyer editor, a gig
// offer, the invitation page and sign-in, photographed in dark and light and measured on each screen:
//   sideways scroll, things past the screen's edges, the open layer's close control (on screen and tappable), the tab
//   bar (on screen and tappable), text under 13 px and tap targets under 44 px (counted; compared with a phone).
// Rotation is a viewport swap on the same page (portrait ↔ landscape), with Stage mode, Play along and a ⋮ menu open.
//
// SIMULATED, NOT REAL TABLETS: Chromium with each tablet's screen, touch and user agent (Playwright's own device
// profiles, their pixel density unchanged). iPad Safari (WebKit), Add to Home Screen and real push need a real iPad.
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the lesson band's own shortcuts (lesson-band.mjs: emulator accounts, seedHistory's admin-written past, join
//     order, invitation links handed between devices, pictures through setInputFiles), on the film clock;
//   - rotating is page.setViewportSize (the app sees a resize, as on a real rotation, but the user agent stays the one
//     the device started with); light mode for pictures flips body.light through page.evaluate;
//   - the YouTube player is a stand-in (outside hosts are blocked), as in lyricsimport's LYI2;
//   - the measuring runs in the page (read-only page.evaluate).
// Run (private ports): npx firebase emulators:exec --config <cfg> --only firestore,auth --project demo-oot-workspace \
//   "node browser/tablet-walk.mjs <outdir>"      (TABLET_ONLY=quick for the tabs only; TABLET_ONLY=phone for phones held sideways)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openHomeMenu, PW } from './journeys.mjs';
import { lessonBand, CLOCK, PIER, BANDS, CAST } from './lesson-band.mjs';
import { clockScript } from './tutorial-kit.mjs';
import { songMenu } from './journeys.mjs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.env.TABLET_ONLY || '';
// TABLET_PARTS=menus,help,stage,play,flyer,join runs only those parts of the walk (all when unset).
const want = (x) => !process.env.TABLET_PARTS || process.env.TABLET_PARTS.split(',').includes(x);
if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
const testEnv = await initTestEnv();
const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
const browser = await chromium.launch();
configureHarness({ browser, origin: server.origin });
const J = journeys(() => server);
await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
const step = (m) => console.log('· ' + m);
const report = {};
process.on('exit', () => { try { fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1)); } catch (e) {} });

const dev = (name) => { const d = Object.assign({}, devices[name]); delete d.defaultBrowserType; return Object.assign(d, { timezoneId: 'America/Chicago', locale: 'en-US' }); };
// Each size, and which tablet (iPad or Android user agent) shows it.
export const SIZES = {
  'ipad-mini': ['ipad', 768, 1024], 'ipad-mini-land': ['ipad', 1024, 768],
  'ipad-pro11': ['ipad', 834, 1194], 'ipad-pro11-land': ['ipad', 1194, 834],
  'ipad-gen7': ['ipad', 810, 1080],
  'tab-s4': ['android', 712, 1138], 'tab-s4-land': ['android', 1138, 712],
  'android-800x1280': ['android', 800, 1280], 'android-1280x800': ['android', 1280, 800],
};
const YT_STUB = () => {
  window.__ytT = 0;
  window.YT = { Player: function (el, o) {
    const self = this; self.state = -1;
    self.getCurrentTime = () => window.__ytT; self.getPlayerState = () => self.state; self.getDuration = () => 100;
    self.playVideo = () => { self.state = 1; }; self.pauseVideo = () => { self.state = 2; }; self.seekTo = (s) => { window.__ytT = s; }; self.destroy = () => {};
    const f = document.createElement('div'); f.className = 'yt-stub'; f.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#1a1a1a;color:#aaa';
    f.textContent = '▶ (recording)'; el.appendChild(f);
    setTimeout(() => o.events.onReady({ target: self }), 0);
  } };
};
const init = (p) => p.addInitScript(YT_STUB);

// ── Measuring (read-only) ──
export const LINT = () => {
  const vw = innerWidth, vh = innerHeight;
  const shown = (e) => { if (!e || !e.isConnected) return false; const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && r.width > 1 && r.height > 1; };
  // Inside a scroller that clips sideways (a horizontal strip of chips), being past the edge is that strip's design.
  const clipped = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (/hidden|auto|scroll|clip/.test(o)) { const r = a.getBoundingClientRect(); if (r.left >= -1 && r.right <= vw + 1) return true; } } return false; };
  const words = (e) => (e.getAttribute('aria-label') || e.innerText || e.value || e.title || '').replace(/\s+/g, ' ').trim().slice(0, 36);
  const desc = (e) => e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList[0] ? '.' + e.classList[0] : '');
  const sideways = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > vw + 1;
  const off = [], tiny = new Map(), small = new Map();
  for (const e of document.querySelectorAll('body *')) {
    if (!shown(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) continue;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const ctl = e.matches('button, a[href], [role="button"], input:not([type="hidden"]), select, textarea');
    if ((own || ctl) && (r.right > vw + 1 || r.left < -1) && !clipped(e)) off.push(desc(e) + ' "' + words(e) + '" ' + Math.round(r.left) + '–' + Math.round(r.right));
    if (own) { const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 13) tiny.set(desc(e) + ' "' + e.textContent.trim().slice(0, 24) + '"', Math.round(fs * 10) / 10); }
    if (ctl && !e.disabled && (r.width < 44 || r.height < 44)) {
      // A small control with a bigger tap area around it (a 44 px ::before ring, or a padded label) counts as big enough.
      const ring = (() => { const x = document.elementFromPoint(Math.min(vw - 1, r.left + r.width / 2), Math.max(0, r.top - 4)); return !!(x && (x === e || e.contains(x))); })();
      if (!ring) small.set(desc(e) + ' "' + words(e) + '"', Math.round(r.width) + '×' + Math.round(r.height));
    }
  }
  const tabs = document.getElementById('tabs'), tb = document.getElementById('tb-home');
  let tabbar = null;
  if (tabs && shown(tabs)) {
    const r = tb.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    tabbar = { top: Math.round(tabs.getBoundingClientRect().top), bottom: Math.round(tabs.getBoundingClientRect().bottom), onScreen: tabs.getBoundingClientRect().bottom <= vh + 1, tappable: !!(hit && tabs.contains(hit)) };
  }
  const app = document.getElementById('app').getBoundingClientRect();
  return { vw, vh, sideways, app: [Math.round(app.left), Math.round(app.width)], tabbar, off: off.slice(0, 15), tinyCount: tiny.size, tiny: [...tiny].slice(0, 10).map(([k, v]) => v + 'px ' + k), smallCount: small.size, small: [...small].slice(0, 12).map(([k, v]) => v + ' ' + k) };
};
// The layer on top (a sheet, page or dialog), its box, and its close control: on screen and tappable?
export const TOP = () => {
  const SEL = '.oot-action-backdrop, .oot-sheet-ov, .ov, .modal.on, #oot-help, #oot-find, #oot-fb, #oot-onboard, #oot-stagemode, #oot-stageset, #oot-show, #oot-gc, #oot-flyer, #oot-pub, #oot-social, #oot-invite, #oot-media, #oot-links, #oot-prefs, #oot-roles, #oot-notice-sheet, #reh-sheet, #song-picker, #app-confirm.on, #oot-playalong, #oot-lyred, #oot-lyrtime, #oot-ios-install, #oot-alert-offer, #gig-detail-modal.on, #song-info-modal.on, #oot-whatsnew, #whats-new-overlay, [role="dialog"][aria-modal="true"]';
  const shown = (el) => { if (!el || !el.isConnected) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; };
  const L = Array.from(document.querySelectorAll(SEL)).filter(shown).filter((el, i, a) => !a.some((p) => p !== el && p.contains(el)));
  const z = (el) => parseInt(getComputedStyle(el).zIndex, 10) || 0;
  L.sort((a, b) => (z(a) - z(b)) || ((a.compareDocumentPosition(b) & 4) ? -1 : 1));
  let top = L[L.length - 1];
  if (!top) {
    // Anything else covering the tab bar: the fixed layer it belongs to.
    const tb = document.getElementById('tb-home'), tabs = document.getElementById('tabs');
    if (tb && tb.getClientRects().length) { const r = tb.getBoundingClientRect(); let h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (h && !tabs.contains(h)) { while (h.parentElement && h.parentElement !== document.body && getComputedStyle(h).position !== 'fixed') h = h.parentElement; top = h; } }
  }
  if (!top) return null;
  const vw = innerWidth, vh = innerHeight;
  let panel = top, best = 0;
  for (const c of top.querySelectorAll(':scope > *, :scope > * > *')) { const r = c.getBoundingClientRect(); if (shown(c) && r.width * r.height > best) { best = r.width * r.height; panel = c; } }
  const pr = panel.getBoundingClientRect();
  const xs = Array.from(top.querySelectorAll('.oot-close, [aria-label^="Close"], [aria-label^="close"], .onb-x, button')).filter((b) => shown(b) && (b.classList.contains('oot-close') || /^close/i.test(b.getAttribute('aria-label') || '') || b.classList.contains('onb-x') || /^[×✕✖⨯]$/.test((b.textContent || '').trim()) || /^‹/.test((b.textContent || '').trim())));
  let close = null;
  if (xs.length) {
    const b = xs[0], r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
    close = { label: (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 30), box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], onScreen: r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh, tappable: !!(hit && (hit === b || b.contains(hit))) };
  }
  const desc = (el) => el.id ? '#' + el.id : '.' + Array.from(el.classList).slice(0, 2).join('.');
  return { layer: desc(top), panel: [Math.round(pr.left), Math.round(pr.top), Math.round(pr.width), Math.round(pr.height)], panelInside: pr.left >= -1 && pr.right <= vw + 1 && pr.top >= -1, centred: Math.abs((pr.left + pr.right) / 2 - vw / 2) < 4, close };
};
async function measure(page, key) {
  await page.waitForTimeout(150);
  const m = await page.evaluate(LINT); m.top = await page.evaluate(TOP);
  report[key] = m;
  const flags = [];
  if (m.sideways) flags.push('SIDEWAYS');
  if (m.off.length) flags.push('OFF-EDGE ' + m.off.length);
  if (m.top && m.top.close && (!m.top.close.onScreen || !m.top.close.tappable)) flags.push('CLOSE ' + JSON.stringify(m.top.close));
  if (m.top && !m.top.panelInside) flags.push('PANEL ' + JSON.stringify(m.top.panel));
  if (!m.top && m.tabbar && (!m.tabbar.onScreen || !m.tabbar.tappable)) flags.push('TABBAR ' + JSON.stringify(m.tabbar));
  console.log('  ' + key + (flags.length ? '  ⚠ ' + flags.join(' | ') : '  ok') + '  (tiny ' + m.tinyCount + ', small taps ' + m.smallCount + ')');
  return m;
}
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
async function shot(page, name, themes = ['dark']) {
  await page.waitForTimeout(500);
  await hideToast(page);
  for (const th of themes) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), th === 'light');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, name + '-' + th + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
async function look(page, key, themes) { const m = await measure(page, key); await shot(page, key, themes); return m; }
async function size(page, k) { const [, w, h] = SIZES[k]; await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(600); }
const phoneBack = async (page, wait = 500) => { await page.goBack({ waitUntil: 'commit', timeout: 3000 }).catch(() => {}); await page.waitForTimeout(wait); };
async function clearAll(page) {
  for (let i = 0; i < 6; i++) {
    const t = await page.evaluate(TOP); if (!t) return;
    if (t.close && t.close.tappable) { const [x, y, w, h] = t.close.box; await page.mouse.click(x + w / 2, y + h / 2); }
    else await phoneBack(page, 300);
    await page.waitForTimeout(450);
    if (await page.locator('#app-confirm-ok:visible', { hasText: /discard/i }).count()) await page.click('#app-confirm-ok');
  }
  await J.closeOverlays(page).catch(() => {});
}

const TABS = [['home', '#home-menu-btn'], ['cal', '#sc-cal .dc'], ['songs', '#library-list'], ['sets', '#setlists-menu-btn'], ['chat', '#chat-threads .chat-band-row'], ['band', '#band-roster-menu-btn'], ['pay', '#pay-menu-btn']];
const KEBAB = { home: '#home-menu-btn', cal: '#cal-viewbar .cal-more', songs: '#songs-menu-btn, #song-search-filter-btn', sets: '#setlists-menu-btn', chat: '#chat-menu-btn', band: '#band-roster-menu-btn', pay: '#pay-menu-btn' };
const SKIP = /sign out|delete|leave|remove|switch account|fill practice|reset|cancel gig|beta dashboard|preview tutorials|clear |export|create another band|switch band|archive|stop |log out|end beta|download|print/i;
async function tab(page, id) {
  await clearAll(page);
  // A panel shown inside a tab (Calendar's Rehearsal proposals): its own ×, as a person would.
  for (const x of await page.locator('.sc.on [aria-label^="Close"]:visible, .sc.on .oot-close:visible').all()) await x.click({ timeout: 2000 }).catch(() => {});
  await J.openTab(page, id, TABS.find((t) => t[0] === id)[1]); await page.evaluate(() => { const sc = document.querySelector('.sc.on'); if (sc) sc.scrollTop = 0; }); }
async function openMenu(page, id) {
  await tab(page, id);
  await page.locator(KEBAB[id]).filter({ visible: true }).first().click();
  await page.waitForSelector('.oot-action-backdrop .oot-action-sheet', { state: 'visible', timeout: 5000 });
  await page.waitForTimeout(350);
  const admin = page.locator('.oot-action-sheet details:not([open]) > summary');
  if (await admin.count()) await admin.first().click().catch(() => {});
}
const rowLabels = (page) => page.evaluate(() => { const sh = Array.from(document.querySelectorAll('.oot-action-backdrop .oot-action-sheet')).pop(); return sh ? Array.from(sh.querySelectorAll('.songs-sheet-btn, .cal-ev-item')).filter((b) => b.offsetParent).map((b) => (b.querySelector('.songs-sheet-btn-label') || b).textContent.replace(/\s+/g, ' ').trim()) : []; });

/** Every row of every tab's ⋮ menu: open it, measure and photograph what opened, close it with its own control. */
async function walkMenus(page, who, k) {
  for (const [id] of TABS) {
    try { await openMenu(page, id); } catch (e) { console.log('  (menu ' + id + ': ' + e.message.split('\n')[0] + ')'); await clearAll(page); continue; }
    await look(page, `${k}-${who}-menu-${id}`);
    const labels = [...new Set((await rowLabels(page)).map((l) => l.replace(/\s*\d+$/, '')))].filter((l) => !SKIP.test(l));
    for (const label of labels) {
      try {
        await openMenu(page, id);
        const row = page.locator('.oot-action-sheet .songs-sheet-btn:visible, .oot-action-sheet .cal-ev-item:visible').filter({ hasText: label }).first();
        if (!(await row.count())) continue;
        await row.scrollIntoViewIfNeeded({ timeout: 3000 });
        await row.click({ timeout: 3000 });
        await page.waitForTimeout(1200);
        const name = `${k}-${who}-${id}-` + label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
        await look(page, name);
      } catch (e) { console.log('  (row ' + id + ' → ' + label + ': ' + e.message.split('\n')[0] + ')'); }
      await clearAll(page);
    }
  }
}

// ── 1. The lesson band, started and joined on tablets ──
step('Pat starts Harbor Street Band on an iPad Pro 11 (portrait); Sam joins on a Galaxy Tab S4; the others on phones');
// TABLET_ONLY=phone: the same walk on phones held sideways (TABLET-ROTATE: the installed app may turn, Dec 25).
const PHONE = ONLY === 'phone';
const pat = await J.phone('TAB-pat', [], clockScript(CLOCK), dev(PHONE ? 'iPhone 13' : 'iPad Pro 11'));
const sam = await J.phone('TAB-sam', [], clockScript(CLOCK), dev(PHONE ? 'Pixel 7' : 'Galaxy Tab S4'));
for (const s of [pat, sam]) { s.page.setDefaultTimeout(10000); await init(s.page); s.page.on('dialog', (d) => d.dismiss().catch(() => {})); }
const p = pat.page, s = sam.page;
await lessonBand(J, testEnv, { pat, sam }, { trio: false });
step('band ready');

// ── PROPOSAL pictures only (TABLET_ONLY=proposal): TABLET-LAYOUT-APP, a wider app column on tablets, NOT applied to
// the app. The style below is injected into the test page for the pictures (SHORTCUT: page.addStyleTag); each tab is
// photographed as it is now and as proposed, side by side, at the same sizes.
if (PHONE) {
  Object.assign(SIZES, { 'phone-844x390': ['ipad', 844, 390], 'phone-390x844': ['ipad', 390, 844], 'phone-915x412': ['android', 915, 412], 'phone-412x915': ['android', 412, 915] });
  for (const [page, who, k, up] of [[p, 'owner', 'phone-844x390', 'phone-390x844'], [s, 'member', 'phone-915x412', 'phone-412x915']]) {
    step(who + ' on a phone held sideways, ' + k);
    await size(page, k);
    for (const [id] of TABS) { await tab(page, id); await look(page, `${k}-tab-${id}`, ['dark', 'light']);
      const h = await page.evaluate(() => { const sc = document.querySelector('.sc.on'); const he = sc && sc.querySelector('.oot-hero-tab, #songs-hero'); if (!he) return null; const lg = he.querySelector('img'); const r = he.getBoundingClientRect(); return { hero: [Math.round(r.top), Math.round(r.height)], logo: lg && getComputedStyle(lg).width, logoCls: lg && lg.className, tabsTop: Math.round(document.getElementById('tabs').getBoundingClientRect().top) }; });
      console.log('  hero ' + k + ' ' + id + ' ' + JSON.stringify(h));
      if (id === 'chat') console.log('  chat rows ' + k + ' ' + JSON.stringify(await page.evaluate(() => { const t = document.getElementById('chat-threads'); let sc = t; while (sc && sc.scrollHeight <= sc.clientHeight + 1) sc = sc.parentElement; return { rows: Array.from(t.children).map((c) => Math.round(c.getBoundingClientRect().height)), scroller: sc && (sc.id || sc.className), oy: sc && getComputedStyle(sc).overflowY }; })));
      if (id === 'cal') console.log('  cal pills ' + k + ' ' + JSON.stringify(await page.evaluate(() => { const h = document.getElementById('calendar-hero').getBoundingClientRect(); return [...document.querySelectorAll('#calendar-hero .cal-next-compact:not([hidden])')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.top - h.top), Math.round(r.bottom - h.top), Math.round(h.height)]; }); }))); }
    await openMenu(page, 'home'); await look(page, `${k}-home-menu`, ['dark', 'light']); await clearAll(page);
    if (want('menus')) await walkMenus(page, who, k);
    // Turned while a ⋮ menu is open, then back.
    await size(page, up); await openMenu(page, 'home'); await size(page, k); await look(page, `${k}-home-menu-turned`); await size(page, up); await look(page, `${up}-home-menu-turned-back`); await clearAll(page); await size(page, k);
    try {
      await openMenu(page, 'home');
      await page.click('#home-menu-popup .hm-help');
      await page.waitForSelector('#oot-help .hlp-overview', { state: 'visible' });
      await look(page, `${k}-help`, ['dark', 'light']);
      await page.click('#oot-help .hlp-overview');
      await page.waitForSelector('#oot-help video', { timeout: 15000 });
      await page.evaluate(() => { const v = document.querySelector('#oot-help video'); v.muted = true; return v.play().catch(() => {}); });   // SHORTCUT: muted autoplay
      await page.waitForTimeout(1500);
      const v = await page.evaluate(() => { const v = document.querySelector('#oot-help video'), r = v.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
      console.log('  lesson video ' + k + ' ' + JSON.stringify(v)); report['lesson-video-' + k] = v;
      await look(page, `${k}-lesson-playing`, ['dark', 'light']);
      await clearAll(page);
      await openMenu(page, 'home');
      await page.locator('#home-action-sheet .oot-find-entry').click();
      await page.waitForSelector('#oot-find #fnd-input');
      await page.fill('#oot-find #fnd-input', 'stage');
      await page.waitForTimeout(800);
      await look(page, `${k}-find`, ['dark', 'light']);
      await clearAll(page);
      await tab(page, 'sets');
      const card = page.locator('#sll .slc').first();
      if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
      await look(page, `${k}-setlist-open`, ['dark', 'light']);
      await page.locator('.setlist-expanded-kebab').first().click();
      await page.waitForSelector('.oot-action-backdrop .oot-action-sheet');
      await look(page, `${k}-setlist-menu`);
      await page.locator('.oot-action-backdrop .songs-sheet-x').first().click();
      await page.locator('#sc-sets .sl-stage-go').first().click();
      await page.waitForSelector('#oot-stagemode', { state: 'visible' }); await page.waitForTimeout(1200);
      await look(page, `${k}-stage`);
      console.log('  stage ' + k + ' ' + JSON.stringify(await page.evaluate(() => { const b = document.querySelector('#oot-stagemode .sm-body'); const bx = document.querySelector('#oot-stagemode .sc-box'); const n = document.querySelector('#oot-stagemode .sm-num'); return { body: [b.scrollHeight, b.clientHeight, b.scrollTop, b.className], box: bx && [getComputedStyle(bx).width, Math.round(bx.getBoundingClientRect().bottom)], bodyBottom: Math.round(b.getBoundingClientRect().bottom), num: n && [Math.round(n.getBoundingClientRect().top), getComputedStyle(n).display] }; })));
      await clearAll(page);
      await tab(page, 'cal');
      await J.toMonth(page, PIER.months);
      await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + PIER.day + '$') }) }).first().click();
      await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
      await look(page, `${k}-cal-day`, ['dark', 'light']);
      await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
      await page.waitForSelector('#gig-detail-modal.on');
      await look(page, `${k}-gig-page`, ['dark', 'light']);
      if (await page.locator('#gig-detail-modal.on #r366-gig-flyer').isVisible()) {
        await page.click('#r366-gig-flyer');
        await page.waitForSelector('#oot-flyer .fly-canvas, #oot-flyer[data-view="saved"] .fly-saved-img', { timeout: 20000 });
        await page.waitForTimeout(1500);
        await look(page, `${k}-flyer`, ['dark', 'light']);
      }
      await clearAll(page);
      await tab(page, 'chat'); await J.openBandChat(page); await look(page, `${k}-band-chat`, ['dark', 'light']);
      await clearAll(page); await page.goBack().catch(() => {}); await page.waitForTimeout(500);
    } catch (e) { console.log('  (' + k + ' screens: ' + e.message.split('\n')[0] + ')'); await clearAll(page); }
  }
  if (!want('join')) { step('done'); process.exit(0); }
  step('invitation, join and sign-in on phones held sideways');
  const link = await J.inviteLink(p);
  const ro = await J.phone('TAB-rosa', [], null, Object.assign(dev('iPhone 13'), { viewport: { width: 844, height: 390 } }));
  await ro.page.goto(link);
  await ro.page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && /^(invite|join)$/.test(o.getAttribute('data-onb')); }, null, { timeout: 15000 });
  await look(ro.page, 'phone-844x390-invite', ['dark', 'light']);
  await ro.page.click('#oot-onboard .onb-go-create');
  await J.waitOnb(ro.page, 'create-account');
  await look(ro.page, 'phone-844x390-create-account', ['dark', 'light']);
  await J.createAccount(ro.page, 'Rosa Diaz', 'rosa-side@example.test');
  await J.waitOnb(ro.page, 'join');
  await look(ro.page, 'phone-844x390-join', ['dark', 'light']);
  await ro.page.click('#oot-onboard .onb-join');
  await J.waitOnb(ro.page, 'none', 20000);
  await J.homeShows(ro.page, BANDS.harbor.name);
  await look(ro.page, 'phone-844x390-joined-home');
  await ro.ctx.close();
  const ed = await J.phone('TAB-signin', [], clockScript(CLOCK), Object.assign(dev('Pixel 7'), { viewport: { width: 915, height: 412 } }));
  await ed.page.goto(J.appUrl());
  await J.waitOnb(ed.page, 'welcome');
  await look(ed.page, 'phone-915x412-welcome', ['dark', 'light']);
  await ed.page.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(ed.page, 'sign-in');
  await look(ed.page, 'phone-915x412-signin', ['dark', 'light']);
  await ed.page.fill('#oot-onboard .onb-email', CAST.pat.email);
  await ed.page.fill('#oot-onboard .onb-password', PW);
  await ed.page.click('#oot-onboard .onb-submit');
  await J.waitOnb(ed.page, 'none', 20000);
  await J.homeShows(ed.page, BANDS.harbor.name);
  await look(ed.page, 'phone-915x412-signed-in-home');
  await ed.ctx.close();
  step('done');
  process.exit(0);
}

if (ONLY === 'proposal') {
  const WIDE = '@media (min-width:700px){#app{max-width:min(720px,100vw - 48px)}}';
  for (const [page, k] of [[p, 'ipad-pro11'], [p, 'ipad-pro11-land'], [s, 'tab-s4-land']]) {
    await size(page, k);
    for (const [id] of TABS) {
      await tab(page, id);
      await shot(page, `proposal-${k}-${id}-now`, ['dark', 'light']);
      const st = await page.addStyleTag({ content: WIDE });
      await page.waitForTimeout(500);
      await measure(page, `proposal-${k}-${id}-wide`);
      await shot(page, `proposal-${k}-${id}-wide`, ['dark', 'light']);
      await st.evaluate((e) => e.remove());
    }
  }
  // The same seven tabs measured at a phone's size (412 × 915), to tell tablet-only problems from app-wide ones.
  await p.setViewportSize({ width: 412, height: 915 }); await p.waitForTimeout(600);
  for (const [id] of TABS) { await tab(p, id); await measure(p, `phone-ref-tab-${id}`); }
  process.exit(0);
}

// ── 2. Every size: the seven tabs, dark and light ──
for (const k of (process.env.TABLET_SKIP === 'sizes' ? [] : Object.keys(SIZES))) {
  const page = SIZES[k][0] === 'ipad' ? p : s;
  step(k + ' (' + SIZES[k][1] + '×' + SIZES[k][2] + ')');
  await size(page, k);
  for (const [id] of TABS) { await tab(page, id); await look(page, `${k}-tab-${id}`, ['dark', 'light']); }
  await openMenu(page, 'home'); await look(page, `${k}-home-menu`, ['dark', 'light']);
  await clearAll(page);
}
if (ONLY === 'quick') process.exit(0);

// ── 3. Deep walk: every ⋮ row (Pat, owner, iPad Pro 11 landscape; Sam, member, Galaxy Tab S4 portrait) ──
if (want('menus')) {
for (const [page, who, k] of [[p, 'owner', 'ipad-pro11-land'], [s, 'member', 'tab-s4']]) {
  step('⋮ menus: ' + who + ' on ' + k);
  await size(page, k);
  await walkMenus(page, who, k);
}

}
// ── 4. Screens reached from cards and lists, at the two extremes and through rotation ──
async function rotateLook(page, base, kPortrait, kLand) {
  await size(page, kLand); await look(page, base + '-' + kLand, ['dark', 'light']);
  await size(page, kPortrait); await look(page, base + '-' + kPortrait, ['dark', 'light']);
}
if (want('help')) {
step('Help: a lesson playing; Find anything');
for (const [page, kp, kl] of [[p, 'ipad-mini', 'ipad-mini-land'], [s, 'tab-s4', 'tab-s4-land']]) {
  await size(page, kp);
  await openMenu(page, 'home');
  await page.click('#home-menu-popup .hm-help');
  await page.waitForSelector('#oot-help .hlp-overview', { state: 'visible' });
  await rotateLook(page, 'help', kp, kl);
  await page.click('#oot-help .hlp-overview');
  await page.waitForSelector('#oot-help video', { timeout: 15000 });
  await page.waitForFunction(() => { const v = document.querySelector('#oot-help video'); return v && v.readyState >= 1; }, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => { const v = document.querySelector('#oot-help video'); v.muted = true; return v.play().catch(() => {}); });   // SHORTCUT: muted autoplay
  await page.waitForTimeout(1500);
  for (const k of [kl, kp]) {
    await size(page, k);
    const v = await page.evaluate(() => { const v = document.querySelector('#oot-help video'), r = v.getBoundingClientRect(); return { box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], playing: !v.paused && v.currentTime > 0, vw: innerWidth, vh: innerHeight }; });
    report['lesson-video-' + k] = v; console.log('  lesson video ' + k + ' ' + JSON.stringify(v));
    await look(page, 'lesson-playing-' + k, ['dark', 'light']);
  }
  await clearAll(page);
  await openMenu(page, 'home');
  await page.locator('#home-action-sheet .oot-find-entry').click();
  await page.waitForSelector('#oot-find #fnd-input');
  await page.fill('#oot-find #fnd-input', 'stage');
  await page.waitForTimeout(800);
  await rotateLook(page, 'find', kp, kl);
  await clearAll(page);
}

}
if (want('stage')) {
step('Stage mode (on a setlist), rotated while open');
async function setlistMenu(page, label) {
  await tab(page, 'sets');
  const card = page.locator('#sll .slc').first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.waitForSelector('.oot-action-backdrop .oot-action-sheet');
  await look(page, 'setlist-menu-' + (await page.evaluate(() => innerWidth)));
  if (label === 'Stage mode') { await page.locator('.oot-action-backdrop .songs-sheet-x').first().click(); await page.locator('#sc-sets .sl-stage-go').first().click(); return; }
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}
for (const [page, kp, kl] of [[p, 'ipad-pro11', 'ipad-pro11-land'], [s, 'tab-s4', 'tab-s4-land'], [p, 'ipad-mini', 'ipad-mini-land'], [s, 'android-800x1280', 'android-1280x800']]) {
  await size(page, kl);
  await setlistMenu(page, 'Stage mode');
  await page.waitForSelector('#oot-stagemode', { state: 'visible' });
  await page.waitForTimeout(1200);
  await look(page, 'stage-' + kl);
  await size(page, kp); await look(page, 'stage-' + kp);
  await size(page, kl); await look(page, 'stage-back-to-' + kl);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500);
  await clearAll(page);
}

}
if (want('play')) {
step('Play along: a band song with words and a recording (added through Song details), rotated while open');
await size(p, 'ipad-pro11');
await tab(p, 'songs');
await p.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
await p.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
await p.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
await look(p, 'song-add-ipad-pro11');
await p.fill('#si-title-edit', 'Tablet Tide (fictional)');
await p.fill('#si-artist-edit', 'The Tidewaters');
await p.fill('#si-yt', 'https://www.youtube.com/watch?v=tabletTide1');
await p.click('#si-save-btn');
await p.waitForFunction(() => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes('Tablet Tide')), null, { timeout: 15000 });
await p.locator('#library-list .song-lib-card', { hasText: 'Tablet Tide' }).first().click();
await p.waitForSelector('#song-info-modal.on #si-facts');
await look(p, 'song-details-ipad-pro11');
await songMenu(p, '.sd-lyr-add');
await p.waitForSelector('#oot-lyred .lyr-text');
await look(p, 'lyrics-editor-ipad-pro11');
await p.fill('#oot-lyred .lyr-text', '[Verse 1]\nThe tide comes in along the pier\nThe gulls are calling, summer\'s here\n\n[Chorus]\nHold the line, hold the light\nHarbor Street on a Friday night');
await p.click('#oot-lyred .lyr-save');
await waitForToast(p, (t) => /^Lyrics saved/.test(t.text));
for (const [kp, kl] of [['ipad-pro11', 'ipad-pro11-land'], ['ipad-mini', 'ipad-mini-land']]) {
  await size(p, kl);
  await songMenu(p, '.sd-lyr-play');
  await p.waitForSelector('#oot-playalong .yt-stub');
  if (await p.locator('#oot-playalong .pa-even:visible').count()) await p.click('#oot-playalong .pa-even');
  await p.waitForTimeout(800);
  await look(p, 'playalong-' + kl);
  await size(p, kp); await look(p, 'playalong-' + kp);
  const x = p.locator('#oot-playalong .oot-close:visible, #oot-playalong [aria-label^="Close"]:visible').first();
  if (await x.count()) await x.click(); else await phoneBack(p);
  await p.waitForTimeout(500);
}
await clearAll(p);

}
if (want('flyer')) {
step('The flyer editor (the next gig, Pier Street Social), both orientations');
for (const [page, kp, kl] of [[p, 'ipad-pro11', 'ipad-pro11-land'], [s, 'tab-s4', 'tab-s4-land']]) {
  await size(page, kp);
  await tab(page, 'cal');
  await J.toMonth(page, PIER.months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + PIER.day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await look(page, 'cal-day-' + kp);
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on');
  await rotateLook(page, 'gig-page', kp, kl);
  if (await page.locator('#gig-detail-modal.on #r366-gig-flyer').isVisible()) {   // a musician has no Make a flyer
    await page.click('#r366-gig-flyer');
    await page.waitForSelector('#oot-flyer .fly-canvas, #oot-flyer[data-view="saved"] .fly-saved-img', { timeout: 20000 });
    await page.waitForTimeout(1500);
    await rotateLook(page, 'flyer', kp, kl);
  }
  await clearAll(page);
}

}

if (want('join')) {
step('The invitation page and joining, on an iPad mini held sideways; sign-in on an Android tablet held sideways');
const link = await J.inviteLink(p);
const rosa = await J.phone('TAB-rosa', [], clockScript(CLOCK), dev('iPad Mini landscape'));
await rosa.page.goto(link);
await rosa.page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && /^(invite|join)$/.test(o.getAttribute('data-onb')); }, null, { timeout: 15000 });
await look(rosa.page, 'invite-ipad-mini-land', ['dark', 'light']);
await rosa.page.setViewportSize({ width: 768, height: 1024 }); await look(rosa.page, 'invite-ipad-mini', ['dark', 'light']);
await rosa.page.setViewportSize({ width: 1024, height: 768 });
await rosa.page.click('#oot-onboard .onb-go-create');
await J.waitOnb(rosa.page, 'create-account');
await look(rosa.page, 'create-account-ipad-mini-land', ['dark', 'light']);
await rosa.ctx.close();
const ed = await J.phone('TAB-signin', [], clockScript(CLOCK), dev('Nexus 10 landscape'));
await ed.page.goto(J.appUrl());
await J.waitOnb(ed.page, 'welcome');
await look(ed.page, 'welcome-android-1280x800', ['dark', 'light']);
await ed.page.click('#oot-onboard .onb-go-signin');
await J.waitOnb(ed.page, 'sign-in');
await look(ed.page, 'signin-android-1280x800', ['dark', 'light']);
await ed.page.fill('#oot-onboard .onb-email', CAST.pat.email);
await ed.page.fill('#oot-onboard .onb-password', PW);
await ed.page.click('#oot-onboard .onb-submit');
await J.waitOnb(ed.page, 'none', 20000);
await J.homeShows(ed.page, BANDS.harbor.name);
await look(ed.page, 'signed-in-home-android-1280x800');
await ed.ctx.close();
}
step('done');
await browser.close(); await server.close(); await testEnv.cleanup();
process.exit(0);
