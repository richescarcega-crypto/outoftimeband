// Design audit DA1. In the suite it fails when any label on these screens reads below WCAG AA, apart from the reviewed
// exceptions in KNOWN (each scoped to theme, person, screen, control and wording, with its reason). OOT_DESIGN_AUDIT=<dir> also keeps the screenshots and the ranked list.
// Pat leads a filled practice band with a gig and a rehearsal proposal; Sam has joined. The walk opens Home, Calendar
// (Month, Agenda, ⋮, a day, Gig Details), Songs (⋮, Song details), Setlists (card, ⋮), Chat (list, band chat), Mates
// (⋮ on a member) and Pay, as Pat, then Home and Mates as Sam, in dark and then light mode. On every screen it measures
// each visible label against the pixels actually behind it (a second screenshot with all text made transparent) and
// writes the screenshots plus a ranked list of labels under WCAG AA (4.5:1, or 3:1 for large text).
//
// Shortcuts a customer can't take: accounts are made in the emulator; light mode is switched by setting the app's own
// saved preference (localStorage darkMode=0) before load instead of tapping its Light button; screens are reached by
// taps, but the measurement itself runs in the page (page.evaluate).
import { test, before, after } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_DESIGN_AUDIT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-da1-'));
// Reviewed 2026-12-04 and kept (docs/audit/2026-11-29-app-audit/CHECKLIST.md, DR-K): small secondary text within 0.3 of
// AA, or a control whose border and shape carry it.
// Each exception names its theme, person, screen, control and wording, so the same words anywhere else are still checked.
// None are needed today (2026-12-04). Add one only after review, in this form:
//   { mode: 'light', who: 'pat', screen: 'song-details', sel: /^button\.sd-practice$/, text: /^▶ No practice recording yet$/ },
const KNOWN = [];
const known = (s, it) => KNOWN.some((k) => k.mode === s.mode && k.who === s.who && k.screen === s.screen && k.sel.test(it.sel) && k.text.test(it.text));
// Active controls fixed in the review: each must be measured, in both themes, and read at AA.
const MUST_PASS = [['band-chat', /^Share \/ Save$/], ['song-details', /^✕ Clear saved link$/]];
const BAND = 'Harbor Street Practice';
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };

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

/** Every visible label on screen with the colour it is drawn in and the colour actually behind it. */
export async function measure(page) {
  const items = await page.evaluate(() => {
    const out = [];
    const vw = innerWidth, vh = innerHeight;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    let n;
    while ((n = walker.nextNode())) {
      const txt = n.textContent.replace(/\s+/g, ' ').trim();
      if (!txt || !/[\p{L}\p{N}]/u.test(txt)) continue;
      const el = n.parentElement; if (!el || seen.has(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const range = document.createRange(); range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 4 || r.height < 6 || r.bottom <= 0 || r.right <= 0 || r.top >= vh || r.left >= vw) continue;
      // What is on top at the label's centre must be the label (or inside it): skip text under a sheet or overlay.
      const top = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
      if (!top || !(top === el || el.contains(top) || top.contains(el))) continue;
      // A label cut off by the edge of a scrolling sheet isn't read there; it is measured once scrolled into view.
      const mine = (y) => { const t = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, y))); return t && (t === el || el.contains(t) || t.contains(el)); };
      if (!mine(r.top + 1) || !mine(r.bottom - 1)) continue;
      let clipped = false;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const o = getComputedStyle(a); if (o.overflowY === 'visible' && o.overflowX === 'visible') continue;
        const c = a.getBoundingClientRect(); if (r.top < c.top - 1 || r.bottom > c.bottom + 1) { clipped = true; break; }
      }
      if (clipped) continue;
      let op = 1; for (let a = el; a; a = a.parentElement) op *= parseFloat(getComputedStyle(a).opacity || '1');
      if (op < 0.05) continue;
      if (/text/.test(cs.backgroundClip || cs.webkitBackgroundClip || '')) continue;   // gradient text: judged by eye
      seen.add(el);
      const fill = cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color;
      const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
      const id = (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
      let ctx = ''; for (let a = el.parentElement, i = 0; a && i < 4; a = a.parentElement) { if (a.id) { ctx = '#' + a.id; break; } if (typeof a.className === 'string' && a.className.trim()) { ctx = ctx || '.' + a.className.trim().split(/\s+/)[0]; } i++; }
      out.push({ text: txt.slice(0, 60), sel: el.tagName.toLowerCase() + id, ctx, color: fill, op, size, weight, upper: cs.textTransform === 'uppercase', box: { x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(vw, r.right) - Math.max(0, r.left), h: Math.min(vh, r.bottom) - Math.max(0, r.top) } });
    }
    return out;
  });
  const shotA = await page.screenshot();
  await page.addStyleTag({ content: '*,*::before,*::after{color:transparent !important;-webkit-text-fill-color:transparent !important;text-shadow:none !important;caret-color:transparent !important;text-decoration-color:transparent !important}' }).then((h) => h.evaluate((s) => { s.id = '__noText'; }));
  await page.waitForTimeout(120);
  const shotB = await page.screenshot();
  await page.evaluate(() => { const s = document.getElementById('__noText'); if (s) s.remove(); });
  return { items, shotA, shotB };
}

/** Ratios computed in a blank page that decodes the background screenshot. */
async function ratios(dec, m, dpr) {
  return dec.evaluate(async ({ b64, items, dpr }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const parse = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return [0, 0, 0, 1]; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (r, g2, b) => 0.2126 * lin(r) + 0.7152 * lin(g2) + 0.0722 * lin(b);
    return items.map((it) => {
      const x = Math.round(it.box.x * dpr), y = Math.round(it.box.y * dpr), w = Math.max(1, Math.round(it.box.w * dpr)), h = Math.max(1, Math.round(it.box.h * dpr));
      const d = g.getImageData(Math.min(x, c.width - 1), Math.min(y, c.height - 1), Math.min(w, c.width - x), Math.min(h, c.height - y)).data;
      // The background: each pixel's luminance; the label must read against the lightest and darkest fifth of it.
      const px = []; for (let i = 0; i < d.length; i += 4 * 3) px.push([d[i], d[i + 1], d[i + 2]]);
      px.sort((a, b) => L(...a) - L(...b));
      const q = (f) => px[Math.min(px.length - 1, Math.floor(px.length * f))];
      const [tr, tg, tb, ta] = parse(it.color); const a = ta * it.op;
      const over = (bg) => [tr * a + bg[0] * (1 - a), tg * a + bg[1] * (1 - a), tb * a + bg[2] * (1 - a)];
      const cr = (bg) => { const l1 = L(...over(bg)), l2 = L(...bg); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
      const bgMid = q(0.5);
      const worst = Math.min(cr(q(0.1)), cr(bgMid), cr(q(0.9)));
      const large = it.size >= 24 || (it.size >= 18.66 && it.weight >= 700);
      const hex = (v) => '#' + v.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
      return Object.assign({}, it, { bg: hex(bgMid), fg: hex(over(bgMid)), ratio: Math.round(cr(bgMid) * 100) / 100, worst: Math.round(worst * 100) / 100, need: large ? 3 : 4.5 });
    });
  }, { b64: m.shotB.toString('base64'), items: m.items, dpr });
}

test('DA1 design audit: every tab, its menus and selected states, as leader and musician, dark and light', { timeout: 900000 }, async () => {
  const report = [], chatSeen = [];
  for (const mode of ['dark', 'light']) {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const pat = await J.phone('DA-pat-' + mode, [], null, CTX), sam = await J.phone('DA-sam-' + mode, [], null, CTX);
    if (mode === 'light') for (const s of [pat, sam]) await s.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
    const dec = await pat.ctx.newPage();
    await dec.goto('about:blank');
    const page = pat.page, sp = sam.page;
    const close = async (pg) => {
      for (const b of await pg.locator('.oot-action-backdrop').all()) await b.click({ position: { x: 5, y: 5 } }).catch(() => {});
      await pg.keyboard.press('Escape').catch(() => {});
      await J.closeOverlays(pg);
    };
    await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
    await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
    await J.openTab(page, 'home', '#home-menu-btn');
    await page.click('#home-menu-btn');
    await page.locator('#home-menu-popup button', { hasText: 'Fill practice band' }).click();
    await page.click('#app-confirm-ok');
    await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
    await J.join(sam, await J.inviteLink(page), 'Sam Okafor', 'sam@example.test', BAND);
    const gig = plus(7);
    await J.addGig(page, { months: monthsFrom(gig), day: gig.getDate(), name: 'Marigold Hall', venue: 'Marigold Hall', city: 'Port Fiction', loadin: '6:00', sc: '7:00', settime: '8:00' });
    // A rehearsal proposal, two nights.
    await J.openTab(page, 'cal', '#sc-cal .dc');
    await page.click('#cal-viewbar .cal-more'); await page.click('#cal-more-menu [data-k="newprop"]');
    await page.fill('#reh-sheet .reh-field-title', 'Run-through for Friday');
    await page.click('#reh-sheet .reh-add-date');
    const rows = page.locator('#reh-sheet .reh-date-row');
    for (const [i, d] of [plus(4), plus(5)].entries()) { await rows.nth(i).locator('.reh-date').fill(ymd(d)); await rows.nth(i).locator('.reh-startTime').fill('19:00'); await rows.nth(i).locator('.reh-endTime').fill('21:00'); }
    await page.click('#reh-sheet .reh-save-proposal');
    await page.waitForTimeout(800);
    await close(page);

    const snap = async (s, who, name) => {
      await s.page.waitForTimeout(700);
      const m = await measure(s.page);
      const file = `${mode}-${who}-${name}.png`;
      fs.writeFileSync(path.join(OUT, file), m.shotA);
      const r = await ratios(dec, m, CTX.deviceScaleFactor);
      report.push({ mode, who, screen: name, file, items: r }); finish(report);
    };
    const P = { page }, S = { page: sp };
    const step = async (name, fn) => { try { await fn(); } catch (e) { report.push({ mode, screen: name, error: String(e.message || e).split('\n')[0] }); try { await page.keyboard.press('Escape'); await close(page); const x = page.locator('#song-info-modal.on [aria-label="Close song details"]'); if (await x.count()) await x.first().click(); } catch (e2) {} } };
    await step('s', async () => { await J.openTab(page, 'home', '#home-menu-btn'); await page.reload(); await J.homeShows(page, BAND); });
    await step('s', async () => { await snap(P, 'pat', 'home'); });
    await step('s', async () => { await page.click('#home-menu-btn'); await snap(P, 'pat', 'home-menu'); await close(page); });
    await step('s', async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); await snap(P, 'pat', 'calendar-month'); });
    await step('s', async () => { await page.click('#cal-viewbar .cal-more'); await snap(P, 'pat', 'calendar-menu'); await close(page); });
    await step('agenda', async () => { await page.click('#cal-viewseg button[data-v="agenda"]'); await snap(P, 'pat', 'calendar-agenda'); await page.click('#cal-viewseg button[data-v="month"]'); });
    await step('x', async () => { await J.openGig(page, { months: monthsFrom(gig), day: gig.getDate() }); await snap(P, 'pat', 'gig-details'); await close(page); });
    await step('s', async () => { await J.openTab(page, 'songs', '#songs-menu-btn'); await snap(P, 'pat', 'songs'); });
    await step('s', async () => { await page.click('#songs-menu-btn'); await snap(P, 'pat', 'songs-menu'); await close(page); });
    await step('x', async () => { await page.locator('.song-card-title').first().click(); await page.waitForSelector('#song-info-modal.on'); await snap(P, 'pat', 'song-details');
    await page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click(); });
    await step('s', async () => { await J.openTab(page, 'sets', '#sll'); await snap(P, 'pat', 'setlists'); });
    await step('x', async () => { await page.locator('#sll .slc').first().click(); await snap(P, 'pat', 'setlist-open');
    await page.locator('.setlist-expanded-kebab').first().click(); await snap(P, 'pat', 'setlist-menu'); await close(page); });
    await step('s', async () => { await J.openTab(page, 'chat', '#chat-threads .chat-thread-row'); await snap(P, 'pat', 'chat'); });
    await step('x', async () => { await J.openBandChat(page); chatSeen.push(await page.innerText('#cmsgs')); await snap(P, 'pat', 'band-chat'); await close(page); });
    await step('s', async () => { await J.openTab(page, 'band', '#ml'); await snap(P, 'pat', 'mates'); });
    const kebab = page.locator('#ml .mc', { hasText: 'Sam Okafor' }).locator('button').last();
    await step('s', async () => { if (await kebab.count()) { await kebab.click(); await snap(P, 'pat', 'mates-member-menu'); await close(page); } });
    await step('s', async () => { await J.openTab(page, 'pay', '#tb-pay'); await snap(P, 'pat', 'pay'); });
    await step('s', async () => { await sp.reload(); await J.homeShows(sp, BAND); await snap(S, 'sam', 'home'); });
    await step('s', async () => { await J.openTab(sp, 'band', '#ml'); await snap(S, 'sam', 'mates'); });
    await pat.ctx.close(); await sam.ctx.close();
  }
  finish(report);
  assert.deepEqual(report.filter((s) => s.error).map((s) => s.mode + '/' + s.screen + ': ' + s.error), [], 'every screen was reached');
  const low = [];
  for (const s of report) for (const it of s.items || []) if (it.ratio < it.need && !known(s, it)) low.push(`${s.mode}/${s.who}/${s.screen} "${it.text}" ${it.ratio}:1 (${it.fg} on ${it.bg})`);
  assert.deepEqual(low, [], 'labels below WCAG AA');
  for (const [screen, text] of MUST_PASS) for (const mode of ['dark', 'light']) {
    const hits = report.filter((r) => r.mode === mode && r.who === 'pat' && r.screen === screen).flatMap((r) => (r.items || []).filter((it) => text.test(it.text)));
    assert.ok(hits.length, `${mode}/${screen}: ${text} was measured`);
    for (const it of hits) assert.ok(it.ratio >= it.need, `${mode}/${screen} "${it.text}" ${it.ratio}:1 (${it.fg} on ${it.bg})`);
  }
  assert.ok(report.filter((s) => s.items).length >= 36, 'all screens measured');
  // Fill practice band's sample setlist share shows the set itself, never "Setlist not found" (OV-2).
  for (const t of chatSeen) { assert.match(t, /PRACTICE SET A/, 'the sample setlist share is in band chat'); assert.doesNotMatch(t, /Setlist not found/); }
  assert.equal(chatSeen.length, 2, 'band chat checked in both themes');
});
function finish(report) {
  fs.writeFileSync(path.join(OUT, 'contrast.json'), JSON.stringify(report, null, 1));
  const low = [];
  for (const s of report) for (const it of s.items || []) if (it.ratio < it.need) low.push(`${it.ratio.toFixed(2)} (need ${it.need})  ${s.mode}/${s.who}/${s.screen}  "${it.text}"  ${it.sel} in ${it.ctx}  ${it.fg} on ${it.bg}  ${it.size}px/${it.weight}`);
  low.sort((a, b) => parseFloat(a) - parseFloat(b));
  for (const s of report) if (s.error) low.unshift('ERROR ' + s.mode + '/' + s.screen + ': ' + s.error);
  fs.writeFileSync(path.join(OUT, 'contrast-low.txt'), low.join('\n') + '\n');
}
