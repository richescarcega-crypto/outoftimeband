// WINDOWS-CENTRED (the bandleader, Dec 29): "they need to be in the middle at least, or even a little higher than the middle."
// Opens each window that used to sit on the tab bar, dark and light, and measures where it really lands: never lower than
// the middle, whole on the screen, its X on top. Then the same with the keyboard up for the ones people type in.
//
// Shortcuts a customer can't take (named, per CLAUDE.md): the emulator test build; the practice band filled from Home;
// the theme set in storage before the app opens; the keyboard is a shorter window.
// Pictures go to $OOT_WIN_SHOTS (a temp folder otherwise).
import { test, before, after } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, homeMenuImage, journeys, openInvite, shareSchedule } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_WIN_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-win-'));
const BAND = 'Velvet Static Practice';
const GIG = 'Harbor Lights Night';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const MODES = (process.env.OOT_WIN_MODES || 'dark,light').split(',');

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
  lead = await J.phone('WIN-lead', [], null, CTX);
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
  sam = await J.phone('WIN-sam', [], null, CTX); sam.page.setDefaultTimeout(10000);
  await J.join(sam, link, 'Sam Fiction', 'sam@example.test', BAND);
}
async function inMode(s, mode) { await s.ctx.addInitScript((m) => { try { localStorage.setItem('darkMode', m === 'light' ? '0' : '1'); } catch (e) {} }, mode); }


/** Where the front window is: its card, the screen, and its X. */
const place = (page, box) => page.evaluate((box) => {
  const vis = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden'; };
  const card = [...document.querySelectorAll(box)].filter(vis).pop(); if (!card) return null;
  const r = card.getBoundingClientRect(), x = [...card.querySelectorAll('button.oot-close')].filter(vis)[0], xr = x && x.getBoundingClientRect();
  const hit = xr && document.elementFromPoint(xr.left + xr.width / 2, xr.top + xr.height / 2);
  return { above: Math.round(r.top), below: Math.round(innerHeight - r.bottom), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(innerWidth - r.right), xSeen: !!x && xr.top >= 0 && (hit === x || x.contains(hit)) };
}, box);
const home = async (p, label) => { await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuItem(p, label)).click(); };
const WINDOWS = [
  ['bell', '#oot-notice-sheet .oot-sheet-card', async (p) => { await p.click('#oot-band-bar .bb-bell'); await p.waitForSelector('#oot-notice-sheet .oot-sheet-card'); }],
  ['band-logo', '#oot-media .oot-sheet-card', async (p) => { await J.openTab(p, 'home', '#home-menu-btn'); await homeMenuImage(p, 'logo'); await p.waitForSelector('#oot-media[data-ready]:not([data-loading])'); }],
  ['band-photo', '#oot-media .oot-sheet-card', async (p) => { await J.openTab(p, 'home', '#home-menu-btn'); await homeMenuImage(p, 'home'); await p.waitForSelector('#oot-media[data-ready]:not([data-loading])'); }],
  ['my-notifications', '#oot-prefs .oot-sheet-card', async (p) => { await home(p, 'My notifications'); await p.waitForSelector('#oot-prefs .np-row'); }],
  ['feedback', '#oot-fb .fb-card', async (p) => { await home(p, 'Send feedback'); await p.waitForSelector('#oot-fb .fb-card'); }, '#oot-fb textarea'],
  ['invite', '#oot-invite > *', async (p) => { await J.openTab(p, 'band', '#band-roster-menu-btn'); await openInvite(p); await p.waitForSelector('#oot-invite .inv-create'); }, '#oot-invite .inv-for'],
  ['add-contact', '#contact-modal.on .ct-card', addContactSheet, '#ct-name'],
  ['share-schedule', '#oot-schedshare .oot-sheet-card', async (p) => { await J.openTab(p, 'cal', '#sc-cal .dc'); await shareSchedule(p); await p.waitForSelector('#oot-schedshare .oot-sheet-card'); }],
  ['agenda-filter', '#ag-filter-sheet .ag-filter-card', async (p) => { await J.openTab(p, 'cal', '#sc-cal .dc'); await p.click('#cal-viewseg button[data-v="agenda"]'); await p.click('#cal-agenda .ag-filter'); await p.waitForSelector('#ag-filter-sheet .agf-cb'); await p.click('#ag-filter-sheet .agf-cb'); }],
  ['change-gig', '#oot-gc .oot-sheet-card', async (p) => { await gigMenu(p, G); await p.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Send a gig change' }).first().click(); await p.waitForSelector('#oot-gc .gc-save'); }],
  ['songs-menu', '#songs-action-sheet', async (p) => { await J.openTab(p, 'songs', '#songs-menu-btn'); await p.click('#songs-menu-btn'); await p.waitForSelector('#songs-action-sheet .songs-sheet-btn'); }],
];

test('WIN2 every window opens mid-screen or a little higher, whole, with its X on top; also with the keyboard up (dark and light)', { timeout: 1800000 }, async () => {
  await setUp();
  const page = lead.page, bad = [], seen = [];
  for (const mode of MODES) {
    await inMode(lead, mode);
    for (const [key, box, open, field] of WINDOWS) {
      await page.setViewportSize({ width: 390, height: 844 });
      const tag = mode + '-' + key;
      try {
        await page.goto(J.appUrl()); await J.homeShows(page, BAND);
        await open(page); await hideToasts(page); await page.waitForTimeout(500);
        const at = await place(page, box);
        await page.screenshot({ path: path.join(OUT, tag + '.png') });
        seen.push([tag, at]);
        if (!at) { bad.push(tag + ': not found'); continue; }
        if (at.above < 0 || at.below < 0) bad.push(`${tag}: runs off the screen ${JSON.stringify(at)}`);
        if (at.above - at.below > 6) bad.push(`${tag}: sits below the middle ${JSON.stringify(at)}`);
        if (Math.abs(at.left - at.right) > 3) bad.push(`${tag}: not centred side to side ${JSON.stringify(at)}`);
        if (!at.xSeen) bad.push(`${tag}: its X isn't in reach ${JSON.stringify(at)}`);
        if (field) {
          await page.locator(field).first().tap();
          await page.setViewportSize({ width: 390, height: 520 }); await page.waitForTimeout(500);
          const kb = await place(page, box), f = await page.locator(field).first().boundingBox();
          await page.screenshot({ path: path.join(OUT, tag + '-keyboard.png') });
          seen.push([tag + '-keyboard', kb]);
          if (!kb || kb.above < 0 || kb.below < 0 || !kb.xSeen) bad.push(`${tag} keyboard: off the screen or no X ${JSON.stringify(kb)}`);
          if (!f || f.y < 0 || f.y + Math.min(f.height, 60) > 520) bad.push(`${tag} keyboard: the field is hidden ${JSON.stringify(f)}`);
        }
      } catch (e) { bad.push(tag + ': ' + String(e.message).split('\n')[0]); await page.screenshot({ path: path.join(OUT, 'fail-' + tag + '.png') }).catch(() => {}); }
    }
  }
  console.log('WIN2 places ' + JSON.stringify(seen));
  assert.deepEqual(bad, []);
});
