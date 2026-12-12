// CLOSE-ONE (Rich, Dec 9: "every X the same size… when you scroll… the close button should stay visible so I don't
// have to scroll back up"), with the ⋮ menus' danger rows (6.1), sentence-case sheet titles (6.4) and one icon per
// action in a menu (6.7).
//
// A bandleader starts a band and fills it as a practice band, books a gig with every field and a rehearsal, all through
// the app's screens; a bandmate joins on her own phone from the invitation link. Then, in dark and in light, at
// 390 × 844 and at 360 × 780, the leader opens: the gig page from Home, Gig details, Rehearsal details, Edit gig, the
// gig's ⋮ (Gig options), Cancel gig (never sent), the Songs ⋮, Find missing details, the Calendar day panel, Add contact,
// a mate's phone & email, Help & tutorials, Suggest a song, the song editor, Add event and My notifications; the
// bandmate opens the gig page, Gig details, its ⋮ and the Calendar day panel on her phone. On every one:
//   - every visible close is the same component: a 40 × 40 circle with the same 16 px X (one SVG path, 2 px stroke),
//     no text glyph (×, ✕), a 44 px tap area (a tap 1 px outside the circle still lands on it), one colour per theme;
//   - it sits at the top right of the sheet;
//   - after scrolling the sheet to its bottom with the mouse wheel (a thumb's swipe), it is still on screen, at the
//     same place, and nothing covers it;
// and Cancel… / Delete… rows in Gig options and the Songs ⋮ are red (Cancel with ⊘, Delete with a trash can and a
// divider above), no two rows of a menu share an icon, and the sheet titles are in sentence case.
//
// Shortcuts a customer can't take: accounts are made in the emulator; `samples=1` stands for the staging build's flag
// that offers Home ⋮ → Fill practice band (tapped like a person would); light mode is set through the app's saved
// preference (localStorage darkMode=0) before load instead of tapping its Light button; the 360 × 780 phone is the same
// browser resized (page.setViewportSize); sizes, colours, positions and what lies under a point are read in the page
// (page.evaluate). Nothing is seeded.
import { test, before, after } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys, editFromDetails } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_CLOSE_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-cx-'));
const BAND = 'Velvet Static Practice';
const GIG = 'Harbor Lights Night';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SIZES = [[390, 844], [360, 780]];

function dayFromToday(n) {
  const t = new Date(), d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n);
  return { months: (d.getFullYear() - t.getFullYear()) * 12 + d.getMonth() - t.getMonth(), day: d.getDate() };
}
async function openDayPanel(page, { months, day }) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
}
async function openDay(page, when, kind) {
  await openDayPanel(page, when);
  await page.locator('#cal-drawer .cal-event-detail-card', { hasText: kind }).first().locator('.cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
}
async function songsMenu(page) { await J.openTab(page, 'songs', '#songs-menu-btn'); await page.click('#songs-menu-btn'); await page.waitForSelector('#songs-action-sheet .songs-sheet-btn'); }
async function gigMenu(page, G) { await openDay(page, G, GIG); await page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab'); await page.waitForSelector('#detail-action-sheet .songs-sheet-btn'); }
async function showFromHome(page) { await J.openTab(page, 'home', '#oot-twin .oot-pill-gig'); await page.click('#oot-twin .oot-pill-gig'); await page.waitForSelector('#oot-show .sv-title'); }

/** In the page: every visible close button, measured, and the sheet's visible box. */
async function closes(page, card) {
  return page.evaluate((card) => {
    const vis = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.top < innerHeight; };
    const box = [...document.querySelectorAll(card)].filter(vis).pop();
    const cb = box ? box.getBoundingClientRect() : null;
    const sheet = cb ? { left: Math.max(0, cb.left), top: Math.max(0, cb.top), right: Math.min(innerWidth, cb.right), bottom: Math.min(innerHeight, cb.bottom) } : null;
    const all = [...document.querySelectorAll('button')].filter(vis).filter((b) => b.classList.contains('oot-close') || /^[×✕✖⨯╳]$/.test(b.textContent.trim()) || /^close\b/i.test(b.getAttribute('aria-label') || ''));
    const inSheet = all.filter((b) => box && box.contains(b));
    return { sheet, title: (box && box.querySelector('.mot, .onb-brand, .songs-sheet-title, .sv-band, .hlp-head b, .cal-drawer-title')) ? box.querySelector('.mot, .onb-brand, .songs-sheet-title, .sv-band, .hlp-head b, .cal-drawer-title').textContent.trim() : '',
      buttons: inSheet.map((b) => {
        const r = b.getBoundingClientRect(), cs = getComputedStyle(b), svg = b.querySelector('svg'), sr = svg ? svg.getBoundingClientRect() : null, p = svg && svg.querySelector('path');
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === b || b.contains(e)); };
        return { cls: String(b.className), label: b.getAttribute('aria-label') || '', text: b.textContent.trim(),
          l: r.left, t: r.top, r: r.right, b: r.bottom, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10,
          radius: cs.borderTopLeftRadius, bg: cs.backgroundColor, ink: cs.color,
          svg: sr ? { w: Math.round(sr.width), h: Math.round(sr.height), d: p ? p.getAttribute('d') : '', stroke: p ? getComputedStyle(p).strokeWidth : '' } : null,
          head: (() => { const h = b.parentElement, sc = h && h.parentElement, a = getComputedStyle(h), c = sc ? getComputedStyle(sc) : {}; return [a.position, a.top, a.marginTop, a.paddingTop, c.paddingTop, c.overflowY].join(' '); })(),
          onTop: hit(cx, cy), tapRing: hit(r.left - 1, cy) && hit(r.right + 1, cy) && hit(cx, r.top - 1) && hit(cx, r.bottom + 1) };
      }),
      others: all.filter((b) => !inSheet.includes(b)).filter((b) => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === b || b.contains(e)); }).map((b) => b.className + ' ' + b.textContent.trim()) };
  }, card);
}
/** Scroll the sheet to its bottom with the wheel over its middle, as far as it goes. Returns how far it moved. */
async function scrollToBottom(page, sheet) {
  const x = (sheet.left + sheet.right) / 2, y = Math.min(sheet.bottom - 40, (sheet.top + sheet.bottom) / 2 + 60);
  await page.mouse.move(x, y);
  const pos = () => page.evaluate(([x, y]) => { let s = 0; for (let e = document.elementFromPoint(x, y); e; e = e.parentElement) s += e.scrollTop; return s + scrollY; }, [x, y]);
  const start = await pos();
  let last = start;
  for (let i = 0; i < 30; i++) {
    await page.mouse.wheel(0, 600); await page.waitForTimeout(120);
    const now = await pos(); if (now === last && i > 1) break; last = now;
  }
  await page.waitForTimeout(250);
  return last - start;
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

const seen = [];   // { who, mode, size, key, top, bottom, moved }
const menus = {};  // mode → { gig, songs }: rows of the ⋮ menus

test('CX1 one close everywhere: same size and X, top right, still there after scrolling to the bottom (leader and bandmate, dark and light, two phone sizes)', { timeout: 1800000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const lead = await J.phone('CX-lead', [], null, CTX);
  const page = lead.page; page.setDefaultTimeout(10000);
  await J.startBand(lead, 'Dale Fiction', 'dale@example.test', BAND);
  const link = await J.inviteLink(page);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  const G = dayFromToday(2), R = dayFromToday(4), E = dayFromToday(6);
  await J.addGig(page, { ...G, name: GIG, venue: 'Pier Street Hall', street: '1200 Ocean Ave.', city: 'Seaside Bay', loadin: '5:30 PM', sc: '6:45 PM', settime: '8:00 PM', notes: 'Black shirts. Bring the spare snare.' });
  await J.addRehearsal(page, { ...R, title: 'Rehearsal', loc: "Dana's garage", start: '7:00 PM', end: '9:00 PM' });
  const sam = await J.phone('CX-sam', [], null, CTX); sam.page.setDefaultTimeout(10000);
  await J.join(sam, link, 'Sam Fiction', 'sam@example.test', BAND);

  // [key, the sheet's panel (its visible box), how to open it]
  const LEAD = [
    ['show', '#oot-show', showFromHome],
    ['gig-details', '#gig-detail-modal > .mo', (p) => openDay(p, G, GIG)],
    ['rehearsal-details', '#gig-detail-modal > .mo', (p) => openDay(p, R, 'Rehearsal')],
    ['edit-gig', '#gig-detail-modal > .mo', async (p) => { await openDay(p, G, GIG); await editFromDetails(p); await p.waitForSelector('#gd-name'); }],
    ['gig-menu', '#detail-action-sheet', (p) => gigMenu(p, G)],
    ['cancel-gig', '#oot-gc .oot-sheet-card', async (p) => { await gigMenu(p, G); await p.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Cancel gig' }).first().click(); await p.waitForSelector('#oot-gc .gc-save'); }],
    ['songs-menu', '#songs-action-sheet', songsMenu],
    ['find-missing', '#oot-bulk .oot-sheet-card', async (p) => { await songsMenu(p); await p.locator('.songs-sheet-btn', { hasText: 'Find missing details' }).first().click(); await p.waitForSelector('#oot-bulk .oot-sheet-card'); }],
    ['day-panel', '#cal-drawer', (p) => openDayPanel(p, G)],
    ['add-contact', '#contact-modal.on .ct-card', async (p) => {
      await J.openTab(p, 'band', '#band-roster-menu-btn');
      if (!(await p.locator('#contacts-add-btn button').isVisible())) await p.click('#contacts-pill');
      await p.waitForSelector('#contacts-add-btn button', { state: 'visible' }); await p.click('#contacts-add-btn button');
      await p.waitForSelector('#contact-modal.on #ct-name'); await p.locator('#ct-name').blur();
    }],
    ['member-contact', '#oot-mbr-contact .oot-sheet-card', async (p) => {
      await J.openTab(p, 'band', '#band-roster-menu-btn');
      await p.locator('#ml [data-mid]', { hasText: 'Sample Jordan' }).first().locator('.oot-pop-kebab').tap();
      await p.click('.cal-ev-menu .mbr-contact'); await p.waitForSelector('#oot-mbr-contact .mc-ph');
    }],
    ['help', '#oot-help .hlp-card', async (p) => { await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuItem(p, 'Help & tutorials')).click(); await p.waitForSelector('#oot-help .hlp-overview'); }],
    ['suggest-song', '#oot-sugg .oot-sheet-card', async (p) => { await songsMenu(p); await p.locator('.songs-sheet-btn', { hasText: 'Suggest a song' }).first().click(); await p.waitForSelector('#oot-sugg .sg-card[data-view="form"]'); }],
    ['song-editor', '#song-info-modal > .mo', async (p) => {
      await J.openTab(p, 'songs', '#song-search'); await p.fill('#song-search', 'Billie Jean'); await p.waitForTimeout(600);
      if (!(await p.locator('#song-info-modal.on').count())) await p.locator('#library-list .song-lib-card', { hasText: 'Billie Jean' }).first().locator('.song-card-title').click();
      await p.waitForSelector('#song-info-modal.on .sd-summary');
    }],
    ['add-event', '#evm > .mo', async (p) => {
      await J.openTab(p, 'cal', '#sc-cal .dc'); await J.toMonth(p, E.months);
      await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + E.day + '$') }) }).first().click();
      await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
      if (!(await p.locator('#evm.on').count())) await p.locator('#cal-drawer .cal-drawer-add-btn').first().click();
      await p.waitForSelector('#evm.on');
    }],
    ['my-notifications', '#oot-prefs .oot-sheet-card', async (p) => { await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuItem(p, 'My notifications')).click(); await p.waitForSelector('#oot-prefs .np-row'); }],
  ];
  const SAM = [
    ['show', '#oot-show', showFromHome],
    ['gig-details', '#gig-detail-modal > .mo', (p) => openDay(p, G, GIG)],
    ['gig-menu', '#detail-action-sheet', (p) => gigMenu(p, G)],
    ['day-panel', '#cal-drawer', (p) => openDayPanel(p, G)],
  ];
  // OOT_CX_ONLY=key,key (and OOT_CX_MODES / OOT_CX_SIZES) narrows a run while working on one sheet; CI runs everything.
  const only = (process.env.OOT_CX_ONLY || '').split(',').filter(Boolean);
  const pick = (list) => only.length ? list.filter(([k]) => only.includes(k)) : list;
  const MODES = (process.env.OOT_CX_MODES || 'dark,light').split(',');
  const SZ = process.env.OOT_CX_SIZES ? SIZES.filter(([w]) => process.env.OOT_CX_SIZES.split(',').includes(String(w))) : SIZES;
  const errors = [];
  for (const mode of MODES) {
    for (const s of [lead, sam]) await s.ctx.addInitScript((m) => { try { localStorage.setItem('darkMode', m === 'light' ? '0' : '1'); } catch (e) {} }, mode);
    for (const [w, h] of SZ) {
      for (const [who, s, list] of [['lead', lead, pick(LEAD)], ['sam', sam, pick(SAM)]]) {
        const p = s.page; await p.setViewportSize({ width: w, height: h });
        for (const [key, card, open] of list) {
          const tag = `${mode}-${w}-${who}-${key}`;
          try {
            await p.goto(J.appUrl()); await J.homeShows(p, BAND);
            await open(p);
            await p.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
            await p.waitForTimeout(500);
            const top = await closes(p, card);
            if (w === 390) await p.screenshot({ path: path.join(OUT, tag + '.png') });
            if (key === 'gig-menu' || key === 'songs-menu') (menus[mode + '-' + who] = menus[mode + '-' + who] || {})[key] = await p.evaluate((sel) => [...document.querySelectorAll(sel + ' .songs-sheet-btn')].map((b) => {
              const ico = b.querySelector('.songs-sheet-btn-icon'), lbl = b.querySelector('.songs-sheet-btn-label'), cs = getComputedStyle(b);
              return { label: lbl.textContent.trim(), icon: ico.innerHTML.trim(), iconInk: getComputedStyle(ico).color, iconBg: getComputedStyle(ico).backgroundColor, ink: getComputedStyle(lbl).color, divider: cs.borderTopWidth + ' ' + cs.borderTopStyle, danger: b.classList.contains('oot-danger') };
            }), card);
            const moved = top.sheet ? await scrollToBottom(p, top.sheet) : 0;
            const bottom = await closes(p, card);
            if (w === 390 && moved > 0) await p.screenshot({ path: path.join(OUT, tag + '-bottom.png') });
            seen.push({ who, mode, size: w + 'x' + h, key, top, bottom, moved });
          } catch (e) { errors.push(tag + ': ' + String(e.message).split('\n')[0]); await p.screenshot({ path: path.join(OUT, 'fail-' + tag + '.png') }).catch(() => {}); }
        }
      }
    }
  }
  fs.writeFileSync(path.join(OUT, 'closes.json'), JSON.stringify({ seen, menus }, null, 1));
  assert.deepEqual(errors, [], 'every sheet opened');

  const bad = [];
  const sig = new Set(), ink = { dark: new Set(), light: new Set() };
  let scrolled = 0;
  for (const v of seen) {
    const tag = `${v.mode} ${v.size} ${v.who} ${v.key}`;
    if (!v.top.sheet) { bad.push(tag + ': sheet not found'); continue; }
    if (v.top.buttons.length !== 1) bad.push(tag + `: ${v.top.buttons.length} close buttons in the sheet ` + JSON.stringify(v.top.buttons.map((b) => b.cls)));
    if (v.top.others.length) bad.push(tag + ': a close outside the open sheet shows: ' + v.top.others.join(', '));
    for (const [when, m] of [['top', v.top], ['bottom', v.bottom]]) for (const b of m.buttons) {
      if (b.text) bad.push(`${tag} ${when}: text glyph "${b.text}" (${b.cls})`);
      if (!b.svg) { bad.push(`${tag} ${when}: no X drawn (${b.cls})`); continue; }
      sig.add(JSON.stringify([b.w, b.h, b.radius, b.svg.w, b.svg.h, b.svg.d, b.svg.stroke]));
      ink[v.mode].add(b.bg + ' / ' + b.ink);
      if (!b.onTop) bad.push(`${tag} ${when}: something covers the close (${b.cls})`);
      if (!b.tapRing) bad.push(`${tag} ${when}: tap area smaller than 44 px (${b.cls})`);
      if (b.t < 0 || b.b > innerH(v.size)) bad.push(`${tag} ${when}: off screen (top ${b.t})`);
      // Top right: its right edge within 24 px of the sheet's, its top within 32 px of the sheet's top.
      if (m.sheet.right - b.r > 24) bad.push(`${tag} ${when}: not at the right (${Math.round(m.sheet.right - b.r)} px in)`);
      if (b.t - m.sheet.top > 32) bad.push(`${tag} ${when}: not at the top (${Math.round(b.t - m.sheet.top)} px down)`);
    }
    if (v.bottom.buttons.length !== v.top.buttons.length) bad.push(tag + ': after scrolling to the bottom the close is gone');
    else if (v.top.buttons[0] && Math.abs(v.bottom.buttons[0].t - v.top.buttons[0].t) > 3) bad.push(`${tag}: the close moved while scrolling (${Math.round(v.top.buttons[0].t)} → ${Math.round(v.bottom.buttons[0].t)})`);
    if (v.moved > 0) scrolled++;
  }
  assert.deepEqual(bad, [], 'every close: one component, top right, in reach after scrolling');
  assert.equal(sig.size, 1, 'one size and one X everywhere: ' + [...sig].join(' | '));
  assert.deepEqual(JSON.parse([...sig][0]).slice(0, 2), [40, 40], '40 px circle');
  assert.deepEqual(JSON.parse([...sig][0]).slice(3, 5), [16, 16], '16 px X');
  assert.equal(JSON.parse([...sig][0])[6], '2px', '2 px stroke');
  for (const m of ['dark', 'light']) assert.equal(ink[m].size, 1, m + ': one close colour: ' + [...ink[m]].join(' | '));
  assert.ok(scrolled >= 20, 'long sheets were scrolled to their bottom (' + scrolled + ')');
});
function innerH(size) { return Number(size.split('x')[1]); }

test('CX2 ⋮ menus: Cancel… and Delete… red with their own icons, a divider above Delete, one icon per action; titles in sentence case', async () => {
  const red = (c) => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).map(Number); return r > g + 60 && r > b + 60; };
  for (const mode of ['dark', 'light']) {
    const L = menus[mode + '-lead'], S = menus[mode + '-sam'];
    assert.ok(L && L['gig-menu'] && L['songs-menu'], 'CX1 read the menus');
    const row = (rows, re) => rows.find((r) => re.test(r.label));
    const cancel = row(L['gig-menu'], /^Cancel gig/), del = row(L['gig-menu'], /^Delete gig/), dels = row(L['songs-menu'], /^Delete songs/);
    for (const [name, r] of [['Cancel gig', cancel], ['Delete gig', del], ['Delete songs', dels]]) {
      assert.ok(r, mode + ': ' + name + ' offered to the leader');
      // Dec 12 (the bandleader's B): bold red words and a solid red icon tile with a white icon.
      assert.ok(red(r.ink) && red(r.iconBg), `${mode}: ${name} is red (${r.ink}, icon tile ${r.iconBg})`);
    }
    assert.match(cancel.icon, /<circle/, mode + ': Cancel gig has the ⊘ icon');
    assert.doesNotMatch(cancel.icon, /M6 19a2/, mode + ': Cancel gig is not a trash can');
    for (const r of [del, dels]) { assert.match(r.icon, /M6 19a2/, mode + ': ' + r.label + ' has the trash icon'); assert.match(r.divider, /^1px solid/, mode + ': a divider above ' + r.label); }
    for (const [k, rows] of [...Object.entries(L), ...Object.entries(S || {})]) {
      for (const r of rows) if (!/^(Cancel|Delete)\b/.test(r.label)) assert.ok(!red(r.ink), `${mode} ${k}: ${r.label} is not red`);
      const icons = rows.map((r) => r.icon), dup = icons.filter((x, i) => icons.indexOf(x) !== i);
      assert.deepEqual(dup, [], `${mode} ${k}: one icon per action: ` + rows.map((r) => r.icon.slice(0, 12) + ' ' + r.label).join(' | '));
    }
    // A bandmate's Gig options: nothing to cancel or delete.
    assert.ok(S && S['gig-menu'] && !S['gig-menu'].some((r) => r.danger), mode + ': the bandmate has no danger rows');
  }
  // Sheet titles: sentence case, never all capitals.
  const want = { 'gig-details': 'Gig details', 'rehearsal-details': 'Rehearsal details', 'edit-gig': 'Edit gig', 'gig-menu': 'Gig options', 'cancel-gig': 'Cancel gig', 'find-missing': 'Find missing details', 'songs-menu': 'Song options', 'add-contact': 'Add contact' };
  const titles = {};
  for (const v of seen) if (v.who === 'lead') titles[v.key] = v.top.title;
  for (const [k, t] of Object.entries(want)) assert.equal(titles[k], t, k + ' title');
  for (const [k, t] of Object.entries(titles)) if (!['show', 'day-panel', 'song-editor'].includes(k)) assert.ok(!/[A-Z]{3,}\s+[A-Z]{3,}/.test(t), k + ': title not in capitals: ' + t);
});
