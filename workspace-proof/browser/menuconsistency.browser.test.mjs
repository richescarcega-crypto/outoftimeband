// Browser story MENU-CONSISTENCY (the bandleader, Dec 11: "every menu in every tab, made consistent"). Walks each
// tab's ⋮ menu and main forms on Home, Calendar, Songs, Setlists, Chat and Mates, in dark and light, at Galaxy size,
// and checks each one is drawn as the one sheet standard (Option E):
//   - ⋮ menus (and the Calendar key, which was a dropdown, and the navy pop-ups: a Calendar day card's event ⋮, a bandmate's
//     and a contact's ⋮, the gig page's ⋮, the song editor's ⋮, the flyer's ⋮ the Add setlist chooser and a rehearsal proposal's ⋮) open as
//     .oot-action-backdrop > .oot-action-sheet, their Cancel… and Delete… rows in the danger colour (--oot-danger);
//   - forms and pages open as a standard sheet (the module sheet .oot-sheet-card, the original pop-up .ov > .mo, or
//     the few pages that keep their own container) with the same surface (--sh-bg);
//   - every one has its gold title (--sh-title) top left and a round × top right, × closes it;
//   - form labels are gold (--sh-label) in sentence case; no text is spaced-out capitals; at most one gold button;
//     no ✦ / ✨ decorations;
//   - Chat and Mates keep the gold "line, word, line" divider (Members, Contacts) Rich picked on Dec 8 and kept on
//     Dec 11: two gold lines with the word between them in gold (deep gold in light), Russo One capitals, in the live
//     app's pill again (PAGES-BACK-TO-LIVE: on the live page's bright blue the bare word was 2.2:1), AA against the pill.
// The Pay tab has its own tests (payshares, pay-contacts) and is not walked here.
//
// The whole task, from nothing: Pat signs up and starts a band (no seeded users, roles or records), fills the practice
// band from Home ⋮, adds a gig from the Calendar, then opens every menu and form a person would.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build stand in for staging; emulator accounts; a fictional band;
//   - a contact, a saved flyer and a rehearsal proposal are made through the app (Mates → + Add contact; the gig's flyer
//     pill → Save; Calendar ⋮ → Rehearsal proposals → + New proposal);
//   - Home ⋮ → Fill practice band is reached with the staging `samples=1` flag (then tapped as a person would);
//   - light mode is chosen through the app's saved preference (localStorage darkMode=0) before a reload, instead of
//     tapping Display mode → Light;
//   - colours, sizes and positions are read in the page with page.evaluate (getComputedStyle).
// Screenshots go to OOT_MENU_CONSISTENCY_SHOTS when set.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys, homeMenuItem } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const BAND = 'Harbor Street Practice';
const SHOTS = process.env.OOT_MENU_CONSISTENCY_SHOTS || '';   // chat-divider-* and mates-divider-* go here too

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

const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };

/** Reads one open sheet the way a person sees it (SHORTCUT: computed styles via page.evaluate). */
function inspect(page, s) {
  return page.evaluate((s) => {
    const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.visibility !== 'hidden' && c.display !== 'none'; };
    const pick = (sel, root) => [...(root || document).querySelectorAll(sel)].find(vis);
    const sheet = pick(s.sheet); if (!sheet) return { missing: s.sheet };
    const tok = (n) => { const d = document.createElement('i'); d.style.setProperty('color', 'var(' + n + ')', 'important'); sheet.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
    const sr = sheet.getBoundingClientRect();
    const title = pick(s.title, sheet), x = pick(s.close, sheet);
    const tr = title && title.getBoundingClientRect(), xr = x && x.getBoundingClientRect();
    const tc = title && getComputedStyle(title), xc = x && getComputedStyle(x);
    const texts = []; const tw = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) { const t = n.textContent.trim(); if (t && vis(n.parentElement)) texts.push([t, n.parentElement]); }
    const labels = s.labels ? [...sheet.querySelectorAll(s.labels)].filter(vis).map((l) => { const c = getComputedStyle(l); return { t: l.innerText.trim().split('\n')[0], c: c.color, tt: c.textTransform }; }) : [];
    const gold = [...sheet.querySelectorAll('button, .sb')].filter((b) => { if (!vis(b)) return false; const m = getComputedStyle(b).backgroundColor.match(/\d+(\.\d+)?/g); return m && (m[3] === undefined || +m[3] > .5) && +m[0] > 200 && +m[1] > 150 && +m[2] < 90; }).map((b) => b.textContent.trim());
    return {
      cls: sheet.className, inAction: !!sheet.closest('.oot-action-backdrop') && sheet.matches('.oot-action-sheet'),
      bg: getComputedStyle(sheet).backgroundColor, shBg: tok('--sh-bg'), shTitle: tok('--sh-title'), shLabel: tok('--sh-label'),
      title: title && { t: title.textContent.trim(), c: tc.color, fs: parseFloat(tc.fontSize), left: tr.left - sr.left, top: tr.top - sr.top },
      close: x && { right: sr.right - xr.right, top: xr.top - sr.top, w: xr.width, h: xr.height, round: xc.borderRadius === '50%' || parseFloat(xc.borderRadius) >= xr.width / 2 - 1 },
      labels, gold,
      spaced: texts.filter(([t, e]) => parseFloat(getComputedStyle(e).letterSpacing) > 1.6).map(([t]) => t).slice(0, 5),
      stars: texts.filter(([t]) => /[✦✨]/.test(t)).map(([t]) => t),
    };
  }, s);
}

/** Reads the gold divider the way a person sees it (SHORTCUT: computed styles and boxes via page.evaluate). */
function divider(page, sel) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel), b = el.querySelector(':scope > b'), c = getComputedStyle(el), bc = getComputedStyle(b), br = b.getBoundingClientRect();
    const tok = (n) => { const d = document.createElement('i'); d.style.setProperty('color', 'var(' + n + ')', 'important'); el.parentNode.appendChild(d); const v = getComputedStyle(d).color; d.remove(); return v; };
    const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
    const lum = ([r, g, bl]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
    let bgEl = b, bg = 'rgba(0, 0, 0, 0)';   // from the word itself: its pill is what it is read against
    while (bgEl) { const v = getComputedStyle(bgEl).backgroundColor; if (v && !/rgba\(.*, 0\)$/.test(v) && v !== 'transparent') { bg = v; break; } bgEl = bgEl.parentElement; }
    const L1 = lum(rgb(bc.color)), L2 = lum(rgb(bg));
    return {
      display: c.display, word: b.textContent.trim(), color: bc.color, shLabel: tok('--sh-label'), font: bc.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
      transform: bc.textTransform, bgWord: bc.backgroundColor, contrast: +((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)).toFixed(2),
      wordLeft: br.left, wordRight: br.right, wordMid: br.top + br.height / 2,
      lines: [...el.querySelectorAll(':scope > i')].map((i) => { const r = i.getBoundingClientRect(); return { w: r.width, h: r.height, left: r.left, right: r.right, mid: r.top + r.height / 2, bg: getComputedStyle(i).backgroundImage }; }),
    };
  }, sel);
}

function check(r, name, mode, opts = {}) {
  const at = name + ' (' + mode + ')';
  assert.ok(!r.missing, at + ': the sheet opens (' + r.missing + ')');
  if (opts.action) assert.ok(r.inAction, at + ': opens as .oot-action-backdrop > .oot-action-sheet, got ' + r.cls);
  assert.equal(r.bg, r.shBg, at + ': the sheet is Stage Blue (--sh-bg)');
  assert.ok(r.title && r.title.t, at + ': a header title');
  assert.equal(r.title.c, r.shTitle, at + ': the title is gold (--sh-title): ' + r.title.t);
  assert.ok(r.title.fs >= 17, at + ': the title is title-sized: ' + r.title.fs);
  // Help's title follows the small GigLine mark (request 279), so it starts after the 30 px mark.
  // Home ⋮'s title sits under the GigLine mark and name (request 302, option E), so it starts lower.
  assert.ok(r.title.left <= (r.title.t === 'Help & tutorials' ? 70 : 40) && r.title.top <= (name === 'Home ⋮' ? 110 : 60), at + ': the title is top left: ' + JSON.stringify(r.title));
  assert.ok(r.close, at + ': a × in the header');
  assert.ok(r.close.round && r.close.w >= 36 && r.close.right <= 30 && r.close.top <= (name === 'Home ⋮' ? 110 : 40), at + ': a round × top right (Home ⋮: beside Menu, under the GigLine row, as approved in option E): ' + JSON.stringify(r.close));
  for (const l of r.labels) {
    assert.equal(l.c, r.shLabel, at + ': the form label "' + l.t + '" is gold');
    assert.notEqual(l.tt, 'uppercase', at + ': the form label "' + l.t + '" is in sentence case');
    assert.ok(!/^[A-Z][A-Z /-]{4,}$/.test(l.t), at + ': the form label "' + l.t + '" is not written in capitals (short abbreviations such as BPM are fine)');
  }
  assert.ok(r.gold.length <= 1, at + ': at most one gold button: ' + JSON.stringify(r.gold));
  assert.deepEqual(r.spaced, [], at + ': no spaced-out capitals');
  assert.deepEqual(r.stars, [], at + ': no sparkle decorations');
}

test('MC1: every ⋮ menu and main form on Home, Calendar, Songs, Setlists, Chat and Mates is the standard sheet, and Chat and Mates keep the gold line-word-line divider, dark and light', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('MC1-pat', [], null, GALAXY);
  const page = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  const gig = plus(7), m = monthsFrom(gig);
  await J.addGig(page, { months: m, day: gig.getDate(), name: 'Marigold Hall', venue: 'Marigold Hall', city: 'Port Fiction', settime: '8:00' });
  await J.closeOverlays(page);

  const day = async (d) => { await J.openTab(page, 'cal', '#sc-cal .dc'); await J.toMonth(page, m); await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d + '$') }) }).first().click(); };
  const empty = gig.getDate() > 20 ? gig.getDate() - 2 : gig.getDate() + 2;
  // POP-MENUS-NAVY: a contact and a saved flyer, made through the app, so their ⋮ can be opened.
  const contacts = async () => { await J.openTab(page, 'band', '#band-roster-menu-btn'); if (!(await page.locator('#contacts-add-btn button').isVisible())) await page.click('#contacts-pill'); await page.waitForSelector('#contacts-add-btn button', { state: 'visible' }); };
  await contacts();
  await page.locator('#contacts-add-btn button').click(); await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-name', 'Lee Lights'); await page.fill('#ct-role', 'Lighting'); await page.click('#contact-save-btn');
  await page.locator('#contacts-list [data-contact-id]', { hasText: 'Lee Lights' }).first().waitFor();
  const flyer = async () => { await day(gig.getDate()); await page.click('#cal-drawer .r633-flyer-pill'); await page.waitForSelector('#oot-flyer :is(.fly-canvas, .fly-saved-img)'); };   // the editor first, the saved flyer after
  await flyer(); await page.click('#oot-flyer .fly-save'); await waitForToast(page, (t) => t.text === 'Flyer saved'); await page.click('#oot-flyer .fly-close');
  // POP-MENUS-NAVY: a rehearsal proposal, through the app (Calendar ⋮ → Rehearsal proposals → + New proposal)
  { await J.openTab(page, 'cal', '#sc-cal .dc'); await page.click('#cal-viewbar .cal-more'); await page.click('#cal-more-menu [data-k="proposals"]');
    await page.click('#proposals-list .r828-proposal-add-btn'); await page.waitForSelector('#reh-sheet .reh-field-title');
    await page.fill('#reh-sheet .reh-field-title', 'Friday run-through');
    const pd = new Date(); pd.setDate(pd.getDate() + 10); await page.locator('#reh-sheet .reh-date-row').first().locator('.reh-date').fill(pd.getFullYear() + '-' + String(pd.getMonth() + 1).padStart(2, '0') + '-' + String(pd.getDate()).padStart(2, '0'));
    await page.click('#reh-sheet .reh-save-proposal'); await waitForToast(page, (t) => t.text.includes('Proposal posted')); }
  const evm = async (kind) => { await day(empty); await page.waitForSelector('#evm.on'); await page.locator('#evm button', { hasText: kind }).click(); };
  const tabMenu = (t, ready, btn) => async () => { await J.openTab(page, t, ready); await page.click(btn); };
  const fromMenu = (t, ready, btn, sheet, label) => async () => { await tabMenu(t, ready, btn)(); await page.locator(sheet + ' .songs-sheet-btn', { hasText: label }).first().click(); };
  const home = (label) => async () => { await J.openTab(page, 'home', '#home-menu-btn'); await page.click('#home-menu-btn'); await (await homeMenuItem(page, label)).click(); };
  const MENU = { sheet: '.oot-action-backdrop > .oot-action-sheet', title: '.songs-sheet-title', close: '.songs-sheet-x' };
  const CARD = { sheet: '.oot-sheet-ov .oot-sheet-card', title: '.onb-brand', close: '.oot-x, .oot-close', labels: '.onb-label' };
  const MO = (id) => ({ sheet: '#' + id + '.on > .mo, #' + id + ' > .mo', title: '.mot', close: '.oot-close, [aria-label^="Close"]' });
  const ITEMS = [
    // Home
    ['Home ⋮', tabMenu('home', '#home-menu-btn', '#home-menu-btn'), MENU, { action: true }],
    ['Home ⋮ → Announcements', home('Announcements'), CARD],
    ['Home ⋮ → What’s new', home('What’s new'), { sheet: '#oot-whatsnew .wn-card', title: '#wn-title', close: '.wn-close' }],
    ['Home ⋮ → Help & tutorials', home('Help & tutorials'), { sheet: '#oot-help .hlp-card', title: '.hlp-head > b', close: '.hlp-close' }],
    ['Home ⋮ → About the beta', home('About the beta'), { sheet: '#oot-beta-notice .bn-card', title: '#oot-beta-t', close: '.bn-x' }],
    ['Home ⋮ → App version & updates', home('App version & updates'), MO('version-modal')],
    // Calendar
    ['Calendar ⋮', async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); await page.click('#cal-viewbar .cal-more'); }, MENU, { action: true }],
    ['Calendar key', tabMenu('cal', '#calendar-hero-menu-btn', '#calendar-hero-menu-btn'), MENU, { action: true }],
    ['New gig', () => evm('Show, performance'), Object.assign(MO('gig-detail-modal'), { labels: '#gd-body label' })],
    ['New rehearsal', () => evm('Practice, run-through, prep'), Object.assign(MO('gig-detail-modal'), { labels: '#gd-body label, #gd-body .oot-form-label' })],
    // CAL-EV-MENU-NAVY: a day card's ⋮ in the Calendar drawer (it was a small navy pop-up); its Cancel… and Delete… are red.
    ['Calendar event ⋮', async () => { await day(gig.getDate()); await page.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Marigold Hall' }).first().locator('.cal-ev-kebab').click(); },
      MENU, { action: true, danger: ['Cancel gig…', 'Delete gig…'] }],
    // POP-MENUS-NAVY: the gig page's ⋮ (from Home's next-gig pill) and the flyer's ⋮ were navy pop-ups too.
    ['Gig page ⋮', async () => { await J.openTab(page, 'home', '#oot-twin .oot-pill-gig'); await page.click('#oot-twin .oot-pill-gig'); await page.click('#oot-show .sv-kebab'); }, MENU, { action: true, danger: ['Cancel gig…'] }],
    ['Flyer ⋮', async () => { await flyer(); await page.click('#oot-flyer .oot-pop-kebab'); }, MENU, { action: true, danger: [] }],
    ['Gig options ⋮', async () => { await J.openGig(page, { months: m, day: gig.getDate() }); await page.click('#gig-detail-modal.on .oot-detail-kebab'); }, MENU, { action: true }],
    ['A proposal’s ⋮', async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); await page.click('#cal-viewbar .cal-more'); await page.click('#cal-more-menu [data-k="proposals"]'); await page.locator('#proposals-list .reh-card .reh-more').first().click(); }, MENU, { action: true, danger: ['Cancel proposal'] }],
    ['Calendar ⋮ → Rehearsal proposals → + New proposal', async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); await page.click('#cal-viewbar .cal-more'); await page.click('#cal-action-sheet [data-k="proposals"]'); await page.click('#proposals-list .r828-proposal-add-btn'); },
      { sheet: '#reh-sheet .reh-sheet-box', title: '.reh-sheet-title', close: 'button[aria-label="Close"]', labels: 'label, .oot-form-label' }],
    // Songs
    ['Songs ⋮', tabMenu('songs', '#songs-menu-btn', '#songs-menu-btn'), MENU, { action: true }],
    ['Song editor ⋮', async () => { await J.openTab(page, 'songs', '#song-search'); await page.fill('#song-search', 'Valerie'); await page.waitForTimeout(600); if (!(await page.locator('#song-info-modal.on').count())) await page.locator('#library-list .song-lib-card', { hasText: 'Valerie' }).first().locator('.song-card-title').click(); await page.waitForSelector('#song-info-modal.on .sd-summary'); await page.click('#si-more'); },
      MENU, { action: true, danger: ['Delete song…'] }],
    ['Songs ⋮ → Import or paste songs', fromMenu('songs', '#songs-menu-btn', '#songs-menu-btn', '#songs-action-sheet', 'Import or paste songs'), MO('import-songs-modal')],
    ['Songs ⋮ → Suggest a song', fromMenu('songs', '#songs-menu-btn', '#songs-menu-btn', '#songs-action-sheet', 'Suggest a song'), CARD],
    // Setlists
    ['Setlists ⋮', tabMenu('sets', '#sll', '#setlists-menu-btn'), MENU, { action: true }],
    ['Setlists ⋮ → Add setlist', fromMenu('sets', '#sll', '#setlists-menu-btn', '#setlists-action-sheet', 'Add setlist'),
      { sheet: '#r636-setlist-create-backdrop > div', title: ':scope > div:first-child > div > div:first-child', close: '#r636-create-x', labels: 'label' }],
    ['Add setlist (chooser)', async () => { await J.openTab(page, 'sets', '#sll'); await page.locator('#sll .oot-needsl .nsl-row', { hasText: 'Marigold' }).locator('.nsl-add').click(); }, MENU, { action: true, danger: [] }],
    ['Setlist actions ⋮', async () => { await J.openTab(page, 'sets', '#sll'); await page.locator('#sll .slc').first().click(); await page.click('#sc-sets button[aria-label="Setlist actions"]'); }, MENU, { action: true }],
    // Chat
    ['Chat ⋮', tabMenu('chat', '#chat-threads .chat-thread-row', '#chat-menu-btn'), MENU, { action: true }],
    ['Chat ⋮ → Search chats', fromMenu('chat', '#chat-threads .chat-thread-row', '#chat-menu-btn', '#chat-action-sheet', 'Search chats'), CARD],
    // Mates
    ['Mates ⋮', tabMenu('band', '#ml', '#band-roster-menu-btn'), MENU, { action: true }],
    ['A bandmate’s ⋮', async () => { await J.openTab(page, 'band', '#ml'); await page.locator('#ml [data-mid]', { hasText: 'Sample Jordan' }).first().locator('.oot-pop-kebab').tap(); }, MENU, { action: true, danger: ['Remove from band…'] }],
    ['A contact’s ⋮', async () => { await contacts(); const r = page.locator('#contacts-list [data-contact-id]', { hasText: 'Lee Lights' }).first(); if (!(await r.locator('.oot-pop-kebab').count())) await r.locator('[data-cid2]').click(); await r.locator('.oot-pop-kebab').tap(); }, MENU, { action: true, danger: ['Delete contact…'] }],
    ['Mates ⋮ → Invite a musician', fromMenu('band', '#ml', '#band-roster-menu-btn', '#band-roster-action-sheet', 'Invite a musician'),
      { sheet: '#oot-invite .inv-card', title: ':scope > div:first-child > .onb-brand', close: '.inv-close', labels: '.onb-label' }],
    ['Mates ⋮ → Share contacts', fromMenu('band', '#ml', '#band-roster-menu-btn', '#band-roster-action-sheet', 'Share contacts'),
      { sheet: '#share-chooser-overlay > div', title: ':scope > div:first-child > div:first-child', close: '.oot-close' }],
  ];
  for (const mode of ['dark', 'light']) {
    await page.evaluate((l) => { try { localStorage.setItem('darkMode', l ? '0' : '1'); } catch (e) {} }, mode === 'light');
    for (const [name, open, sel, opts] of ITEMS) {
      await page.reload(); await J.homeShows(page, BAND);
      await open();
      // A sheet that reads the band first (Invite a musician lists its invitations) draws after that read: wait for it,
      // not a fixed 450 ms, so a slow machine doesn't read "the sheet never opened".
      await page.waitForSelector(typeof sel === 'string' ? sel : sel.sheet, { state: 'attached', timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(450);
      const r = await inspect(page, sel);
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'mc1-' + name.replace(/[^a-z]+/gi, '-').toLowerCase() + '-' + mode + '.png') }); }
      check(r, name, mode, opts || {});
      if (opts && opts.danger) {
        // The danger rows take the app's one danger colour (--oot-danger), as on every other ⋮ (SHORTCUT: computed styles).
        const d = await page.evaluate(() => {
          const sheet = [...document.querySelectorAll('.oot-action-backdrop > .oot-action-sheet')].pop();
          const t = document.createElement('i'); t.style.setProperty('color', 'var(--oot-danger)', 'important'); sheet.appendChild(t); const want = getComputedStyle(t).color; t.remove();
          return { want, rows: [...sheet.querySelectorAll('.songs-sheet-btn')].map((b) => { const l = b.querySelector('.songs-sheet-btn-label'); return [l.textContent.trim(), getComputedStyle(l).color]; }) };
        });
        assert.deepEqual(d.rows.filter(([, c]) => c === d.want).map(([t]) => t), opts.danger, name + ' (' + mode + '): only ' + opts.danger.join(', ') + ' are red (--oot-danger): ' + JSON.stringify(d));
      }
      // × closes it, as a person would.
      const sheet = page.locator(sel.sheet).first();
      await sheet.locator(sel.close).first().click();
      await page.waitForFunction((s) => ![...document.querySelectorAll(s)].some((e) => e.getBoundingClientRect().height > 2 && getComputedStyle(e).display !== 'none' && e.isConnected && !e.closest('[style*="display: none"]')), sel.sheet, { timeout: 5000 })
        .catch(async () => { if (await page.locator(sel.sheet).first().isVisible()) throw new Error(name + ' (' + mode + '): × did not close it'); });
    }
    // The one heading that is not a section title: the gold "line, word, line" divider (divider B) Rich picked on Dec 8
    // and kept on Dec 11, on Chat (Members, after Band Chat); on Mates (before the Contacts card) it is line, star, line
    // since Dec 15 (request 272, option C).
    for (const [tab, ready, sel, word, shotName] of [
      ['chat', '#chat-threads .chat-thread-row', '#chat-threads > .oot-gold-word', 'Members', 'chat-divider'],
      ['band', '#ml', '#mates-contacts-heading.oot-gold-word', 'Contacts', 'mates-divider'],
    ]) {
      await page.reload(); await J.homeShows(page, BAND);
      await J.openTab(page, tab, ready);
      // The list can redraw once more as the band's data arrives (the divider is rebuilt with it): retry the scroll
      // until the redrawn divider holds still, rather than scrolling a node that is about to be replaced.
      const dv = page.locator(sel);
      for (let i = 0; ; i++) {
        try { await dv.scrollIntoViewIfNeeded({ timeout: 3000 }); break; }
        catch (e) { if (i >= 4) throw e; await page.waitForTimeout(400); }
      }
      await page.waitForTimeout(300);
      const d = await divider(page, sel);
      const at = word + ' divider (' + mode + ')';
      assert.equal(await page.getByRole('heading', { name: word, exact: true }).count(), 1, at + ': still a heading for screen readers');
      assert.equal(d.word, word, at + ': the word');
      assert.equal(d.display, 'flex', at + ': line, word, line in a row');
      assert.equal(d.lines.length, 2, at + ': two lines');
      for (const l of d.lines) {
        assert.ok(l.w >= 40 && l.h >= 4 && l.h <= 6, at + ': each line is a visible gold bar: ' + JSON.stringify(l));
        assert.match(l.bg, mode === 'light' ? /rgb\(212, 160, 23\)/ : /rgb\(245, 197, 24\)/, at + ': the line is gold');
        assert.ok(Math.abs(l.mid - d.wordMid) <= 3, at + ': the lines sit level with the word');
      }
      assert.ok(d.lines[0].right <= d.wordLeft && d.lines[1].left >= d.wordRight, at + ': a line each side of the word');
      if (tab === 'band') {
        // Request 272 (Dec 15, option C): on Mates the divider is line, gold star, line; the header already says
        // ROSTER & CONTACTS and the card below reads CONTACTS. The word stays the heading's name for screen readers.
        const star = await page.locator(sel + ' > b').evaluate((el) => { const c = getComputedStyle(el, '::before'); return { content: c.content, color: c.color, fontSize: getComputedStyle(el).fontSize }; });
        assert.match(star.content, /✦/, at + ': a gold star between the lines');
        assert.equal(star.color, mode === 'light' ? 'rgb(200, 147, 12)' : 'rgb(245, 197, 24)', at + ': the star is gold');
        assert.equal(star.fontSize, '0px', at + ': the word itself is not shown twice');
      } else {
        assert.equal(d.color, d.shLabel, at + ': the word takes the section-title gold (--sh-label)');
        assert.equal(d.color, mode === 'light' ? 'rgb(122, 88, 0)' : 'rgb(245, 197, 24)', at + ': #f5c518 dark, #7a5800 light');
        assert.ok(d.contrast >= 4.5, at + ': the word reads at AA on the page: ' + d.contrast);
        assert.equal(d.font, 'Russo One', at + ': the Dec 8 type');
        assert.equal(d.transform, 'uppercase', at + ': capitals, as approved on Dec 8');
        assert.equal(d.bgWord, mode === 'light' ? 'rgb(255, 248, 223)' : 'rgb(11, 26, 51)', at + ': the word in the live app\'s pill (navy dark, cream light; PAGES-BACK-TO-LIVE)');
      }
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, shotName + '-' + mode + '.png') }); }
    }
  }
  // A tap on the backdrop closes the ⋮ sheets too (the Calendar key, which was a dropdown).
  await J.openTab(page, 'cal', '#calendar-hero-menu-btn');
  await page.click('#calendar-hero-menu-btn');
  await page.waitForSelector('#cal-key-backdrop #cal-legend-panel.cal-legend-open');
  await page.locator('#cal-key-backdrop').click({ position: { x: 6, y: 6 } });
  await page.waitForSelector('#cal-key-backdrop', { state: 'detached' });
  assert.equal(await page.locator('#cal-legend-panel.cal-legend-open').count(), 0, 'the key closed');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close();
});
