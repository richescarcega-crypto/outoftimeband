// Browser tests CLOSE-BACK-ALL (the bandleader, Dec 25): every full page, sheet, menu and dialog has a predictable way
// out (the standard × top right, or ‹ Back top left inside a flow), the phone's Back closes exactly one layer, rapid
// Backs never leave the app while something is open, and closing a screen opened from a ⋮ menu returns to that menu,
// still open and where it was scrolled ("i should be taken back to the open menu where i navigated from").
//
// The walk: every row of every tab's ⋮ menu, as the bandleader (owner) and as a musician (member), plus the screens
// reached from cards, notices and lists (gig details, the Calendar day panel, a song, a setlist, a chat thread, a mate,
// the Pay log, Help and its lesson player, Send feedback), plus Create another band and Switch band. For each screen it
// records the kind of layer, its close control (which, where, how big), what one Back does, and the history length.
// Run with OOT_WRITE_CLOSEBACK_SAMPLES=1, the walk is written to docs/audit/2026-11-29-app-audit/samples/close-back/
// (walk-<phase>.json and phone-size screenshots, dark and light); CLOSE-BACK-AUDIT.md is the table made from it.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones emulated with Playwright (412 × 860); `samples=1` stands for
//     the staging flag, and the practice band is filled with Home ⋮ → Admin → Fill practice band, as on staging;
//   - the phone's Back button and edge swipe are Playwright's page.goBack() (the history step Android's Back takes);
//     Chrome's rule that skips history entries a page adds without a tap can't be driven from Playwright, so the
//     test reads the app's own count of entries it added outside a tap (OOT_BACK._stats().gestureFree, read-only);
//   - which layers are on screen, the history length and the close control's box are read with read-only
//     page.evaluate calls; nothing is called or changed through page.evaluate except hiding the toast for pictures
//     and switching dark/light for the light pictures (a person uses Home ⋮ → Display mode).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const WRITE = process.env.OOT_WRITE_CLOSEBACK_SAMPLES === '1';
const OUT = WRITE ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'close-back') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-closeback-'));
const PHASE = process.env.OOT_CLOSEBACK_PHASE || 'after';   // 'before' when the walk runs against the previous build
const STRICT = PHASE !== 'before';
const BAND = 'Fictional Fridays Practice';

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

// ── What is on screen (read-only) ──
// The layers over the tab, bottom to top, found the same way in the previous build (no app helper needed), with the
// top one's close control: the standard × (.oot-close), any other ×, or a ‹ Back.
const snap = (page) => page.evaluate(() => {
  const SEL = '.oot-action-backdrop, .oot-sheet-ov, .ov.on, #oot-help, #oot-find, #oot-fb, #oot-onboard, #oot-stage, #oot-stagemode, #oot-stageset, #oot-show, #oot-gc, #oot-flyer, #oot-flyer-view, #oot-pub, #oot-social, #oot-invite, #oot-media, #oot-links, #oot-prefs, #oot-roles, #oot-tonight, #oot-notice-sheet, #reh-sheet, #song-picker, #share-chooser-overlay, #app-confirm, #app-prompt, #oot-legal, #oot-share-pv, [data-oot-layer]';
  const shown = (el) => { if (!el || !el.isConnected) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0 && !(window.OOT_BACK && OOT_BACK.closingNow && OOT_BACK.closingNow(el)); };
  const found = Array.from(document.querySelectorAll(SEL));
  // …and any other fixed layer straight under <body> covering a third of the screen or more, or a modal dialog.
  for (const el of document.body.children) { if (/^(app|app-toast|app-banner|update-banner|force-update-banner|stuck-update-banner|oot-trail-back|oot-offline-note|push-soft-prompt)$/.test(el.id || '') || found.includes(el) || /^(SCRIPT|STYLE|LINK)$/.test(el.tagName)) continue;
    const cs = getComputedStyle(el); if (cs.position !== 'fixed' || cs.pointerEvents === 'none' || parseFloat(cs.opacity) === 0 || !shown(el)) continue;
    const r = el.getBoundingClientRect(); if (r.width * r.height >= innerWidth * innerHeight * 0.3 || el.getAttribute('aria-modal') === 'true') found.push(el); }
  let L = found.filter((el) => { if (!shown(el)) return false; for (let p = el.parentElement; p; p = p.parentElement) if (found.includes(p) && shown(p)) return false; return true; });
  const z = (el) => parseInt(getComputedStyle(el).zIndex, 10) || 0;
  L.sort((a, b) => (z(a) - z(b)) || ((a.compareDocumentPosition(b) & 4) ? -1 : 1));
  const desc = (el) => el ? (el.id ? '#' + el.id : '.' + Array.from(el.classList).slice(0, 2).join('.')) : null;
  const top = L[L.length - 1] || null;
  const on = document.querySelector('.sc.on');
  const drawer = document.getElementById('cal-drawer'), thread = document.getElementById('chat-thread-screen');
  const out = { n: L.length, layers: L.map(desc), top: desc(top), kind: null, title: '', ctl: null, others: 0, tab: on ? on.id.replace(/^sc-/, '') : '', len: history.length, url: location.href,
    drawer: shown(drawer) && drawer.getBoundingClientRect().height > 40, thread: shown(thread), depth: window.OOT_BACK ? OOT_BACK.depth() : null, returned: !!(top && top.getAttribute('data-oot-returned')), menu: !!(top && top.classList.contains('oot-action-backdrop') && top.querySelector('.songs-sheet-btn, .cal-ev-item')) };
  if (!top) return out;
  const vw = innerWidth, vh = innerHeight;
  // The visible panel: the biggest shown child box (the sheet inside a backdrop), or the layer itself.
  let panel = top, best = 0;
  for (const c of top.querySelectorAll(':scope > *, :scope > * > *')) { const r = c.getBoundingClientRect(); const a = r.width * r.height; if (shown(c) && a > best && r.width > vw * 0.5) { best = a; panel = c; } }
  const pr = panel.getBoundingClientRect();
  const tr = top.getBoundingClientRect(), tcs = getComputedStyle(top), m = /rgba?\(([^)]+)\)/.exec(tcs.backgroundColor), alpha = m ? (m[1].split(',')[3] === undefined ? 1 : parseFloat(m[1].split(',')[3])) : 0;
  const opaque = (alpha >= 0.9 || (tcs.backgroundImage && tcs.backgroundImage !== 'none')) && tr.top <= 12 && tr.height >= vh - 24;
  out.kind = opaque ? 'full page' : (pr.top <= 12 && pr.height >= vh - 24) ? 'full page' : (pr.bottom >= vh - 40 && pr.top > 40) ? 'bottom sheet' : (pr.height >= vh * 0.75) ? 'sheet (tall)' : 'dialog';
  const h = top.querySelector('h1, h2, h3, .songs-sheet-title, .sv-title, .mot, .hlp-title, .onb-title, [class*="title"]');
  out.title = h ? h.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) : (top.getAttribute('aria-label') || '');
  const btns = Array.from(top.querySelectorAll('button, [role="button"], a')).filter((b) => shown(b) && b.getBoundingClientRect().width > 0);
  const isX = (b) => b.classList.contains('oot-close') || /^close/i.test(b.getAttribute('aria-label') || '') || /^[×✕✖⨯]$/.test((b.textContent || '').trim());
  const isBack = (b) => /^(‹|←|<)\s*back/i.test((b.textContent || '').trim()) || /^‹/.test((b.textContent || '').trim()) || /^back( to|$)/i.test(b.getAttribute('aria-label') || '');
  const isCancel = (b) => /^(cancel|not now|keep editing|close)$/i.test((b.textContent || '').trim());
  const bks = btns.filter(isBack), xs = btns.filter((b) => isX(b) && !isBack(b)).sort((a, b) => (b.classList.contains('oot-close') ? 1 : 0) - (a.classList.contains('oot-close') ? 1 : 0)), cancels = btns.filter(isCancel);
  const pick = (b, kind) => { const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2;
    // The tap area: the point 1 px outside the drawn button (where the 44 px ring is) still lands on it.
    const ring = (() => { const e = document.elementFromPoint(Math.min(vw - 1, r.right + 1), r.top + r.height / 2); return !!(e && (e === b || b.contains(e))); })();
    return { kind, std: b.classList.contains('oot-close'), label: (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), ring,
      where: (cx > vw * 0.6 ? 'right' : cx < vw * 0.4 ? 'left' : 'middle') + ' ' + ((r.top - Math.max(0, pr.top)) < 110 ? 'top' : 'lower'), sel: desc(b) }; };
  out.ctl = xs.length ? pick(xs[0], 'x') : bks.length ? pick(bks[0], 'back') : cancels.length ? pick(cancels[0], 'cancel') : null;
  out.others = Math.max(0, xs.length - 1);
  return out;
});
const stats = (page) => page.evaluate(() => (window.OOT_BACK ? OOT_BACK._stats() : null));
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { if (!WRITE) return; await hideToast(page); await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, PHASE + '-' + name + '.png') }); };
/** The phone's Back (one history step, as Android's Back and the edge swipe take). */
const phoneBack = async (page, wait = 650) => { await page.goBack({ waitUntil: 'commit', timeout: 3000 }).catch(() => {}); await page.waitForTimeout(wait); };
const stillInApp = (page) => /\?accounts=1/.test(page.url());
async function setTheme(page, light) {
  await page.evaluate((l) => { document.body.classList.toggle('light', l); try { localStorage.setItem('oot_display_mode', l ? 'light' : 'dark'); } catch (e) {} }, light);
}

/** Sheets and overlays still in the page after their layer closed: hidden, not tappable, or covered (read-only). A
 *  closed layer must leave nothing behind (a hidden ⋮ sheet whose × can't be tapped got a walk stuck, Dec 25). */
const leftovers = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.oot-action-backdrop, #oot-stagemode, #oot-stageset, #oot-stage')).filter((el) => {
  const cs = getComputedStyle(el), b = el.getBoundingClientRect();
  if (cs.display === 'none' || cs.visibility === 'hidden' || !b.width || !b.height || cs.pointerEvents === 'none') return true;
  const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  return !hit || !el.contains(hit);
}).map((el) => '#' + (el.id || el.className)));

// Rows that do something a walk must not (or that other tests cover): sign out, delete, leave, reset, switch account.
const SKIP = /sign out|delete|leave|remove|switch account|fill practice|reset|cancel gig|beta dashboard|preview tutorials|clear |export|create another band|switch band|archive|stop |log out|end beta/i;
const KEBAB = { home: '#home-menu-btn', cal: '#cal-viewbar .cal-more', songs: '#songs-menu-btn, #song-search-filter-btn', sets: '#setlists-menu-btn', chat: '#chat-menu-btn', band: '#band-roster-menu-btn', pay: '#pay-menu-btn' };
const READY = { home: '#home-menu-btn', cal: '#cal-viewbar .cal-more', songs: '#song-search', sets: '#setlists-menu-btn', chat: '#chat-menu-btn', band: '#band-roster-menu-btn', pay: '#pay-menu-btn' };

async function toTab(page, tab) {
  // Close whatever is open with Back first (a person would), then tap the tab.
  for (let i = 0; i < 6 && (await snap(page)).n; i++) await phoneBack(page, 400);
  await clearByTap(page);
  await J.openTab(page, tab, READY[tab]);
}
/** Whatever Back left open (the previous build ignores Back on some screens): its own × or ‹ Back, as a person would. */
async function clearByTap(page) {
  for (let i = 0; i < 5; i++) {
    const w = await snap(page); if (!w.n) return;
    const c = page.locator(w.top + ' .oot-close:visible, ' + w.top + ' [aria-label^="Close"]:visible, ' + w.top + ' .onb-back:visible, ' + w.top + ' .onb-x:visible').first();
    if (await c.count()) await c.click({ timeout: 2000 }).catch(() => {}); else await page.mouse.click(5, 5);
    await page.waitForTimeout(500);
    if (await page.locator('#app-confirm-ok:visible', { hasText: /discard/i }).count()) await page.click('#app-confirm-ok');
  }
}
async function openMenu(page, tab) {
  const w = await snap(page);
  if (w.n || w.tab !== tab) await toTab(page, tab);
  const k = page.locator(KEBAB[tab]).filter({ visible: true }).first();
  await k.click();
  await page.waitForSelector('.oot-action-backdrop .oot-action-sheet', { state: 'visible', timeout: 5000 });
  await page.waitForTimeout(250);
}
const rowLabels = (page) => page.evaluate(() => { const sh = Array.from(document.querySelectorAll('.oot-action-backdrop .oot-action-sheet')).pop(); return sh ? Array.from(sh.querySelectorAll('.songs-sheet-btn, .cal-ev-item')).filter((b) => b.offsetParent).map((b) => (b.querySelector('.songs-sheet-btn-label') || b).textContent.replace(/\s+/g, ' ').trim()) : []; });

const walk = [];   // every screen visited: written to walk.json
// A run of some tests only (--test-name-pattern) updates its rows in the file and keeps the rest.
const rowKey = (r) => [r.who, r.from, r.item].join('|');
function record(row) {
  walk.push(Object.assign({ phase: PHASE }, row));
  if (!WRITE) return;
  const file = path.join(OUT, 'walk-' + PHASE + '.json');
  let old = []; try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {}
  const mine = new Map(walk.map((r) => [rowKey(r), r]));
  const out = old.map((r) => mine.get(rowKey(r)) || r);
  for (const r of walk) if (!old.some((o) => rowKey(o) === rowKey(r))) out.push(r);
  fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
}

/**
 * One menu row: open it, look at the screen it opened, press Back once (expect: that screen closes and the menu is
 * back, scrolled where it was), Back again (the menu closes); then open it again and close it with its own control.
 */
async function walkRow(page, who, tab, label, spec) {
  spec = spec || { from: tab + ' ⋮', open: () => openMenu(page, tab), reset: () => toTab(page, tab) };
  label = label.replace(/\s*\d+$/, '');   // a count after the label (What’s new 3) changes once seen
  await spec.open();
  const row = page.locator('.oot-action-sheet .songs-sheet-btn:visible, .oot-action-sheet .cal-ev-item:visible').filter({ has: page.locator('.songs-sheet-btn-label', { hasText: label }) }).first();
  if (!(await row.count())) { await phoneBack(page); return null; }
  // A row near the bottom: scroll the menu so it shows (as a thumb would), and remember where.
  if (!(await row.scrollIntoViewIfNeeded({ timeout: 3000 }).then(() => true, () => false))) { await phoneBack(page); return null; }
  const menuScroll = await page.evaluate(() => { const s = Array.from(document.querySelectorAll('.oot-action-backdrop .oot-action-sheet')).pop(); return s ? Math.round(s.scrollTop) : 0; });
  const before = await snap(page);
  await row.click();
  await page.waitForTimeout(1100);
  const opened = await snap(page);
  const rec = { who, from: spec.from, item: label, kind: null, title: '', ctl: null, back: '', x: '', lenBefore: before.len, lenOpen: opened.len, lenAfterBack: null, note: '' };
  if (opened.tab !== before.tab) { rec.kind = 'goes to tab'; rec.note = 'went to ' + opened.tab; record(rec); await spec.reset(); return rec; }
  // Rehearsal proposals is a window on the Calendar itself (not a layer snap() knows): one Back closes it and stays on Calendar.
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible().catch(() => false)) {
    rec.kind = 'no screen (a window on the Calendar, checked here)'; await phoneBack(page);
    const shut = !(await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()), at = await snap(page);
    rec.back = shut ? 'closed it' : 'nothing happened'; record(rec);
    if (STRICT) assert.deepEqual([shut, at.tab, stillInApp(page)], [true, 'cal', true], who + ' ' + spec.from + ' → ' + label + ': one Back closes it and stays on Calendar');
    for (let i = 0; i < 3 && (await snap(page)).n; i++) await phoneBack(page, 400);
    return rec;
  }
  if (!opened.n || opened.top === before.top) { rec.kind = 'no screen'; rec.note = 'does its job in place'; record(rec); for (let i = 0; i < 3 && (await snap(page)).n; i++) await phoneBack(page, 400); return rec; }
  Object.assign(rec, { kind: opened.kind, title: opened.title, ctl: opened.ctl, layer: opened.top });
  await shot(page, (who + '-' + spec.from + '-' + label).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60));
  // One Back.
  await phoneBack(page);
  const b1 = await snap(page);
  rec.lenAfterBack = b1.len;
  const menuBack = b1.n === opened.n && b1.menu && b1.top !== opened.top;
  const scrollNow = await page.evaluate(() => { const s = Array.from(document.querySelectorAll('.oot-action-backdrop .oot-action-sheet')).pop(); return s ? Math.round(s.scrollTop) : 0; });
  rec.back = !stillInApp(page) ? 'LEFT THE APP' : menuBack ? 'closed it; back on the menu' + (Math.abs(scrollNow - menuScroll) <= 4 ? '' : ' (scroll lost)') :
    b1.n === opened.n - 1 && b1.top === before.layers[before.layers.length - 2] ? 'closed it; menu gone (Home tab)' :
    b1.n === opened.n && b1.top === opened.top ? 'nothing happened' : b1.n < opened.n - 1 ? 'closed ' + (opened.n - b1.n) + ' layers' : 'went to ' + (b1.top || b1.tab);
  // Back again closes the menu (when it came back).
  if (menuBack) { await phoneBack(page); const b2 = await snap(page); if (b2.n !== opened.n - 1) rec.note += 'second Back left ' + b2.n + ' layers; '; }
  for (let i = 0; i < 4 && (await snap(page)).n; i++) await phoneBack(page, 400);
  if (!stillInApp(page)) { record(rec); return rec; }
  await clearByTap(page);
  // Its own close control.
  if (opened.ctl) {
    await spec.open();
    const row2 = page.locator('.oot-action-sheet .songs-sheet-btn:visible, .oot-action-sheet .cal-ev-item:visible').filter({ has: page.locator('.songs-sheet-btn-label', { hasText: label }) }).first();
    await row2.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await row2.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(1100);
    const o2 = await snap(page);
    if (o2.top === opened.top && o2.ctl) {
      // The top layer's control, as it was found: the first shown × (or ‹ Back) inside it.
      const ctlLoc = page.locator(['.oot-close', '[aria-label^="Close"]', '[aria-label^="close"]'].map((c) => opened.top + ' ' + c).join(', ')).filter({ visible: true });
      const target = o2.ctl.kind === 'x' ? ctlLoc.first() : o2.ctl.kind === 'cancel' ? page.locator(opened.top + ' button:visible', { hasText: /^\s*(cancel|not now|keep editing|close)\s*$/i }).first() : page.locator(opened.top + ' button:visible', { hasText: /^\s*‹/ }).first();
      await target.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(800);
      const x1 = await snap(page);
      const xMenu = x1.n === o2.n && x1.menu && x1.top !== o2.top;
      rec.x = xMenu ? 'closed it; back on the menu' : x1.n === o2.n - 1 ? 'closed it; menu gone' : x1.top === o2.top ? 'did not close' : 'went to ' + (x1.top || x1.tab);
      if (x1.top === o2.top && /Discard|unsaved|changed/i.test(await page.innerText('#app-confirm').catch(() => ''))) rec.x += ' (asked to discard)';
    }
    for (let i = 0; i < 4 && (await snap(page)).n; i++) await phoneBack(page, 400);
  }
  const left = await leftovers(page);
  if (left.length) rec.note += 'left in the page after closing: ' + left.join(' ') + '; ';
  record(rec);
  if (STRICT) assert.deepEqual(left, [], who + ' ' + spec.from + ' → ' + label + ': nothing left in the page once closed');
  return rec;
}

async function walkMenus(page, who) {
  const out = [];
  for (const tab of ['home', 'cal', 'songs', 'sets', 'chat', 'band', 'pay']) {
    await toTab(page, tab);
    await openMenu(page, tab);
    // Admin rows (Home ⋮) open in a <details>: open it as a person would.
    const admin = page.locator('.oot-action-sheet details.hm-admin:not([open]) > summary');
    if (await admin.count()) await admin.click();
    const labels = (await rowLabels(page)).filter((l) => !SKIP.test(l));
    await phoneBack(page);
    for (const label of labels) {
      const r = await walkRow(page, who, tab, label);
      if (r) out.push(r);
      if (!stillInApp(page)) { await page.goto(J.appUrl()); await J.homeShows(page, BAND); }
    }
  }
  return out;
}

/** A screen reached from a card, list or notice: open it, find its close, one Back, then its close. */
async function walkScreen(page, who, from, item, open, opts = {}) {
  await open();
  await page.waitForTimeout(1500);
  const o = await snap(page);
  const rec = { who, from, item, kind: o.kind || (o.drawer ? 'panel' : o.thread ? 'full page' : ''), title: o.title, ctl: o.ctl, back: '', x: '', lenOpen: o.len, lenAfterBack: null, layer: o.top || (o.drawer ? '#cal-drawer' : o.thread ? '#chat-thread-screen' : ''), note: '' };
  if (!o.n && !o.drawer && !o.thread) { rec.note = 'did not open'; record(rec); return rec; }
  if (!o.n && (o.drawer || o.thread)) {
    // A panel inside the tab (the day panel, a chat thread): its own control.
    const sel = o.drawer ? '#cal-drawer .cal-drawer-back' : '#chat-thread-screen .ct-back, #chat-thread-screen [aria-label^="Back"], #chat-thread-screen .oot-close';
    const c = page.locator(sel).filter({ visible: true }).first();
    if (await c.count()) { const bb = await c.boundingBox(); rec.ctl = { kind: ((await c.innerText().catch(() => '')).trim().startsWith('‹') || /^back/i.test((await c.getAttribute('aria-label')) || '')) ? 'back' : 'x', std: await c.evaluate((e) => e.classList.contains('oot-close')), label: await c.getAttribute('aria-label'), w: Math.round(bb.width), h: Math.round(bb.height), where: (bb.x + bb.width / 2 > 247 ? 'right' : bb.x + bb.width / 2 < 165 ? 'left' : 'middle') + ' top', ring: true }; }
  }
  await shot(page, (who + '-' + item).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60));
  await phoneBack(page);
  const b = await snap(page);
  rec.lenAfterBack = b.len;
  const gone = o.n ? (b.n === o.n - 1 || (opts.returnsTo && b.top === opts.returnsTo)) : (o.drawer ? !b.drawer : !b.thread);
  rec.back = !stillInApp(page) ? 'LEFT THE APP' : gone ? 'closed it' + (opts.returnsTo && b.top === opts.returnsTo ? '; back on ' + opts.returnsTo : '') : (b.n === o.n && b.top === o.top && b.drawer === o.drawer && b.thread === o.thread) ? 'nothing happened' : 'went to ' + (b.top || b.tab);
  if (opts.after) await opts.after(rec, b);
  for (let i = 0; i < 4 && (await snap(page)).n; i++) await phoneBack(page, 400);
  record(rec);
  return rec;
}

/**
 * The buttons inside a screen that open another screen over it (song details → the lyrics editor, Set the timing,
 * Play along, lyrics import, the image chooser; the gig page → its setlist, flyer, pay …): each one opened, its way
 * out found, one Back (expect: back on the screen it was opened from, still open), then the cleanup.
 */
const INNER_SKIP = /save|delete|remove|send|post|copy|call|^text|email|youtube|spotify|apple music|open in|search the web|stage mode|go live|start|record|cancel gig|mark|confirm|accept|decline|join|leave|undo|clear|reset/i;
async function walkButtonsIn(page, who, from, openParent, parentSel, max = 14) {
  await openParent(); await page.waitForTimeout(900);
  const labels = await page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return [];
    return Array.from(el.querySelectorAll('button')).filter((b) => b.getClientRects().length && !b.disabled && !b.classList.contains('oot-close') && !/^close|^back/i.test(b.getAttribute('aria-label') || ''))
      .map((b) => (b.getAttribute('aria-label') || b.textContent || '').replace(/\s+/g, ' ').trim()).filter((t) => t && t.length > 1 && t.length < 60); }, parentSel);
  const uniq = [...new Set(labels)].filter((l) => !INNER_SKIP.test(l) && !SKIP.test(l)).slice(0, max);
  const out = [];
  for (const label of uniq) {
    const w0 = await snap(page);
    if (w0.top !== parentSel) { for (let i = 0; i < 5 && (await snap(page)).n; i++) await phoneBack(page, 400); await clearByTap(page); await openParent(); await page.waitForTimeout(900); }
    const before = await snap(page);
    if (before.top !== parentSel) break;
    const b = page.locator(parentSel + ' button').filter({ visible: true }).filter({ hasText: label }).first();
    const b2 = (await b.count()) ? b : page.locator(parentSel + ' button[aria-label="' + label.replace(/"/g, '\\"') + '"]').first();
    if (!(await b2.count())) continue;
    await b2.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const o = await snap(page);
    if (!o.n || o.top === parentSel || o.tab !== before.tab) { if (o.tab !== before.tab) { record({ who, from, item: label, kind: 'goes to tab', note: 'went to ' + o.tab }); } continue; }
    const rec = { who, from, item: label, kind: o.kind, title: o.title, ctl: o.ctl, layer: o.top, lenOpen: o.len, back: '', x: '', note: '' };
    await shot(page, (who + '-' + from + '-' + label).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60));
    await phoneBack(page);
    const a = await snap(page);
    rec.lenAfterBack = a.len;
    rec.back = !stillInApp(page) ? 'LEFT THE APP' : a.top === parentSel ? 'closed it; back on ' + from : (a.top === o.top) ? (/Discard|haven/i.test(await page.innerText('#app-confirm').catch(() => '')) ? 'asked to discard' : 'nothing happened') : 'went to ' + (a.top || a.tab);
    if (a.top !== parentSel && a.top !== null && /app-confirm/.test(a.top || '')) { await page.click('#app-confirm-ok').catch(() => {}); rec.back = 'asked to discard changes, then closed'; }
    record(rec); out.push(rec);
  }
  for (let i = 0; i < 5 && (await snap(page)).n; i++) await phoneBack(page, 400);
  await clearByTap(page);
  return out;
}

let S = null;
async function band() {
  if (S) return S;
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CB-rich', [], null, CTX);
  const page = rich.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  // A gig in five days, added through the Calendar as a bandleader would (Home's gold pill, the day panel, the gig page).
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + 5); const now = new Date();
  const G = { day: d.getDate(), months: (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth() };
  await J.addGig(page, { months: G.months, day: G.day, name: 'Harbor Night (fictional)', venue: 'Harbor Lights Supper Club', loadin: '5:30', settime: '8' });
  const link = await J.inviteLink(page);
  await page.goto(J.appUrl()); await J.homeShows(page, BAND);
  S = { rich, link, G };
  return S;
}

/** ONB-BACK-TWICE (Dec 25, lead session's overnight call): the × top right is the one way back to the band; the old
 *  "Back to my band" / "Back" text link at the foot is gone (two ways out of one screen). */
async function oneWayOut(page, where) {
  assert.equal(await page.locator('#oot-onboard .onb-x').isVisible(), true, where + ': the × top right');
  assert.equal(await page.locator('#oot-onboard .onb-back').count(), 0, where + ': no second way out at the foot');
  assert.equal(await page.locator('#oot-onboard button', { hasText: /^\s*Back( to my band)?\s*$/ }).count(), 0, where + ': no "Back" / "Back to my band" link');
}
test('CB1 Create another band (Home ⋮): the standard × top right, Back closes it onto the Home ⋮ menu where it was scrolled, one Back per layer, three rapid Backs never leave the app', async () => {
  const { rich } = await band();
  const page = rich.page;
  await J.openTab(page, 'home', '#home-menu-btn');
  const start = await snap(page);
  await page.click('#home-menu-btn');
  await page.waitForSelector('#home-menu-popup .hm-new-band');
  await page.locator('#home-menu-popup .hm-new-band').scrollIntoViewIfNeeded();
  const menuScroll = await page.evaluate(() => Math.round(document.getElementById('home-action-sheet').scrollTop));
  await page.click('#home-menu-popup .hm-new-band');
  await J.waitOnb(page, 'create-band');
  const o = await snap(page);
  await shot(page, 'create-band-dark');
  await setTheme(page, true); await shot(page, 'create-band-light'); await setTheme(page, false);
  record({ who: 'owner', from: 'home ⋮', item: 'Create another band', kind: o.kind, title: o.title, ctl: o.ctl, lenOpen: o.len, layer: o.top });
  await oneWayOut(page, 'Create another band');
  if (STRICT) {
    assert.ok(o.ctl && o.ctl.kind === 'x' && o.ctl.std, 'Create another band has the app’s standard × (' + JSON.stringify(o.ctl) + ')');
    assert.equal(o.ctl.where, 'right top', 'the × is top right');
    assert.ok(o.ctl.w >= 40 && o.ctl.h >= 40 && o.ctl.ring, 'the × is 40 px drawn with a 44 px tap area');
    // The ×: back on the Home ⋮ menu, still open, scrolled where it was.
    await page.click('#oot-onboard .onb-x');
    await page.waitForTimeout(700);
    let w = await snap(page);
    assert.equal(w.top, '#home-menu-popup', '× → back on the Home ⋮ menu');
    assert.ok(Math.abs(await page.evaluate(() => Math.round(document.getElementById('home-action-sheet').scrollTop)) - menuScroll) <= 4, 'the menu is scrolled where it was');
    // Again with the phone's Back: one layer per press.
    await page.locator('#home-menu-popup .hm-new-band').scrollIntoViewIfNeeded();
    await page.click('#home-menu-popup .hm-new-band');
    await J.waitOnb(page, 'create-band');
    const lenOpen = (await snap(page)).len;

    await phoneBack(page);
    w = await snap(page);

    assert.equal(w.top, '#home-menu-popup', 'Back → the Home ⋮ menu (Create another band closed, nothing else)');
    await phoneBack(page);
    w = await snap(page);
    assert.equal(w.n, 0, 'Back again → the menu closes'); assert.equal(w.tab, 'home');
    await phoneBack(page);
    assert.ok(stillInApp(page), 'Back on Home with nothing open stays in the app (the guard entry)');
    assert.ok(w.len <= lenOpen + 1, 'history length stays small (' + w.len + ')');
    // Three rapid Backs (no pause, as a thumb swiping) with two layers open: they close the two and stay in the app.
    await page.click('#home-menu-btn');
    await page.locator('#home-menu-popup .hm-new-band').scrollIntoViewIfNeeded();
    await page.click('#home-menu-popup .hm-new-band');
    await J.waitOnb(page, 'create-band');
    for (let i = 0; i < 3; i++) await phoneBack(page, 60);
    await page.waitForTimeout(900);
    w = await snap(page);
    assert.ok(stillInApp(page), 'three rapid Backs: still in the app');
    assert.equal(w.n, 0, 'three rapid Backs: Create another band and the menu are closed, nothing else glitched open');
    const st = await stats(page);
    assert.equal(st.gestureFree, 0, 'every history entry the app added was added at a tap (Chrome keeps those): ' + JSON.stringify(st));
  }
  void start;
});

test('CB2 Switch band → + Create another band: ‹ Back returns to Switch band, × returns to the band; Back does the same, one screen per press', async () => {
  const { rich } = await band();
  const page = rich.page;
  // A second band, made the way a person makes one.
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup .hm-new-band').scrollIntoViewIfNeeded();
  await page.click('#home-menu-popup .hm-new-band');
  await J.waitOnb(page, 'create-band');
  await page.fill('#oot-onboard .onb-band-name', 'Fictional Second Band');
  await page.click('#oot-onboard .onb-create-band');
  await J.waitOnb(page, 'none');
  await J.homeShows(page, 'Fictional Second Band');
  await J.switchBand(page, BAND);
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup .hm-switch-band').scrollIntoViewIfNeeded();
  await page.click('#home-menu-popup .hm-switch-band');
  await J.waitOnb(page, 'choose-band');
  const ch = await snap(page);
  record({ who: 'owner', from: 'home ⋮', item: 'Your bands', kind: ch.kind, title: ch.title, ctl: ch.ctl, lenOpen: ch.len, layer: ch.top });
  await oneWayOut(page, 'Switch band');
  await shot(page, 'switch-band-dark'); await setTheme(page, true); await shot(page, 'switch-band-light'); await setTheme(page, false);
  if (!STRICT) return;
  assert.ok(ch.ctl && ch.ctl.kind === 'x' && ch.ctl.std && ch.ctl.where === 'right top', 'Switch band: the standard × top right');
  await page.click('#oot-onboard .onb-new');
  await J.waitOnb(page, 'create-band');
  const cr = await snap(page);
  record({ who: 'owner', from: 'Switch band', item: '+ Create another band', kind: cr.kind, title: cr.title, ctl: cr.ctl, lenOpen: cr.len, layer: cr.top, note: 'also has the × top right' });
  assert.equal(await page.locator('#oot-onboard .onb-topback').isVisible(), true, '‹ Back top left (a step inside the flow)');
  assert.equal(await page.locator('#oot-onboard .onb-x').isVisible(), true, 'and the × top right');
  await oneWayOut(page, 'Switch band → + Create another band');
  await shot(page, 'switch-create-dark'); await setTheme(page, true); await shot(page, 'switch-create-light'); await setTheme(page, false);
  await page.click('#oot-onboard .onb-topback');
  await J.waitOnb(page, 'choose-band');
  await page.click('#oot-onboard .onb-new');
  await J.waitOnb(page, 'create-band');
  await phoneBack(page);
  await J.waitOnb(page, 'choose-band');
  await phoneBack(page);
  await page.waitForTimeout(500);
  const w = await snap(page);
  assert.equal(w.top, '#home-menu-popup', 'Back from Switch band → the Home ⋮ menu it was opened from');
  await phoneBack(page);
  assert.equal((await snap(page)).n, 0);
  assert.ok(stillInApp(page));
});

test('CB3 every ⋮ menu row in every tab, as the bandleader: each screen has a way out, Back closes exactly that screen and the menu comes back where it was', { timeout: 900000 }, async () => {
  const { rich } = await band();
  const rows = await walkMenus(rich.page, 'owner');
  if (!STRICT) return;
  const screens = rows.filter((r) => !/no screen|goes to tab/.test(r.kind));
  assert.ok(screens.length >= 15, 'the walk opened ' + screens.length + ' screens');
  const bad = (f) => screens.filter(f).map((r) => r.from + ' → ' + r.item + ': ' + JSON.stringify({ ctl: r.ctl, back: r.back, x: r.x }));
  assert.deepEqual(bad((r) => !r.ctl), [], 'every screen has a close (×) or ‹ Back');
  assert.deepEqual(bad((r) => r.ctl && r.ctl.kind === 'x' && !/right/.test(r.ctl.where)), [], 'every × is on the right');
  assert.deepEqual(bad((r) => r.back === 'LEFT THE APP' || r.back === 'nothing happened' || /layers/.test(r.back)), [], 'Back closes exactly one layer, never nothing, never the app');
  assert.deepEqual(bad((r) => !/back on the menu/.test(r.back)), [], 'Back returns to the menu the screen was opened from');
  assert.deepEqual(bad((r) => /scroll lost/.test(r.back)), [], 'the menu comes back where it was scrolled');
  assert.deepEqual(bad((r) => r.x && !/back on the menu|asked to discard/.test(r.x)), [], 'its own close returns to the menu too');
});

test('CB4 screens from cards, lists and Help (gig details, the day panel, a song, a setlist, a chat thread, a mate, the Pay log, Help and a lesson, Send feedback): a way out, one layer per Back', { timeout: 600000 }, async () => {
  const { rich } = await band();
  const page = rich.page;
  const recs = [];
  await toTab(page, 'home');
  if (await page.locator('#oot-twin .oot-pill-gig:not(.oot-pill-empty)').count()) recs.push(await walkScreen(page, 'owner', 'Home card', 'Gig details (Home’s gold pill)', () => page.click('#oot-twin .oot-pill-gig:not(.oot-pill-empty)')));
  await toTab(page, 'cal');
  recs.push(await walkScreen(page, 'owner', 'Calendar', 'A day’s events (day panel)', async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); await J.toMonth(page, S.G.months); await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + S.G.day + '$') }) }).first().click(); }));
  await toTab(page, 'songs');
  recs.push(await walkScreen(page, 'owner', 'Songs list', 'Song details', () => page.locator('#library-list .song-lib-card').first().click()));
  await toTab(page, 'sets');
  // A setlist card opens in place; its own ⋮ is a menu (walked like the tab menus).
  await page.locator('#sll .slc').first().click();
  await page.waitForTimeout(600);
  recs.push(await walkScreen(page, 'owner', 'A setlist card', 'The setlist’s ⋮ menu', () => page.locator('.setlist-expanded-kebab:visible').first().click()));
  // Stage mode from its button on the setlist (STAGE-GIG-FIXES): × and Back each land on the
  // setlist, and neither leaves the ⋮ sheet behind in the page (the duplicates walk found one, Dec 25).
  for (const how of ['x', 'back']) {
    if (!(await page.locator('.setlist-expanded-kebab:visible').count())) { await page.locator('#sll .slc').first().click(); await page.waitForTimeout(600); }
    const st = page.locator('#sll .sl-stage-go:visible').first();
    if (!(await st.count())) break;   // no songs in it
    await st.click();
    await page.waitForSelector('#oot-stagemode', { timeout: 8000 });
    await page.waitForTimeout(1700);   // past the menu's hand-off (MENU-DIM-FLASH, at most 1.5 s)
    if (how === 'x') await page.click('#oot-stagemode .sm-x'); else await phoneBack(page, 900);
    await page.waitForTimeout(700);
    assert.equal(await page.locator('#oot-stagemode').count(), 0, 'Stage mode closed (' + how + ')');
    assert.equal(await page.locator('.oot-action-backdrop').count(), 0, 'Stage mode closes onto the setlist, not the ⋮ (' + how + ')');
    assert.deepEqual(await leftovers(page), [], 'nothing left in the page after Stage mode closed (' + how + ')');
    assert.ok(stillInApp(page));
  }
  await toTab(page, 'chat');
  recs.push(await walkScreen(page, 'owner', 'Chat list', 'Band chat thread', () => page.locator('#chat-threads .chat-band-row .chat-thread-open').click()));
  await toTab(page, 'band');
  recs.push(await walkScreen(page, 'owner', 'Mates list', 'A mate’s ⋮ options', () => page.locator('#sc-band .oot-pop-kebab').first().click()));
  await toTab(page, 'pay');
  // PAY-REWORK: the Pay log is a Pay ⋮ row now (walked with the menus); on the page, the "bandmates to pay" notice opens Who’s owed.
  if (await page.locator('#pay-balances .pb-toggle').count()) recs.push(await walkScreen(page, 'owner', 'Pay', 'Who’s owed', () => page.click('#pay-balances .pb-toggle')));
  // Help: a lesson opened from Help closes back onto Help (where it was), then Help closes onto the Home ⋮ menu.
  await toTab(page, 'home');
  await page.click('#home-menu-btn');
  await page.click('#home-menu-popup .hm-help');
  await page.waitForSelector('#oot-help', { state: 'visible' });
  const helpRow = page.locator('#oot-help .hlp-item[data-l]').filter({ visible: true }).nth(2);
  await helpRow.scrollIntoViewIfNeeded();
  const helpScroll = await page.evaluate(() => { const b = document.querySelector('#oot-help .hlp-body, #oot-help .hlp-card, #oot-help'); return Math.round((document.querySelector('#oot-help .hlp-scroll') || b).scrollTop); });
  recs.push(await walkScreen(page, 'owner', 'Help', 'A lesson (player)', () => helpRow.click(), {
    returnsTo: '#oot-help',
    after: async (rec) => {
      const onHelp = await page.locator('#oot-help .hlp-topic').first().isVisible().catch(() => false);
      rec.back = onHelp ? 'closed the lesson; back on Help' : rec.back;
      const sc = await page.evaluate(() => { const b = document.querySelector('#oot-help .hlp-body, #oot-help .hlp-card, #oot-help'); return Math.round((document.querySelector('#oot-help .hlp-scroll') || b).scrollTop); });
      if (Math.abs(sc - helpScroll) > 8) rec.note = 'Help scroll ' + helpScroll + ' → ' + sc;
      await phoneBack(page);
      const w = await snap(page);
      rec.note = (rec.note ? rec.note + '; ' : '') + 'then Back: ' + (w.top || 'nothing open');
    }
  }));
  await toTab(page, 'home');
  if (await page.locator('#home-menu-btn').count()) {
    await page.click('#home-menu-btn');
    const fb = page.locator('#home-menu-popup .oot-fb-entry');
    if (await fb.count()) { await phoneBack(page); recs.push(await walkScreen(page, 'owner', 'Home ⋮', 'Send feedback', async () => { await page.click('#home-menu-btn'); await page.click('#home-menu-popup .oot-fb-entry'); }, { returnsTo: '#home-menu-popup' })); }
    else await phoneBack(page);
  }
  // Inside screens: the song page, the gig page from Home, a mate's card.
  await toTab(page, 'songs');
  const inner = [];
  inner.push(...await walkButtonsIn(page, 'owner', 'Song details', async () => { await J.openTab(page, 'songs', '#song-search'); await page.locator('#library-list .song-lib-card').first().click(); await page.waitForSelector('#song-info-modal.on', { timeout: 8000 }).catch(() => {}); }, '#song-info-modal'));
  await toTab(page, 'home');
  if (await page.locator('#oot-twin .oot-pill-gig:not(.oot-pill-empty)').count()) inner.push(...await walkButtonsIn(page, 'owner', 'Gig page', async () => { await J.openTab(page, 'home', '#home-menu-btn'); await page.click('#oot-twin .oot-pill-gig:not(.oot-pill-empty)'); await page.waitForSelector('#oot-show, #gig-detail-modal.on', { timeout: 8000 }).catch(() => {}); }, '#oot-show'));
  inner.push(...await walkButtonsIn(page, 'owner', 'Gig details', () => J.openGig(page, S.G), '#gig-detail-modal'));
  if (!STRICT) return;
  const badIn = inner.filter((r) => !r.ctl || !/^closed it|asked to discard/.test(r.back)).map((r) => r.from + ' → ' + r.item + ': ' + JSON.stringify({ ctl: r.ctl, back: r.back }));
  assert.deepEqual(badIn, [], 'screens opened from inside a screen: a way out, and Back returns to the screen they came from');
  const bad = (f) => recs.filter(f).map((r) => r.from + ' → ' + r.item + ': ' + JSON.stringify({ ctl: r.ctl, back: r.back, note: r.note }));
  assert.deepEqual(bad((r) => r.note === 'did not open'), [], 'each screen opened');
  assert.deepEqual(bad((r) => !r.ctl), [], 'each has a close (×) or ‹ Back');
  assert.deepEqual(bad((r) => !/^closed/.test(r.back)), [], 'one Back closes it (one layer), never nothing, never the app');
  const lesson = recs.find((r) => /lesson/.test(r.item));
  assert.ok(lesson && /back on Help/.test(lesson.back) && /home-menu-popup/.test(lesson.note), 'lesson → Back → Help (where it was) → Back → the Home ⋮ menu: ' + JSON.stringify(lesson));
});

test('CB5 as a musician (member): every ⋮ menu row has a way out and Back closes exactly one layer', { timeout: 900000 }, async () => {
  const { link } = await band();
  const dana = await J.phone('CB-dana', [], null, CTX);
  await J.join(dana, link, 'Dana', 'dana@example.test', BAND);
  // NEWHERE-CLOSE-DARK: a new member's "New here?" banner sits on the band photo; its × is the shared close, solid in
  // dark and light (it was see-through in dark, about 3:1 over the photo).
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  if (await dana.page.locator('#oot-newhere button.oot-close').isVisible({ timeout: 4000 }).catch(() => false)) {
    for (const light of [false, true]) {
      await setTheme(dana.page, light); await dana.page.waitForTimeout(200);
      const x = await dana.page.evaluate(() => { const b = document.querySelector('#oot-newhere button.oot-close'), cs = getComputedStyle(b), r = b.getBoundingClientRect(); return { bg: cs.backgroundColor, w: r.width, h: r.height }; });
      assert.ok(!/rgba\([^)]*,\s*0?\.\d+\)$/.test(x.bg) && x.w >= 40, 'the New-here × is solid and 40 px (' + (light ? 'light' : 'dark') + '): ' + JSON.stringify(x));
      if (WRITE) await dana.page.locator('#home-social-row').screenshot({ path: path.join(OUT, PHASE + '-new-here-close-' + (light ? 'light' : 'dark') + '.png') }).catch(() => {});
    }
    await setTheme(dana.page, false);
  }
  const rows = await walkMenus(dana.page, 'member');
  await dana.ctx.close();
  if (!STRICT) return;
  const screens = rows.filter((r) => !/no screen|goes to tab/.test(r.kind));
  const bad = (f) => screens.filter(f).map((r) => r.from + ' → ' + r.item + ': ' + JSON.stringify({ ctl: r.ctl, back: r.back, x: r.x }));
  assert.deepEqual(bad((r) => !r.ctl), [], 'every screen has a close (×) or ‹ Back');
  assert.deepEqual(bad((r) => !/back on the menu/.test(r.back)), [], 'Back returns to the menu the screen was opened from');
});

test('CB7 FIND-BACK: Home ⋮ → Find anything → "alerts" → Take me there → close (× or Back) → Find with "alerts", where it was → Back → Home ⋮ → Back → closed; Help’s search does the same', { timeout: 300000 }, async () => {
  const { rich } = await band();
  const page = rich.page;
  const openFind = async () => {
    await toTab(page, 'home');
    await page.click('#home-menu-btn');
    await page.click('#home-action-sheet .oot-find-entry');
    await page.waitForSelector('#oot-find #fnd-input');
    await page.fill('#oot-find #fnd-input', 'alerts');
    await page.waitForTimeout(150);
  };
  const go = async () => {
    await page.locator('#oot-find .fnd-res:not(.fnd-lo)', { has: page.locator('.fnd-name', { hasText: /^Alerts and notification settings$/ }) }).locator('.fnd-go').click();
    await page.waitForSelector('#oot-prefs', { state: 'visible' });
    await page.waitForTimeout(400);
  };
  const findQ = () => page.inputValue('#oot-find #fnd-input').catch(() => null);
  // × on the screen Take me there opened.
  await openFind();
  { const bb = await page.locator('#oot-find .fnd-body').boundingBox(); if (bb) { await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.wheel(0, 40); await page.waitForTimeout(200); } }   // scrolled a little, as a finger would
  const sc0 = await page.evaluate(() => Math.round((document.querySelector('#oot-find .fnd-body') || {}).scrollTop || 0));
  await go();
  await shot(page, 'find-take-me-there');
  if (!STRICT) { record({ who: 'owner', from: 'Find anything', item: 'Take me there (alerts)', ctl: (await snap(page)).ctl }); return; }
  await page.locator('#oot-prefs .oot-close, #oot-prefs [aria-label^="Close"]').first().click();
  await page.waitForTimeout(800);
  assert.equal((await snap(page)).top, '#oot-find', '× → back on Find anything');
  assert.equal(await findQ(), 'alerts', 'with the same words');
  assert.ok(Math.abs(await page.evaluate(() => Math.round((document.querySelector('#oot-find .fnd-body') || {}).scrollTop || 0)) - sc0) <= 4, 'scrolled where it was');
  await shot(page, 'find-returned');
  // Back on the screen: the same; then Back → Home ⋮; Back → nothing open.
  await go();
  await phoneBack(page);
  let w = await snap(page);
  assert.equal(w.top, '#oot-find', 'Back → back on Find anything'); assert.equal(await findQ(), 'alerts');
  await phoneBack(page);
  w = await snap(page);
  assert.equal(w.top, '#home-menu-popup', 'Back → Find closes onto the Home ⋮ menu it was opened from'); assert.equal(w.tab, 'home');
  await phoneBack(page);
  assert.equal((await snap(page)).n, 0, 'Back → the menu closes');
  assert.ok(stillInApp(page));
  record({ who: 'owner', from: 'Find anything', item: 'Take me there (alerts → My notifications)', kind: 'dialog', ctl: { kind: 'x', std: true, where: 'right top', w: 40, h: 40, ring: true }, back: 'closed it; back on Find (same words, same scroll)', x: 'closed it; back on Find', note: 'then Back → Home ⋮ → Back → closed' });
  // Help's search: Take me there → × → Help with the same words → Back → Home ⋮.
  await page.click('#home-menu-btn');
  await page.click('#home-menu-popup .hm-help');
  await page.waitForSelector('#oot-help #hlp-find-input');
  await page.fill('#oot-help #hlp-find-input', 'alerts');
  await page.waitForTimeout(200);
  const hgo = page.locator('#oot-help .hlp-ff-go').first();
  if (await hgo.count()) {
    await hgo.click();
    await page.waitForSelector('#oot-prefs', { state: 'visible' });
    await page.waitForTimeout(400);
    await page.locator('#oot-prefs .oot-close, #oot-prefs [aria-label^="Close"]').first().click();
    await page.waitForTimeout(900);
    w = await snap(page);
    assert.equal(w.top, '#oot-help', 'Help’s Take me there → × → back on Help');
    assert.equal(await page.inputValue('#oot-help #hlp-find-input'), 'alerts', 'with the same words');
    await phoneBack(page);
    assert.equal((await snap(page)).top, '#home-menu-popup', 'Back → Help closes onto the Home ⋮ menu');
    await phoneBack(page);
    record({ who: 'owner', from: 'Help search', item: 'Take me there (alerts → My notifications)', kind: 'dialog', ctl: { kind: 'x', std: true, where: 'right top', w: 40, h: 40, ring: true }, back: 'closed it; back on Help (same words)', x: 'closed it; back on Help', note: 'then Back → Home ⋮' });
  }
});

test('CB6 before sign-in: Sign in and Create your account have ‹ Back to the welcome screen, and the phone’s Back takes it', async () => {
  const p = await J.phone('CB-new', [], null, CTX);
  const page = p.page;
  await page.goto(J.appUrl());
  await J.waitOnb(page, 'welcome');
  await page.click('#oot-onboard .onb-go-create');
  await J.waitOnb(page, 'create-account');
  const o = await snap(page);
  record({ who: 'new', from: 'Welcome', item: 'Create your account', kind: o.kind, title: o.title, ctl: o.ctl, lenOpen: o.len, layer: o.top });
  await shot(page, 'create-account-dark'); await setTheme(page, true); await shot(page, 'create-account-light'); await setTheme(page, false);
  if (STRICT) {
    assert.ok(o.ctl && o.ctl.kind === 'back' && /left top/.test(o.ctl.where), '‹ Back top left: ' + JSON.stringify(o.ctl));
    await page.click('#oot-onboard .onb-topback');
    await J.waitOnb(page, 'welcome');
    await page.click('#oot-onboard .onb-go-signin');
    await J.waitOnb(page, 'sign-in');
    await phoneBack(page);
    await J.waitOnb(page, 'welcome');
    assert.ok(stillInApp(page));
  }
  await p.ctx.close();
});
