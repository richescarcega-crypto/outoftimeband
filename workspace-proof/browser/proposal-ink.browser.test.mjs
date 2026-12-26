// Browser stories PROPOSAL-INK and ROW-DOT, dark and light, phone width.
//
// PROPOSAL-INK: rehearsal proposal cards keep their dark background in light mode, but the "N of M responded" count
// and each date label had turned navy on it (the general light rule for inline white text), so they couldn't be read.
// Pat starts a band, Sam joins, Pat proposes a date and Sam votes. Pat opens Calendar ⋮ (ROW-DOT: it carries the red
// dot, and its "Rehearsal proposals" row a red count), taps that row, and on the proposal card the count and the date
// label read at 4.5:1 or better against the card behind them, read from the screenshot itself.
//
// PROPOSAL-LIGHT-CONTRAST (Dec 24, a live-app bug): in light mode the rehearsal card on Proposal status stayed a see-through
// dark purple and its Nudge, Vote / Change vote and Confirm rehearsal buttons took navy ink on it; on the Vote sheet an
// unchosen gold Maybe was faint on its grey row. Pat proposes a date; Pat's Proposal status, Sam's (before and after
// voting) and Sam's Vote sheet with Maybe chosen: every text and button reads at 4.5:1 in both modes (PROPOSAL-DARK-INK lifted
// dark mode's two lower inks).
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the accounts and band are made through the app's own sign-up in the emulator; the invitation link is handed from
//     Pat's phone to Sam's by the test (a person would text it);
//   - names, dates and times are filled with fill() (a phone opens its own keyboard and date pickers);
//   - light mode is set in localStorage before the app loads (a person uses the menu's Light mode switch);
//   - colours are read with page.evaluate (getComputedStyle); the background behind the text is the most common pixel
//     in the element's own screenshot.
//   - PROPOSAL-LIGHT-CONTRAST measures the background with the sheet's text made transparent for that moment (a style
//     added and taken away by page.evaluate) and the pointer moved off the sheet;
//   - OOT_PROPLIGHT_SHOTS=<dir> saves each sheet's picture there.
// OOT_INK_SHOTS=<dir> saves the pictures at 390×844 into <dir>, named <mode>-<what>.png. The shots are taken before
// anything is asserted, so the same file run on the old app gives the "before" pictures.
// OOT_GRIP_SHOTS=<dir> saves the pictures at 390×844 into <dir>, named <mode>-<what>.png. The shots are taken before
// anything is asserted, so the same file run on the old app gives the "before" pictures.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_INK_SHOTS || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });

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

const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const shot = async (page, name, clip) => {
  if (!OUT) return;
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, name + '.png'), ...(clip ? { clip } : {}) });
};
const lightInit = (mode) => (mode === 'light' ? () => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} } : null);   // shortcut (named above)

/** The most common colour in a Chromium PNG screenshot (8-bit RGB/RGBA, non-interlaced), as rgb(). */
function modePixel(png) {
  const zlib = require('node:zlib');
  let off = 8, w = 0, h = 0, ct = 6; const idat = [];
  while (off < png.length) {
    const len = png.readUInt32BE(off), type = png.toString('ascii', off + 4, off + 8), data = png.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]; }
    if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp;
  const out = Buffer.alloc(h * stride), counts = new Map();
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : (pb <= pc ? b : c); }
      out[y * stride + x] = v & 255;
    }
  }
  for (let i = 0; i < out.length; i += bpp) { const k = out[i] + ',' + out[i + 1] + ',' + out[i + 2]; counts.set(k, (counts.get(k) || 0) + 1); }
  return 'rgb(' + [...counts].sort((m, n) => n[1] - m[1])[0][0].split(',').join(', ') + ')';
}

/** Contrast ratio of two CSS rgb() colours (WCAG). */
function contrast(a, b) {
  const lum = (c) => { const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

for (const mode of ['dark', 'light']) {
  test('ROW-DOT ' + mode + ': once everyone has answered, Calendar ⋮ carries the red dot and its "Rehearsal proposals" row a red count', { timeout: 300000 }, async () => {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const pat = await J.phone('DOT-pat-' + mode, [], lightInit(mode), PHONE), p = pat.page;
    p.on('dialog', (x) => x.dismiss().catch(() => {}));
    await J.startBand(pat, 'Pat Rivera', 'pat.dot.' + mode + '@example.test', BAND);
    const link = await J.inviteLink(p);
    const sam = await J.phone('DOT-sam-' + mode, [], lightInit(mode), PHONE), sp = sam.page;
    sp.on('dialog', (x) => x.dismiss().catch(() => {}));
    await J.join(sam, link, 'Sam Okafor', 'sam.dot.' + mode + '@example.test', BAND);
    // Pat proposes one date a week out: Calendar ⋮ → Rehearsal proposals → + New proposal → name, date, times → Post proposal.
    const d = new Date(Date.now() + 7 * 864e5), ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    await J.openTab(p, 'cal', '#cal-viewbar .cal-more');
    await p.click('#cal-viewbar .cal-more');
    await p.locator('#cal-more-menu [data-k="proposals"]').click(); await p.locator('#proposals-list .r828-proposal-add-btn').click();   // CAL-MENU-ONE-ROW: + New proposal tops the list
    await p.fill('#reh-sheet .reh-field-title', 'Run-through');
    const row = p.locator('#reh-sheet .reh-date-row').first();
    await row.locator('.reh-date').fill(ymd);
    await row.locator('.reh-startTime').fill('19:00');
    await row.locator('.reh-endTime').fill('21:00');
    await p.click('#reh-sheet .reh-save-proposal');
    await p.waitForFunction(() => !document.querySelector('#reh-sheet .reh-save-proposal'), null, { timeout: 15000 });
    // Sam votes from Home: the blue rehearsal vote card's Yes (REH-VOTE-HOME-CARD: one date, so it votes right there).
    await J.openTab(sp, 'home', '#home-menu-btn');
    const yes = sp.locator('#home-rehvote[data-mode="owe"] .rvc-ans[data-answer="yes"]');
    await yes.waitFor({ state: 'visible', timeout: 20000 });
    await yes.click();
    await sp.waitForSelector('#home-rehvote[data-mode="voted"]', { timeout: 15000 });
    // Pat: the ⋮ dot, then the menu with its "Rehearsal proposals" row.
    await J.closeOverlays(p);
    await J.openTab(p, 'cal', '#cal-viewbar .cal-more');
    await p.waitForFunction(() => (document.querySelector('#cal-viewbar .cal-more') || {}).getAttribute?.('data-due') === '1', null, { timeout: 20000 });
    await p.click('#cal-viewbar .cal-more');
    const rowBtn = p.locator('#cal-more-menu [data-k="proposals"]');
    await rowBtn.waitFor({ state: 'visible' });
    await shot(p, mode + '-3-cal-menu');
    assert.match(flat(await rowBtn.innerText()), /Rehearsal proposals 1 ready to confirm/);
    assert.equal(await rowBtn.getAttribute('data-due'), '1');
    // The row's own red count (it was already there: .oot-count.cmm-due), beside the ⋮ dot.
    const badge = rowBtn.locator('.cmm-due');
    assert.equal(flat(await badge.innerText()), '1', 'the row counts what waits for Pat');
    assert.ok(await badge.isVisible(), 'the count shows');
    const red = await badge.evaluate((b) => getComputedStyle(b).backgroundColor);   // shortcut (named above)
    assert.equal(red, 'rgb(217, 38, 56)', 'the count is red (#d92638)');

    // PROPOSAL-INK: Pat taps the row; on the proposal card the "N of M responded" count and the date label read at
    // 4.5:1 or better against the card behind them (in light mode they had turned navy on the dark card).
    await rowBtn.click();
    const card = p.locator('#proposals-list .reh-card').first();
    await card.waitFor({ state: 'visible', timeout: 15000 });
    await card.scrollIntoViewIfNeeded();
    await shot(p, mode + '-4-proposal-card');
    for (const [sel, what] of [['.reh-status-lead .reh-count', 'the responded count'], ['.reh-opt .reh-opt-label', 'the date label']]) {
      const el = card.locator(sel).first();
      assert.ok(await el.isVisible(), what + ' shows');
      // The background is read from the picture itself (the card's dark look comes from layers getComputedStyle can't
      // see), as the most common pixel colour in the text's own box; the ink is the text's computed colour.
      const color = await el.evaluate((e) => getComputedStyle(e).color);   // shortcut (named above)
      // From a picture of the screen cropped to the text's box (an element picture on CI's newer Chromium came back
      // blank white while the card was dark under the label, Dec 21).
      const box = await el.boundingBox();
      const bg = modePixel(await p.screenshot({ clip: box, animations: 'disabled' }));
      const cr = contrast(color, bg);
      // On failure, say what the browser has under the text (CI's newer Chromium only, Dec 21).
      const why = cr >= 4.5 ? '' : ' | ' + JSON.stringify(await el.evaluate((e) => {   // shortcut (named above): diagnosis only
        const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const c = e.closest('.reh-card');
        // Every layer at the label's centre, top first, including ones that let taps through (pointer-events:none).
        const x = r.left + r.width / 2, y = r.top + r.height / 2, layers = [];
        for (const n of document.querySelectorAll('body *')) {
          const b = n.getBoundingClientRect(), cs = getComputedStyle(n);
          if (b.width && b.height && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom && cs.display !== 'none' && cs.visibility !== 'hidden'
            && (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none' || cs.position === 'fixed'))
            layers.push([(n.id ? '#' + n.id : n.tagName.toLowerCase()) + '.' + String(n.className || '').split(' ').slice(0, 2).join('.'), cs.position, cs.zIndex, cs.opacity, cs.backgroundColor, cs.backgroundImage.slice(0, 40), cs.pointerEvents, cs.mixBlendMode, cs.filter].join(' '));
        }
        return { rect: [r.left, r.top, r.width, r.height].map(Math.round), vh: innerHeight, top: top ? (top.id || top.className || top.tagName) : null,
          cardRect: c ? [c.getBoundingClientRect().top, c.getBoundingClientRect().height].map(Math.round) : null, theme: document.body.className.slice(0, 80), layers };
      }));
      assert.ok(cr >= 4.5, what + ' (' + color + ') reads at ' + cr.toFixed(2) + ':1 on ' + bg + why);
    }
  });
}

const OUTP = process.env.OOT_PROPLIGHT_SHOTS || '';
/** PROPOSAL-LIGHT-CONTRAST: every visible button and line of text in the rehearsal sheet, its ink against the paint
 *  behind it. The ink is the text's computed colour; the background is the most common pixel in the text's box in a
 *  picture taken while all text in the sheet is made transparent (a measuring step only, named above; the note is
 *  hidden for it). Icon-only labels (🔔, 🗳, ●) are skipped. */
async function sheetInk(p, tag) {
  await p.mouse.move(2, 2);   // nothing under a resting pointer (a phone has none)
  if (OUTP) await p.screenshot({ path: path.join(OUTP, tag + '.png') });
  const els = await p.$$('#reh-sheet button, #reh-sheet .reh-sheet-box div, #reh-sheet .reh-sheet-box span, #reh-sheet .reh-sheet-box b');
  const list = [];
  for (const el of els) {
    const info = await el.evaluate((e) => {   // shortcut (named above): inspection only
      const own = Array.from(e.childNodes).some((n) => n.nodeType === 3 && /[A-Za-z0-9]/.test(n.textContent));
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      const ink = (c) => (c.webkitTextFillColor && c.webkitTextFillColor !== 'rgba(0, 0, 0, 0)' ? c.webkitTextFillColor : c.color);
      const t = e.tagName === 'BUTTON' ? (Array.from(e.querySelectorAll('span')).filter((s) => /[A-Za-z]/.test(s.textContent)).pop() || e) : e;
      return { own, text: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), color: ink(getComputedStyle(t)),
        vis: r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && cs.visibility !== 'hidden' && +cs.opacity > 0.5, btn: e.tagName === 'BUTTON' };
    });
    if (!info.vis || !/[A-Za-z]/.test(info.text) || !(info.own || info.btn)) continue;
    list.push([el, info]);
  }
  await p.evaluate(() => { const st = document.createElement('style'); st.id = '__measure'; st.textContent = ':root' + ':not(#_m)'.repeat(16) + ' #reh-sheet *{color:transparent !important;-webkit-text-fill-color:transparent !important;text-shadow:none !important;} #app-toast{visibility:hidden !important;}'; document.head.appendChild(st); });
  const out = [];
  for (const [el, info] of list) {
    const box = await el.boundingBox();
    if (!box) continue;
    const bg = modePixel(await p.screenshot({ clip: box, animations: 'disabled' }));
    out.push({ text: info.text, color: info.color, bg, cr: +contrast(info.color, bg).toFixed(2) });
  }
  await p.evaluate(() => { const st = document.getElementById('__measure'); if (st) st.parentNode.removeChild(st); });
  return out;
}
const ymdAt = (days) => { const d = new Date(Date.now() + days * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

for (const mode of ['dark', 'light']) {
  test('PROPOSAL-LIGHT-CONTRAST ' + mode + ': every text and button on Proposal status and the Vote sheet reads at 4.5:1', { timeout: 300000 }, async () => {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const pat = await J.phone('PLC-pat-' + mode, [], lightInit(mode), PHONE), p = pat.page;
    p.on('dialog', (x) => x.dismiss().catch(() => {}));
    await J.startBand(pat, 'Pat Rivera', 'pat.plc.' + mode + '@example.test', BAND);
    const link = await J.inviteLink(p);
    const sam = await J.phone('PLC-sam-' + mode, [], lightInit(mode), PHONE), sp = sam.page;
    sp.on('dialog', (x) => x.dismiss().catch(() => {}));
    await J.join(sam, link, 'Sam Okafor', 'sam.plc.' + mode + '@example.test', BAND);
    await J.openTab(p, 'cal', '#cal-viewbar .cal-more');
    await p.click('#cal-viewbar .cal-more');
    await p.locator('#cal-more-menu [data-k="proposals"]').click(); await p.locator('#proposals-list .r828-proposal-add-btn').click();   // CAL-MENU-ONE-ROW: + New proposal tops the list
    await p.fill('#reh-sheet .reh-field-title', 'Run-through');
    const row = p.locator('#reh-sheet .reh-date-row').first();
    await row.locator('.reh-date').fill(ymdAt(7));
    await row.locator('.reh-startTime').fill('19:00');
    await row.locator('.reh-endTime').fill('21:00');
    await p.click('#reh-sheet .reh-save-proposal');
    await p.waitForFunction(() => !document.querySelector('#reh-sheet .reh-save-proposal'), null, { timeout: 15000 });
    const all = {};
    // Pat: Calendar ⋮ → Rehearsal proposals → the proposal's status (Nudge, Vote / Change vote, Confirm).
    const patStatus = async (tag) => {
      const x = p.locator('#reh-sheet .reh-sheet-box > div:first-child > button');
      if (await x.count()) { await x.click(); await p.waitForTimeout(500); }
      const listTitle = p.locator('#proposals-list .reh-card .reh-open-status').first();
      if (!(await listTitle.isVisible().catch(() => false))) {
        await J.closeOverlays(p);
        await J.openTab(p, 'cal', '#cal-viewbar .cal-more');
        await p.click('#cal-viewbar .cal-more');
        await p.locator('#cal-more-menu [data-k="proposals"]').click();
        // One proposal waiting: the row opens its status straight away; otherwise its title in the list does.
        await p.waitForFunction(() => document.querySelector('#reh-sheet[data-sheet="Proposal status"] .reh-card, #proposals-list .reh-card'), null, { timeout: 15000 });
        await p.waitForTimeout(500);
      }
      if (!(await p.locator('#reh-sheet[data-sheet="Proposal status"] .reh-card').count())) await listTitle.click();
      await p.locator('#reh-sheet[data-sheet="Proposal status"] .reh-card').waitFor({ timeout: 15000 });
      await p.waitForTimeout(400);
      all[tag] = await sheetInk(p, mode + '-' + tag);
    };
    await patStatus('pat-status');
    // Sam: Calendar ⋮ → Rehearsal proposals → the proposal's status (Home's rehearsal card votes in place, so the status
    // sheet is reached the Calendar way); Vote → the Vote sheet with Maybe chosen; Save → Change vote on the status.
    await J.openTab(sp, 'home', '#home-menu-btn');
    await sp.locator('#home-rehvote[data-mode="owe"]').waitFor({ state: 'visible', timeout: 20000 });
    await J.openTab(sp, 'cal', '#cal-viewbar .cal-more');
    await sp.click('#cal-viewbar .cal-action');
    await sp.locator('#reh-sheet .reh-card button', { hasText: /Vote$/ }).first().waitFor();
    all['sam-status'] = await sheetInk(sp, mode + '-sam-status');
    await sp.locator('#reh-sheet .reh-card button', { hasText: /Vote$/ }).first().click();
    await sp.locator('#reh-sheet .reh-vote-row').first().locator('.reh-answer[data-answer="maybe"]').click();
    all['sam-vote'] = await sheetInk(sp, mode + '-sam-vote');
    await sp.click('#reh-sheet .reh-save-vote');
    await sp.locator('#reh-sheet .reh-card button', { hasText: /Change vote/ }).first().waitFor({ timeout: 15000 }).catch(() => {});
    if (await sp.locator('#reh-sheet .reh-card').count()) all['sam-status-voted'] = await sheetInk(sp, mode + '-sam-status-voted');
    await patStatus('pat-status-voted');
    console.log('[PLC ' + mode + ']', JSON.stringify(all));
    // Both modes: 4.5:1 for every text and button (PROPOSAL-DARK-INK, Dec 24, lifted dark's two lower inks; it was 3:1).
    const min = 4.5;
    const low = (lim) => Object.entries(all).flatMap(([k, v]) => v.filter((x) => x.cr < lim).map((x) => k + ': "' + x.text + '" ' + x.color + ' on ' + x.bg + ' = ' + x.cr));
    assert.deepEqual(low(min), [], 'PROPOSAL-LIGHT-CONTRAST: every text and button reads at ' + min + ':1 or better (' + mode + ')');
    await pat.ctx.close(); await sam.ctx.close();
  });
}
