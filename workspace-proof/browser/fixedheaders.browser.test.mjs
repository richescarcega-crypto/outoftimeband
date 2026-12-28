// FIXED-HEADS (Rich's phone review, Dec 10, Galaxy + Chrome): "on Mates → Contacts, scrolling down makes the Mates
// header scroll out of sight; on Songs the header stays put and only the content scrolls — make every tab like Songs",
// "every pop-up's title bar (title, ✕, ⋮, Save) stays; only the body scrolls", and "labels still in ALL CAPS".
//
// A bandleader starts a band on a 390 × 844 phone and fills it as a practice band, books a gig and a rehearsal, all
// through the app's screens; a bandmate joins on her own phone from the invitation link. Then, in dark and light:
//   FH1 every tab (Home, Calendar Month and Agenda, Songs, Setlists, Chat, Mates with Contacts open, Pay): after the
//       thumb scrolls the content (mouse wheel over it), the header's top is at the same y and the tab itself has not
//       scrolled; Mates and Songs, which are longer than the phone, did scroll their content. The bandmate's too.
//   FH2 long sheets (Change the gig, Add contact, My notifications, Band photo) and a ⋮ menu on a short screen: after
//       scrolling the body to its end, the title and its ✕ are still at the top, on screen, not covered.
//   FH3 the keyboard: a field at the bottom of Add contact, and the Songs search, with the screen made shorter the way
//       Android makes room for the keyboard: the title bar stays, the field is in view, the tab bar steps aside.
//   FH4 sentence case: the labels and titles Rich listed read in sentence case on screen ("Venue · public", "Who needs
//       to know", "Band photo", "Or add a new image", "Add Twist and Shout to a rehearsal", "Cue for this rehearsal
//       (optional)", "Phone", "Email", "Edit details", "Title"), and no shared form-label class draws capitals; the Home
//       pills keep their tag capitals. COLOUR-E (Dec 11, "gold titles on Stage Blue"): the read-only section titles —
//       the gig page's "Load-in" / "Show", Gig details, Song details' facts, the ⋮ sheets' group headings, Pay's —
//       are drawn in gold capitals by design (css/oot-colour-e.css section 6), so they are checked word for word,
//       ignoring case, and are the one exception to the capitals check. CAPS-LEFT: the gig page's "Open in Maps", Mates'
//       "Contact list" pill and the + event choices (Gig, Blackout…) read as written, with no CSS case change.
//
// Shortcuts a customer can't take: accounts are made in the emulator; `samples=1` stands for the staging build's flag
// that offers Home ⋮ → Fill practice band (tapped like a person would); light mode is set through the app's saved
// preference (localStorage darkMode=0) before load instead of tapping its Light button; the keyboard is stood in for by
// making the browser window shorter (page.setViewportSize), and the short screen for the ⋮ menu the same way; positions,
// computed styles and what lies under a point are read in the page (page.evaluate). Nothing is seeded.
import { test, before, after } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, homeMenuImage, journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_FH_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-fh-'));
const BAND = 'Velvet Static Practice';
const GIG = 'Harbor Lights Night';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const MODES = (process.env.OOT_FH_MODES || 'dark,light').split(',');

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
async function gigMenu(page, G) { await openDay(page, G, GIG); await page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab'); await page.waitForSelector('#detail-action-sheet .songs-sheet-btn'); }
async function openSong(p, title) {
  await J.openTab(p, 'songs', '#song-search'); await p.fill('#song-search', title); await p.waitForTimeout(600);
  if (!(await p.locator('#song-info-modal.on').count())) await p.locator('#library-list .song-lib-card', { hasText: title }).first().locator('.song-card-title').click();
  await p.waitForSelector('#song-info-modal.on #si-facts');
}
async function addContactSheet(p) {
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  if (!(await p.locator('#contacts-add-btn button').isVisible())) await p.click('#contacts-pill');
  await p.waitForSelector('#contacts-add-btn button', { state: 'visible' }); await p.click('#contacts-add-btn button');
  await p.waitForSelector('#contact-modal.on #ct-name'); await p.locator('#ct-name').blur();
}
const hideToasts = (p) => p.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
/** Wheel over a point (a thumb's swipes). Returns how far the content under it moved, and how far down it now is. */
async function swipe(page, x, y, times = 10) {
  await page.mouse.move(x, y);
  const pos = () => page.evaluate(([x, y]) => { let s = 0; for (let e = document.elementFromPoint(x, y); e; e = e.parentElement) s += e.scrollTop; return s + scrollY; }, [x, y]);
  const start = await pos();
  for (let i = 0; i < times; i++) { await page.mouse.wheel(0, 500); await page.waitForTimeout(90); }
  await page.waitForTimeout(300);
  return { moved: (await pos()) - start, at: await pos() };
}

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

let lead, sam, G, R;
async function setUp() {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  lead = await J.phone('FH-lead', [], null, CTX);
  const page = lead.page; page.setDefaultTimeout(10000);
  await J.startBand(lead, 'Dale Fiction', 'dale@example.test', BAND);
  const link = await J.inviteLink(page);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  G = dayFromToday(2); R = dayFromToday(4);
  await J.addGig(page, { ...G, name: GIG, venue: 'Pier Street Hall', street: '1200 Ocean Ave.', city: 'Seaside Bay', loadin: '5:30 PM', sc: '6:45 PM', settime: '8:00 PM', notes: 'Black shirts. Bring the spare snare.' });
  await J.addRehearsal(page, { ...R, title: 'Rehearsal', loc: "Dana's garage", start: '7:00 PM', end: '9:00 PM' });
  sam = await J.phone('FH-sam', [], null, CTX); sam.page.setDefaultTimeout(10000);
  await J.join(sam, link, 'Sam Fiction', 'sam@example.test', BAND);
}
async function inMode(s, mode) { await s.ctx.addInitScript((m) => { try { localStorage.setItem('darkMode', m === 'light' ? '0' : '1'); } catch (e) {} }, mode); }

/** The tab's header: its top, and whether the tab itself (not its body) scrolled. */
const headOf = (page, id) => page.evaluate((id) => {
  const sc = document.getElementById('sc-' + id);
  const h = sc.querySelector('#songs-hero, .oot-hero-tab, .hero');
  const r = h.getBoundingClientRect(), bar = document.getElementById('oot-band-bar').getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 8);
  return { top: Math.round(r.top), bottom: Math.round(r.bottom), bar: Math.round(bar.top), tabScroll: Math.round(sc.scrollTop), onTop: !!hit && (hit === h || h.contains(hit)) };
}, id);

const TABS = [
  ['home', '#home-menu-btn'], ['cal', '#calendar-hero-menu-btn'], ['cal-agenda', '#calendar-hero-menu-btn'], ['songs', '#songs-menu-btn'],
  ['sets', '#setlists-menu-btn'], ['chat', '#chat-threads'], ['band', '#band-roster-menu-btn'], ['pay', '#pay-menu-btn'],
];
async function openTabView(p, key, sel) {
  const id = key.replace(/-.*/, '');
  await J.openTab(p, id, sel);
  if (id === 'cal') { const v = key === 'cal-agenda' ? 'agenda' : 'month'; if (await p.locator(`#cal-viewseg button[data-v="${v}"][aria-pressed="false"]`).count()) await p.click(`#cal-viewseg button[data-v="${v}"]`); }
  if (key === 'band' && !(await p.locator('#contacts-add-btn button').isVisible())) await p.click('#contacts-pill');
  await p.waitForTimeout(500);
  return id;
}

test('FH1 every tab keeps its header still while its content scrolls (leader and bandmate, dark and light, 390 × 844)', { timeout: 1800000 }, async () => {
  await setUp();
  const scrolled = {};
  for (const mode of MODES) {
    for (const [who, s, list] of [['lead', lead, TABS], ['sam', sam, TABS.filter(([k]) => ['band', 'songs'].includes(k))]]) {
      await inMode(s, mode);
      const p = s.page; await p.goto(J.appUrl()); await J.homeShows(p, BAND);
      for (const [key, sel] of list) {
        const id = await openTabView(p, key, sel); await hideToasts(p);
        const h0 = await headOf(p, id);
        await p.screenshot({ path: path.join(OUT, `${mode}-${who}-tab-${key}-0.png`) });
        // Swipe the content in two places under the header: its middle and near its bottom.
        let down = 0; for (const y of [Math.round((h0.bottom + 790) / 2), 760]) down = Math.max(down, (await swipe(p, 195, y, 6)).at);
        const h1 = await headOf(p, id);
        await p.screenshot({ path: path.join(OUT, `${mode}-${who}-tab-${key}-1.png`) });
        const tag = `${mode} ${who} ${key}`;
        assert.equal(h1.top, h0.top, `${tag}: the header stays at y=${h0.top} (now ${h1.top})`);
        assert.ok(h1.top >= h0.bar && h1.top < 120, `${tag}: the header is on screen under the band banner (${h1.top})`);
        assert.equal(h1.bar, 0, `${tag}: the band banner stays at the top`);
        assert.equal(h1.tabScroll, 0, `${tag}: the tab itself never scrolls, only its body`);
        assert.ok(h1.onTop, `${tag}: nothing scrolls over the header`);
        scrolled[`${who} ${key}`] = Math.max(scrolled[`${who} ${key}`] || 0, down);
      }
    }
  }
  // The long ones really did scroll (else the check above proves nothing for them).
  for (const k of ['lead band', 'lead songs', 'sam band', 'sam songs']) assert.ok(scrolled[k] > 100, `${k}: the content is scrolled under the header (${scrolled[k]} px down)`);
});

/** The open sheet's close button, its title and how far its body has scrolled. */
const sheetState = (page, box) => page.evaluate((box) => {
  const vis = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const card = [...document.querySelectorAll(box)].filter(vis).pop(); if (!card) return null;
  const x = [...card.querySelectorAll('button.oot-close')].filter(vis)[0]; if (!x) return null;
  const title = [...card.querySelectorAll('.onb-brand, .songs-sheet-title, .mot, .ct-top .ct-title, .ct-top b')].filter(vis)[0];
  let sc = null; for (let e = x.parentElement; e; e = e.parentElement) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 2) { sc = e; break; } }
  // A sheet whose title bar sits outside its scrolling body (the Band photo sheet, MEDIA-SHEET-SIMPLE): that body.
  if (!sc) sc = [...card.querySelectorAll('*')].find((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2) || null;
  const xr = x.getBoundingClientRect(), tr = title ? title.getBoundingClientRect() : xr, cr = card.getBoundingClientRect();
  const hit = (el, r) => { const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === el || el.contains(e)); };
  return { x: Math.round(xr.top), title: Math.round(tr.top), titleText: title ? title.textContent.trim() : '', xOnTop: hit(x, xr), titleOnTop: title ? hit(title, tr) : true,
    inView: xr.top >= 0 && xr.bottom <= innerHeight && tr.top >= 0, card: { x: Math.round(cr.left + cr.width / 2), y: Math.round(Math.min(cr.bottom - 50, cr.top + cr.height * 0.65)) },
    scrollTop: sc ? Math.round(sc.scrollTop) : 0, room: sc ? sc.scrollHeight - sc.clientHeight : 0 };
}, box);

test('FH2 a long sheet keeps its title bar while its body scrolls to the end (dark and light)', { timeout: 1800000 }, async () => {
  if (!lead) await setUp();
  const page = lead.page;
  const SHEETS = [
    ['change-gig', '#oot-gc .oot-sheet-card', async (p) => { await gigMenu(p, G); await p.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Send a gig change' }).first().click(); await p.waitForSelector('#oot-gc .gc-save'); }],
    ['add-contact', '#contact-modal.on .ct-card', addContactSheet],
    ['my-notifications', '#oot-prefs .oot-sheet-card', async (p) => { await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuItem(p, 'My notifications')).click(); await p.waitForSelector('#oot-prefs .np-row'); }],
    // The Band photo sheet fits a phone (MEDIA-SHEET-SIMPLE); on a short screen it scrolls, and a swipe that starts on
    // its photo scrolls it (PHOTO-SCROLL-TRAP).
    ['band-photo-short', '#oot-media .oot-sheet-card', async (p) => { await J.openTab(p, 'home', '#home-menu-btn'); await p.setViewportSize({ width: 390, height: 340 }); await p.click('#home-menu-btn'); await homeMenuImage(p, 'home'); await p.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage'); await p.waitForTimeout(300); }],
    // A ⋮ menu on a short screen (a small phone, or the browser's bars showing): it scrolls; its title and × stay.
    ['gig-options-short', '#detail-action-sheet', async (p) => { await p.setViewportSize({ width: 390, height: 520 }); await gigMenu(p, G); }],
  ];
  for (const mode of MODES) {
    await inMode(lead, mode);
    for (const [key, box, open] of SHEETS) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(J.appUrl()); await J.homeShows(page, BAND);
      await open(page); await hideToasts(page); await page.waitForTimeout(400);
      const s0 = await sheetState(page, box);
      assert.ok(s0 && s0.room > 40, `${mode} ${key}: the sheet is longer than the screen ${JSON.stringify(s0)}`);
      await swipe(page, s0.card.x, s0.card.y, 12);   // to the end
      const s1 = await sheetState(page, box);
      await page.screenshot({ path: path.join(OUT, `${mode}-sheet-${key}-scrolled.png`) });
      const tag = `${mode} ${key}`;
      assert.ok(s1.scrollTop > 40, `${tag}: the body scrolled (${s1.scrollTop})`);
      assert.equal(s1.x, s0.x, `${tag}: the × stays at y=${s0.x} (now ${s1.x})`);
      assert.equal(s1.title, s0.title, `${tag}: the title stays at y=${s0.title} (now ${s1.title})`);
      assert.ok(s1.inView && s1.xOnTop && s1.titleOnTop, `${tag}: the title bar is on screen and nothing covers it ${JSON.stringify(s1)}`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
});

test('FH3 with the keyboard up, the sheet keeps its title bar, the field is in view, and the tab bar steps aside', { timeout: 600000 }, async () => {
  if (!lead) await setUp();
  const page = lead.page;
  await inMode(lead, 'dark');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(J.appUrl()); await J.homeShows(page, BAND);
  // Add contact → Notes, the last field.
  await addContactSheet(page); await hideToasts(page);
  const s0 = await sheetState(page, '#contact-modal.on .ct-card');
  await page.locator('#contact-modal.on textarea').last().tap();
  await page.setViewportSize({ width: 390, height: 520 });   // the keyboard takes the bottom 324 px
  await page.waitForTimeout(500);
  const kb = await page.evaluate(() => {
    const f = document.activeElement, r = f.getBoundingClientRect();
    return { tag: f.tagName, top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight };
  });
  const s1 = await sheetState(page, '#contact-modal.on .ct-card');
  await page.screenshot({ path: path.join(OUT, 'dark-keyboard-add-contact.png') });
  assert.equal(kb.tag, 'TEXTAREA');
  assert.ok(kb.bottom <= kb.h && kb.top >= s1.x + 30, `the focused Notes field is in view above the keyboard and below the title bar ${JSON.stringify(kb)} × at ${s1.x}`);
  assert.ok(s1.inView && s1.xOnTop, `the title bar and its × are still on screen ${JSON.stringify(s1)} (was ${s0.x})`);
  await page.locator('#contact-modal.on textarea').last().blur();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#contact-modal.on button.oot-close').first().click();
  // Songs search: the header stays, the tab bar steps aside while typing, and comes back after.
  await J.openTab(page, 'songs', '#song-search');
  const h0 = await headOf(page, 'songs');
  const tabsShown = () => page.evaluate(() => { const t = document.getElementById('tabs'); return getComputedStyle(t).display !== 'none' && t.getBoundingClientRect().height > 0; });
  assert.equal(await tabsShown(), true);
  await page.tap('#song-search');
  await page.setViewportSize({ width: 390, height: 520 });
  await page.waitForTimeout(400);
  const h1 = await headOf(page, 'songs');
  assert.equal(h1.top, h0.top, 'the Songs header stays with the keyboard up');
  assert.equal(await tabsShown(), false, 'the tab bar steps aside while the keyboard is up');
  await page.screenshot({ path: path.join(OUT, 'dark-keyboard-songs-search.png') });
  await page.locator('#song-search').blur();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  assert.equal(await tabsShown(), true, 'the tab bar is back when the keyboard goes');
});

test('FH4 labels and sheet titles read in sentence case; tags keep their capitals', { timeout: 900000 }, async () => {
  if (!lead) await setUp();
  const page = lead.page;
  await inMode(lead, 'dark');
  await page.goto(J.appUrl()); await J.homeShows(page, BAND);
  // COLOUR-E's section titles (css/oot-colour-e.css section 6) are capitals by design; every other shared label is not.
  // (.r366-gig-label stays checked: a field label in an edit form is sentence case; only the gig page's read-only fields are titles.)
  // PAY-TERMS (Dec 24): the gig page's Payment card title sits in a head row beside its pill; it is a card title like Notes.
  const SECTION_TITLES = ['.r366-gig-kicker', '.sd-fact > span', '#oot-show .sv-grid span', '#oot-show .sv-sec > span', '.gd-q-txt small', '#pay-balances .pb-title', '.oot-pay-sheet th'];
  const labelsCss = (await page.evaluate(() => (window._ootFixedHeads || {}).labels || [])).filter((sel) => !SECTION_TITLES.includes(sel));
  assert.ok(labelsCss.length > 10);
  const SECTION_WORDS = ['Lead vocal'];   // Song details' facts: a COLOUR-E section title, shown in capitals
  const seen = async (where, expect) => {
    await hideToasts(page); await page.waitForTimeout(300);
    const r = await page.evaluate((labels) => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      const caps = []; for (const sel of labels) for (const e of document.querySelectorAll(sel)) if (vis(e) && !e.matches('.r366-gig-field > .r366-gig-label, .r366-gig-notes-card > .r366-gig-label, .r366-gig-notes-card > .pt-card-head > .r366-gig-label') && getComputedStyle(e).textTransform === 'uppercase') caps.push(sel + ': ' + e.textContent.trim().slice(0, 40));
      return { text: document.body.innerText, caps };
    }, labelsCss);
    assert.deepEqual(r.caps, [], `${where}: no shared label draws capitals`);
    for (const t of expect) assert.ok(r.text.includes(t) || (SECTION_WORDS.includes(t) && r.text.toUpperCase().includes(t.toUpperCase())), `${where}: shows "${t}"`);
    return r.text;
  };
  await gigMenu(page, G); await page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Send a gig change' }).first().click(); await page.waitForSelector('#oot-gc .gc-save');
  await seen('Change the gig', ['Change the gig', 'Load-in · musicians only, never printed', 'Venue · public', 'Street · public', 'Day-of contact · the band only', 'Note (optional)', 'Who needs to know', 'Preview']);
  await page.screenshot({ path: path.join(OUT, 'dark-case-change-gig.png') });
  await page.goto(J.appUrl()); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn'); await page.click('#home-menu-btn'); await homeMenuImage(page, 'home');
  // FH-BANDPHOTO: right after the app opens the band's photo may still be loading; the sheet shows it once it's in.
  await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage', { timeout: 15000 });
  await seen('Band photo', ['Band photo', 'Zoom', 'Whole photo', 'Change picture', 'Save']);
  await page.goto(J.appUrl()); await J.homeShows(page, BAND);
  await openSong(page, 'Twist and Shout');
  await seen('Song details', ['Length', 'Time signature', 'Lead vocal', 'Notes']);
  await page.click('#song-info-modal .sd-add-reh'); await page.waitForSelector('#oot-song-pick .sp-cue');
  await seen('Add to a rehearsal', ['Add Twist and Shout to a rehearsal', 'Cue for this rehearsal (optional)']);
  await page.screenshot({ path: path.join(OUT, 'dark-case-add-to-rehearsal.png') });
  await page.goto(J.appUrl()); await J.homeShows(page, BAND);
  await addContactSheet(page);
  await seen('Add contact', ['Phone', 'Email', 'Notes', 'Preferred way to reach them (optional)', 'Website / social (optional)']);
  // The bandmate's gig page from Home, on her phone.
  const sp = sam.page; await inMode(sam, 'dark');
  await sp.goto(J.appUrl()); await J.homeShows(sp, BAND);
  await J.openTab(sp, 'home', '#oot-twin .oot-pill-gig'); await sp.click('#oot-twin .oot-pill-gig'); await sp.waitForSelector('#oot-show .sv-title');
  const sv = await sp.innerText('#oot-show');
  assert.match(sv, /Load-in\s+5:30 PM\s+Sound check\s+6:45 PM\s+Show\s+8:00 PM/i, 'the gig page labels on the bandmate\'s phone (gold capitals: COLOUR-E section titles)');
  await sp.screenshot({ path: path.join(OUT, 'dark-case-gig-page-bandmate.png') });
  // Tags designed as tags keep their capitals: the Home pills (NEXT GIG).
  await page.goto(J.appUrl()); await J.homeShows(page, BAND);
  assert.match(await page.innerText('#sc-home'), /NEXT GIG/, 'the Home pill keeps its tag capitals');
  // CAPS-LEFT (Dec 10): button copy is written in sentence case at the source, not lowercased by CSS.
  await openDay(page, G, GIG);
  const map = page.locator('#gig-detail-modal.on #r366-gig-map');
  assert.equal((await map.innerText()).trim(), 'Open in Maps', 'the gig page\'s map button');
  assert.equal(await map.evaluate((e) => getComputedStyle(e).textTransform), 'none', 'no CSS case change on the gig page buttons');
  await page.goto(J.appUrl()); await J.homeShows(page, BAND);
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  assert.equal((await page.textContent('#contacts-pill .oot-expand-pill-title')).trim(), 'Contacts', 'Mates\' contacts card, as written (capitals by CSS, request 272)');
  // Calendar → an empty day → + : the event choices read as written (Gig, Rehearsal, Blackout…).
  const empty = dayFromToday(41);
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, empty.months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + empty.day + '$') }) }).first().click();
  await page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
  if (!(await page.locator('#evm.on').count())) { await page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await page.waitForSelector('#evm.on'); }
  const picks = await page.$$eval('#evm.on .evt-pick-l', (e) => e.map((x) => [x.innerText.trim(), getComputedStyle(x).textTransform]));
  assert.ok(picks.length >= 2 && picks.every(([, t]) => t === 'none') && picks.some(([n]) => n === 'Gig') && picks.some(([n]) => n === 'Blackout'), '+ event choices in sentence case: ' + JSON.stringify(picks));
});
