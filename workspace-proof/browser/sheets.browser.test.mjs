// Sheets ("sub-menus") SH1–SH2: the one sheet system (css/oot-sheets.css, "A · Stage Blue", picked by the bandleader on
// Dec 9: "the headings of the fields should be the same color across, the titles should be a certain color").
// A bandleader starts a band, fills it as a practice band, books a gig with every field, a rehearsal with its notes
// left empty, puts a song on the rehearsal, adds a contact, saves the gig's flyer and proposes a rehearsal, all through the app's screens. Then, in dark and in light, he opens
// Gig details, Rehearsal Details, the song editor, the gig page from Home, Edit gig, Add event, the gig's ⋮ menu, a
// Calendar day card's ⋮ (the rehearsal's), a bandmate's and a contact's ⋮, the gig page's ⋮, the song editor's ⋮, the
// flyer's ⋮, the Add setlist chooser, a rehearsal proposal's ⋮ (the old navy pop-ups, POP-MENUS-NAVY), the Songs, Setlists and Mates ⋮ menus, Add to rehearsal, Suggest a song, a mate's phone & email, Home ⋮ → My notifications,
// Display mode and Arrange tabs, and the confirmation before deleting the gig (never answered: the next sheet reloads
// the app, so the gig stays). Across all of them:
//   - every field label is drawn in one colour, every sheet title in one colour (SH1);
//   - no text in any open sheet reads under WCAG AA, measured against the pixels behind it (SH1);
//   - no ✨ badge on any sheet, no title sitting on a button; an empty field reads "Not set"; the song editor's header Save, ⋮ and × don't overlap
//     each other or the title (SH2).
//
// Shortcuts a customer can't take: accounts are made in the emulator; `samples=1` stands for the staging build's flag
// that offers Home ⋮ → Fill practice band (tapped like a person would); light mode is set through the app's saved
// preference (localStorage darkMode=0) before load instead of tapping its Light button; colours, positions and the
// contrast reading are taken in the page (page.evaluate). Nothing is seeded.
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
import { measure, ratios } from './contrast.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_SHEETS_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-sh-'));
const BAND = 'Velvet Static Practice';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

// The roles, as the sheet system names them (css/oot-sheets.css sections 2 and 5).
const LABELS = '.r366-gig-label, .r366-gig-kicker, #si-edit-label, .si-flabel, #oot-show .sv-grid span, #oot-show .sv-sec > span, .sd-fact > span, .onb-label, .sp-dest-label';
const TITLES = '.ov.on .mot, #app-confirm-title, .oot-action-sheet .songs-sheet-title, .oot-sheet-card > div:first-child > .onb-brand, #oot-show .sv-band';

function dayFromToday(n) {
  const t = new Date(), d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n);
  return { months: (d.getFullYear() - t.getFullYear()) * 12 + d.getMonth() - t.getMonth(), day: d.getDate() };
}
async function openDay(page, { months, day }, kind) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await page.locator('#cal-drawer .cal-event-detail-card', { hasText: kind }).first().locator('.cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', title); await page.waitForTimeout(600);
  if (!(await page.locator('#song-info-modal.on').count())) await page.locator('#library-list .song-lib-card', { hasText: title }).first().locator('.song-card-title').click();
  await page.waitForSelector('#song-info-modal.on .sd-summary');
}

/** In the page: computed colours of the labels and titles inside the open sheet. */
async function roles(page, sel) {
  return page.evaluate(({ sel, LABELS, TITLES }) => {
    const root = document.querySelector(sel); if (!root) return null;
    const shown = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && el.textContent.trim(); };
    const col = (el) => { const cs = getComputedStyle(el); return cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color; };
    const pick = (q) => [...root.querySelectorAll(q), ...(root.matches(q) ? [root] : [])].filter(shown).map((el) => ({ text: el.textContent.trim().slice(0, 30), color: col(el) }));
    // The ✨ badge: a ::before / ::after on the sheet, its card or its header that draws something.
    const badges = [root, ...root.querySelectorAll('.mo, .moh, .mot, .oot-sheet-card, .songs-sheet-head')].flatMap((el) => ['::before', '::after'].map((pe) => {
      const c = getComputedStyle(el, pe); return c.display !== 'none' && /✨/.test(c.content || '') ? (el.id || el.className) + pe : null; })).filter(Boolean);
    // The title must not sit on a button (the old ⋮ menus placed it 64 px down, over the first row).
    const box = (el) => el.getBoundingClientRect();
    const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const covered = [...root.querySelectorAll(TITLES), ...(root.matches(TITLES) ? [root] : [])].filter(shown).flatMap((t) => [...root.querySelectorAll('button')].filter(shown)
      .filter((b) => !b.contains(t) && !t.contains(b) && hit(box(t), box(b))).map((b) => t.textContent.trim().slice(0, 20) + ' on ' + b.textContent.trim().slice(0, 20)));
    return { labels: pick(LABELS), titles: pick(TITLES), badges, covered, sparkles: /✨/.test(root.innerText) };
  }, { sel, LABELS, TITLES });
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

const seen = {};   // mode → sheet → { labels, titles, badges, items, empties, header }

// Approved exception (the bandleader, Dec 12, option B): the ⋮ menus' Delete / Remove / Cancel words are bold red
// (#ff4757) on the royal-blue row, about 2.2:1, carried by a solid red icon tile. Only those words, only that red, never under 2.2.
const dangerOk = (it) => /^(Delete|Remove|Cancel)\b/.test(String(it.text || '')) && /^#ff4757$/i.test(String(it.fg || '')) && it.ratio >= 2.2;
test('SH1 every sheet: one field-label colour, one title colour, and every text at WCAG AA, dark and light', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const lead = await J.phone('SH-lead', [], null, CTX);
  const page = lead.page;
  page.setDefaultTimeout(10000);
  await J.startBand(lead, 'Dale Fiction', 'dale@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  const G = dayFromToday(2), R = dayFromToday(4), E = dayFromToday(6);
  await J.addGig(page, { ...G, name: 'Harbor Lights Night', venue: 'Pier Street Hall', street: '1200 Ocean Ave.', city: 'Seaside Bay', loadin: '5:30 PM', sc: '6:45 PM', settime: '8:00 PM', notes: 'Black shirts. Bring the spare snare.' });
  await J.addRehearsal(page, { ...R, title: 'Rehearsal', loc: "Dana's garage", start: '7:00 PM', end: '9:00 PM' });
  await openSong(page, 'Proud Mary');
  await page.click('#song-info-modal .sd-add-reh');
  await page.waitForSelector('#oot-song-pick .sp-add');
  await page.click('#oot-song-pick button.sp-row');   // tick the one rehearsal (ADD-MULTI: nothing is ticked at first)
  await page.click('#oot-song-pick .sp-add');
  await waitForToast(page, (t) => /^Added to /.test(t.text));
  await page.locator('#song-info-modal.on [aria-label="Close song details"]').click();
  // POP-MENUS-NAVY: a contact (Mates → + Add contact) and the gig's saved flyer, so their ⋮ can be opened.
  const contacts = async (p) => { await J.openTab(p, 'band', '#band-roster-menu-btn'); if (!(await p.locator('#contacts-add-btn button').isVisible())) await p.click('#contacts-pill'); await p.waitForSelector('#contacts-add-btn button', { state: 'visible' }); };
  await contacts(page);
  await page.locator('#contacts-add-btn button').click(); await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-name', 'Lee Lights'); await page.fill('#ct-role', 'Lighting'); await page.click('#contact-save-btn');
  await page.locator('#contacts-list [data-contact-id]', { hasText: 'Lee Lights' }).first().waitFor();
  const flyer = async (p) => {
    await J.openTab(p, 'cal', '#sc-cal .dc'); await J.toMonth(p, G.months);
    await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + G.day + '$') }) }).first().click();
    await p.click('#cal-drawer .r633-flyer-pill'); await p.waitForSelector('#oot-flyer :is(.fly-canvas, .fly-saved-img)');   // the editor first, the saved flyer after
  };
  await flyer(page); await page.click('#oot-flyer .fly-save'); await waitForToast(page, (t) => t.text === 'Flyer saved'); await page.click('#oot-flyer .fly-close');
  // POP-MENUS-NAVY: a rehearsal proposal, through the app (Calendar ⋮ → Rehearsal proposals → + New proposal)
  { await J.openTab(page, 'cal', '#sc-cal .dc'); await page.click('#cal-viewbar .cal-more'); await page.click('#cal-more-menu [data-k="proposals"]');
    await page.click('#proposals-list .r828-proposal-add-btn'); await page.waitForSelector('#reh-sheet .reh-field-title');
    await page.fill('#reh-sheet .reh-field-title', 'Friday run-through');
    const pd = new Date(); pd.setDate(pd.getDate() + 10); await page.locator('#reh-sheet .reh-date-row').first().locator('.reh-date').fill(pd.getFullYear() + '-' + String(pd.getMonth() + 1).padStart(2, '0') + '-' + String(pd.getDate()).padStart(2, '0'));
    await page.click('#reh-sheet .reh-save-proposal'); await waitForToast(page, (t) => t.text.includes('Proposal posted')); }
  const dec = await lead.ctx.newPage(); await dec.goto('about:blank');

  const SHEETS = [
    ['gig-details', '#gig-detail-modal', (p) => openDay(p, G, 'Harbor Lights Night')],
    ['rehearsal-details', '#gig-detail-modal', (p) => openDay(p, R, 'Rehearsal')],
    ['song-editor', '#song-info-modal', (p) => openSong(p, 'Billie Jean')],
    ['show-view', '#oot-show', async (p) => { await J.openTab(p, 'home', '#oot-twin .oot-pill-gig'); await p.click('#oot-twin .oot-pill-gig'); await p.waitForSelector('#oot-show .sv-title'); }],
    ['edit-gig', '#gig-detail-modal', async (p) => { await openDay(p, G, 'Harbor Lights Night'); await editFromDetails(p); await p.waitForSelector('#gd-name');
      // SHEET-EDITGIG-CLIP: the booking contact's label and its hint read in full (measured with the field's own font).
      const clip = await p.evaluate(() => {
        const inp = document.getElementById('gd-contact'), lbl = inp.parentElement.querySelector('label');
        const cs = getComputedStyle(inp), c = document.createElement('canvas').getContext('2d'); c.font = cs.font;
        const room = inp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        return { label: lbl.scrollWidth > lbl.clientWidth + 1 ? lbl.textContent : '', hint: c.measureText(inp.placeholder).width > room + 1 ? inp.placeholder : '' };
      });
      if (clip.label || clip.hint) throw new Error('Edit gig booking contact is cut off: ' + JSON.stringify(clip));
    }],
    ['add-event', '#evm', async (p) => {
      await J.openTab(p, 'cal', '#sc-cal .dc'); await J.toMonth(p, E.months);
      await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + E.day + '$') }) }).first().click();
      await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
      if (!(await p.locator('#evm.on').count())) await p.locator('#cal-drawer .cal-drawer-add-btn').first().click();
      await p.waitForSelector('#evm.on');
    }],
    ['gig-menu', '#detail-action-sheet', async (p) => { await openDay(p, G, 'Harbor Lights Night'); await p.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab'); await p.waitForSelector('#detail-action-sheet .songs-sheet-btn'); }],
    // CAL-EV-MENU-NAVY: a Calendar day card's ⋮ is the same ⋮ sheet (it was a small navy pop-up).
    ['event-menu', '#cal-ev-sheet', async (p) => {
      await J.openTab(p, 'cal', '#sc-cal .dc'); await J.toMonth(p, R.months);
      await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + R.day + '$') }) }).first().click();
      await p.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Rehearsal' }).first().locator('.cal-ev-kebab').click();
      await p.waitForSelector('.oot-action-backdrop > #cal-ev-sheet.oot-action-sheet .cal-ev-share');
    }],
    // POP-MENUS-NAVY: the other old navy pop-ups are the same ⋮ sheet.
    ['mate-menu', '.cal-ev-menu[data-for^="mbr-"]', async (p) => { await J.openTab(p, 'band', '#ml'); await p.locator('#ml [data-mid]', { hasText: 'Sample Jordan' }).first().locator('.oot-pop-kebab').tap(); await p.waitForSelector('.oot-action-backdrop > .oot-action-sheet .mbr-edit'); }],
    ['contact-menu', '.cal-ev-menu[data-for^="ct-"]', async (p) => {
      await contacts(p); const r = p.locator('#contacts-list [data-contact-id]', { hasText: 'Lee Lights' }).first();
      if (!(await r.locator('.oot-pop-kebab').count())) await r.locator('[data-cid2]').click();
      await r.locator('.oot-pop-kebab').tap(); await p.waitForSelector('.oot-action-backdrop > .oot-action-sheet .oot-contact-edit');
    }],
    ['show-menu', '.cal-ev-menu[data-for^="show-"]', async (p) => { await J.openTab(p, 'home', '#oot-twin .oot-pill-gig'); await p.click('#oot-twin .oot-pill-gig'); await p.click('#oot-show .sv-kebab'); await p.waitForSelector('.oot-action-backdrop > .oot-action-sheet .sv-m-edit'); }],
    ['song-menu', '.cal-ev-menu[data-for="song-editor"]', async (p) => { await openSong(p, 'Valerie'); await p.click('#si-more'); await p.waitForSelector('.oot-action-backdrop > .oot-action-sheet .si-delete-item'); }],
    ['flyer-menu', '.cal-ev-menu[data-for="saved-flyer"]', async (p) => { await flyer(p); await p.click('#oot-flyer .oot-pop-kebab'); await p.waitForSelector('.oot-action-backdrop > .oot-action-sheet .fly-edit'); }],
    ['add-setlist-menu', '.cal-ev-menu[data-for="add-setlist"]', async (p) => { await J.openTab(p, 'sets', '#sll'); await p.locator('#sll .oot-needsl .nsl-row', { hasText: 'Harbor Lights' }).locator('.nsl-add').click(); await p.waitForSelector('.oot-action-backdrop > .oot-action-sheet .nsl-new'); }],
    ['proposal-menu', '.cal-ev-menu[data-for^="reh-"]', async (p) => {
      await J.openTab(p, 'cal', '#sc-cal .dc'); await p.click('#cal-viewbar .cal-more'); await p.click('#cal-more-menu [data-k="proposals"]');
      await p.locator('#proposals-list .reh-card .reh-more').first().click(); await p.waitForSelector('.oot-action-backdrop > .reh-more-menu [data-reh-action="edit"]'); }],
    ['songs-menu', '#songs-action-sheet', async (p) => { await J.openTab(p, 'songs', '#songs-menu-btn'); await p.click('#songs-menu-btn'); await p.waitForSelector('#songs-action-sheet .songs-sheet-btn'); }],
    ['add-to-rehearsal', '#oot-song-pick', async (p) => { await openSong(p, 'Valerie'); await p.click('#song-info-modal .sd-add-reh'); await p.waitForSelector('#oot-song-pick .sp-add'); }],
    ['suggest-song', '#oot-sugg', async (p) => { await J.openTab(p, 'songs', '#songs-menu-btn'); await p.click('#songs-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: 'Suggest a song' }).first().click(); await p.waitForSelector('#oot-sugg .sg-card[data-view="form"]'); }],
    ['member-contact', '#oot-mbr-contact', async (p) => {
      await J.openTab(p, 'band', '#band-roster-menu-btn');
      await p.locator('#ml [data-mid]', { hasText: 'Sample Jordan' }).first().locator('.oot-pop-kebab').tap();
      await p.click('.cal-ev-menu .mbr-contact'); await p.waitForSelector('#oot-mbr-contact .mc-ph');
    }],
    ['setlists-menu', '#setlists-action-sheet', async (p) => { await J.openTab(p, 'sets', '#setlists-menu-btn'); await p.click('#setlists-menu-btn'); await p.waitForSelector('#setlists-action-sheet .songs-sheet-btn'); }],
    ['band-menu', '#band-roster-action-sheet', async (p) => { await J.openTab(p, 'band', '#band-roster-menu-btn'); await p.click('#band-roster-menu-btn'); await p.waitForSelector('#band-roster-action-sheet .songs-sheet-btn'); }],
    ['my-notifications', '#oot-prefs .oot-sheet-card', async (p) => { await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuItem(p, 'My notifications')).click(); await p.waitForSelector('#oot-prefs .np-row'); }],
    // The original app's own pop-ups (phase 3): Home ⋮ entries, and the named confirmation before deleting a gig.
    ...[['display-mode', 'Display mode'], ['reorder', 'Arrange tabs']].map(([id, label]) => [id, '#' + id + '-modal > .mo', async (p) => {
      await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuItem(p, label)).click(); await p.waitForSelector('#' + id + '-modal.on');
    }]),
    ['confirm-delete', '#app-confirm-card', async (p) => {
      await openDay(p, G, 'Harbor Lights Night'); await p.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
      await p.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Delete gig' }).first().click(); await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
    }],
  ];
  const errors = [];
  for (const mode of ['dark', 'light']) {
    await lead.ctx.addInitScript((m) => { try { localStorage.setItem('darkMode', m === 'light' ? '0' : '1'); } catch (e) {} }, mode);
    const S = seen[mode] = {};
    for (const [key, sel, open] of SHEETS) {
      try {
        await page.goto(J.appUrl()); await J.homeShows(page, BAND);
        await open(page);
        await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
        await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(600);
        const r = await roles(page, sel);
        const m = await measure(page);
        fs.writeFileSync(path.join(OUT, `${mode}-${key}.png`), m.shotA);
        r.items = await ratios(dec, m, CTX.deviceScaleFactor);
        r.empties = await page.locator(sel + ' .oot-empty').allTextContents();
        if (key === 'song-editor') r.header = await page.evaluate(() => [...document.querySelectorAll('#song-info-modal .moh :is(.mot, .si-head-save, #si-more, button[onclick*="clM"], [aria-label="Close song details"])')]
          .filter((e) => e.getBoundingClientRect().width > 0).map((e) => { const b = e.getBoundingClientRect(); return { n: e.id || e.className || e.tagName, l: b.left, t: b.top, r: b.right, b: b.bottom }; }));
        // A long sheet is read further down too: scroll it a screen at a time (as a thumb would) and measure again.
        for (let i = 1; i <= 4; i++) {
          const moved = await page.evaluate(({ sel, i }) => {
            const root = document.querySelector(sel); if (!root) return false;
            const sc = [root, ...root.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 80 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
            if (!sc || sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2) return false;
            sc.scrollTop = Math.round(sc.clientHeight * 0.8 * i); return true;
          }, { sel, i });
          if (!moved) break;
          await page.waitForTimeout(300);
          const m2 = await measure(page);
          if (i === 1) fs.writeFileSync(path.join(OUT, `${mode}-${key}-2.png`), m2.shotA);
          r.items.push(...await ratios(dec, m2, CTX.deviceScaleFactor));
        }
        S[key] = r;
      } catch (e) { errors.push(mode + '/' + key + ': ' + String(e.message).split('\n')[0]); await page.screenshot({ path: path.join(OUT, `fail-${mode}-${key}.png`) }).catch(() => {}); }
      await J.closeOverlays(page).catch(() => {});
    }
  }
  fs.writeFileSync(path.join(OUT, 'sheets.json'), JSON.stringify(seen, null, 1));
  assert.deepEqual(errors, [], 'every sheet opened');
  for (const mode of ['dark', 'light']) {
    const S = seen[mode];
    const labelColors = {}, titleColors = {};
    for (const [k, r] of Object.entries(S)) {
      for (const l of r.labels) (labelColors[l.color] = labelColors[l.color] || []).push(k + ': ' + l.text);
      for (const t of r.titles) (titleColors[t.color] = titleColors[t.color] || []).push(k + ': ' + t.text);
    }
    assert.ok(Object.keys(labelColors).length >= 1 && Object.values(labelColors).flat().length > 20, mode + ': field labels were found');
    assert.equal(Object.keys(labelColors).length, 1, mode + ': one field-label colour on every sheet, got ' + JSON.stringify(labelColors, null, 1));
    assert.equal(Object.keys(titleColors).length, 1, mode + ': one title colour on every sheet, got ' + JSON.stringify(titleColors, null, 1));
    const low = Object.entries(S).flatMap(([k, r]) => r.items.filter((i) => i.ratio < i.need && !dangerOk(i)).map((i) => `${k}: "${i.text}" ${i.sel} ${i.fg} on ${i.bg} = ${i.ratio}/${i.need}`));
    assert.deepEqual(low, [], mode + ': every text in every sheet reads at WCAG AA');
  }
});

test('SH2 no ✨ badges, empty fields read "Not set", and the song editor header items don\'t collide', async () => {
  for (const mode of ['dark', 'light']) {
    const S = seen[mode]; assert.ok(S && S['gig-details'], 'SH1 ran');
    for (const [k, r] of Object.entries(S)) assert.deepEqual(r.badges, [], `${mode}/${k}: no ✨ badge`);
    for (const [k, r] of Object.entries(S)) assert.deepEqual(r.covered, [], `${mode}/${k}: the title sits on no button`);
    // The rehearsal was saved with no notes: its Notes read "Not set", not a lone dash.
    assert.ok(S['rehearsal-details'].empties.includes('Not set'), mode + ': empty rehearsal notes read Not set ' + JSON.stringify(S['rehearsal-details'].empties));
    for (const [k, r] of Object.entries(S)) assert.ok(!r.items.some((i) => /^[—–]$/.test(i.text)), `${mode}/${k}: no lone dash for an empty value`);
    const h = S['song-editor'].header;
    assert.ok(h.length >= 3, 'title, Save/⋮ and × found: ' + JSON.stringify(h));
    for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) {
      const a = h[i], b = h[j], overlap = a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
      assert.ok(!overlap, `${mode}: song editor header: ${a.n} overlaps ${b.n}`);
    }
  }
});
