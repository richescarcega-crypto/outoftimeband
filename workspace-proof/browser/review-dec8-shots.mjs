// Before/after screenshots for Rich's Dec 8 phone review (Home pills and Change photo, Home ⋮, Help & tutorials,
// Agenda, Setlists, an open setlist, Chat list, Mates), at Galaxy width, dark and light, plus a few measurements.
// Run inside the emulators: npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace
//   "node browser/review-dec8-shots.mjs <out-dir>"
// Shortcuts a customer can't take: accounts are made in the emulator; the practice band is filled with the staging
// build's "Fill practice band" (samples=1); light mode is set through the app's saved preference before load;
// measurements are read with page.evaluate.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = process.argv[2] || 'review-shots';
const ONLY = (process.argv[3] || '').split(',').filter(Boolean);
const BAND = 'Harbor Street Practice';
const CTX = { viewport: { width: 412, height: 892 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };

if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
fs.mkdirSync(OUT, { recursive: true });
const testEnv = await initTestEnv();
const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
const browser = await chromium.launch();
configureHarness({ browser, origin: server.origin });
const J = journeys(() => server);
const measures = {};
try {
  for (const mode of ['dark', 'light']) {
    if (ONLY.length && !ONLY.includes(mode)) continue;
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const pat = await J.phone('R8-pat-' + mode, [], null, CTX), sam = await J.phone('R8-sam-' + mode, [], null, CTX);
    if (mode === 'light') for (const s of [pat, sam]) await s.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
    const page = pat.page;
    const close = async (pg) => {
      for (const b of await pg.locator('.oot-action-backdrop').all()) await b.click({ position: { x: 5, y: 5 } }).catch(() => {});
      await pg.keyboard.press('Escape').catch(() => {});
      await J.closeOverlays(pg);
    };
    const snap = async (name, pg = page) => {
      await pg.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(OUT, `${mode}-${name}.png`) });
    };
    const STEPS = (process.env.STEPS || '').split(',').filter(Boolean);
    const step = async (name, fn) => { if (STEPS.length && !STEPS.includes(name)) return; try { await fn(); } catch (e) { console.log('STEP FAILED', mode, name, String(e.message || e).split('\n')[0]); await close(page).catch(() => {}); } };
    await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
    await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
    await J.openTab(page, 'home', '#home-menu-btn');
    await page.click('#home-menu-btn');
    await (await homeMenuItem(page, 'Fill practice band')).click();
    await page.click('#app-confirm-ok');
    await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
    await J.join(sam, await J.inviteLink(page), 'Sam Okafor', 'sam@example.test', BAND);
    const gig = plus(7);
    await J.addGig(page, { months: monthsFrom(gig), day: gig.getDate(), name: 'Marigold Hall', venue: 'Marigold Hall', city: 'Port Fiction', loadin: '6:00', sc: '7:00', settime: '8:00' });
    await step('rehearsal', async () => {
      await J.openTab(page, 'cal', '#sc-cal .dc');
      await page.click('#cal-viewbar .cal-more'); await page.click('#cal-more-menu [data-k="proposals"]'); await page.click('#proposals-list .r828-proposal-add-btn');   // CAL-MENU-ONE-ROW: + New proposal tops the list
      await page.fill('#reh-sheet .reh-field-title', 'Run-through for Friday');
      await page.click('#reh-sheet .reh-add-date');
      const rows = page.locator('#reh-sheet .reh-date-row');
      for (const [i, d] of [plus(4), plus(5)].entries()) { await rows.nth(i).locator('.reh-date').fill(ymd(d)); await rows.nth(i).locator('.reh-startTime').fill('19:00'); await rows.nth(i).locator('.reh-endTime').fill('21:00'); }
      await page.click('#reh-sheet .reh-save-proposal');
      await page.waitForTimeout(800);
      await close(page);
    });
    await step('home', async () => { await J.openTab(page, 'home', '#home-menu-btn'); await page.reload(); await J.homeShows(page, BAND); await page.waitForTimeout(1500); await snap('home');
      measures[mode + '-home'] = await page.evaluate(() => {
        const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom) }; };
        const pills = document.getElementById('oot-twin'), photo = document.getElementById('oot-home-photo');
        let prev = pills && pills.previousElementSibling; while (prev && !(prev.getBoundingClientRect().height > 0)) prev = prev.previousElementSibling;
        const sc = document.getElementById('sc-home');
        const tab = document.querySelector('.tab-bar, #tabbar, nav.tabs, .bottom-nav') || document.getElementById('tb-home') && document.getElementById('tb-home').parentElement;
        const pb = pills && pills.getBoundingClientRect(), prb = prev && prev.getBoundingClientRect();
        const slot = photo && photo.closest('#home-social-row');
        return { pills: r('#oot-twin'), pill: r('#oot-twin .oot-pill'), before: prb ? { id: prev.id || prev.className, bottom: Math.round(prb.bottom) } : null, photo: slot ? r('#home-social-row') : null,
          change: r('#oot-home-photo .oot-home-photo-change'), sc: sc && { top: Math.round(sc.getBoundingClientRect().top), bottom: Math.round(sc.getBoundingClientRect().bottom), sh: sc.scrollHeight, ch: sc.clientHeight, st: sc.scrollTop, oy: getComputedStyle(sc).overflowY, pb: getComputedStyle(sc).paddingBottom },
          kids: sc ? Array.from(sc.children).filter((e) => e.getBoundingClientRect().height > 0).map((e) => { const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return (e.id || e.className).toString().slice(0, 30) + ' ' + Math.round(b.top) + '-' + Math.round(b.bottom) + ' m' + cs.marginTop + '/' + cs.marginBottom + ' flex:' + cs.flex; }) : [], tabbar: tab ? (() => { const b = tab.getBoundingClientRect(); return { top: Math.round(b.top), id: tab.id || tab.className }; })() : null };
      }); });
    await step('home-menu', async () => { await page.click('#home-menu-btn'); await page.waitForTimeout(400); await snap('home-menu');
      const adm = page.locator('details.hm-admin'); if (await adm.count()) { await adm.locator('summary').click().catch(() => {}); await snap('home-menu-admin'); } await close(page); });
    await step('help', async () => { if (await page.locator('#home-menu-popup').count()) await page.click('#home-menu-btn'); await page.click('#home-menu-btn'); await (await homeMenuItem(page, 'Help & tutorials')).click(); await page.waitForTimeout(900); await snap('help'); await page.locator('#oot-help .hlp-close').first().click().catch(() => {}); await close(page); });
    await step('agenda', async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); await page.click('#cal-viewseg button[data-v="agenda"]'); await page.waitForTimeout(900); await snap('agenda');
      await page.evaluate(() => window.scrollTo(0, 500)); await snap('agenda-scrolled'); await page.evaluate(() => window.scrollTo(0, 0)); await page.click('#cal-viewseg button[data-v="month"]'); });
    await step('setlists', async () => { await J.openTab(page, 'sets', '#sll'); await snap('setlists'); });
    await step('setlist-open', async () => { await page.locator('#sll .slc').first().click(); await page.waitForTimeout(700); await snap('setlist-open'); await close(page); });
    await step('chat', async () => { await J.openTab(page, 'chat', '#chat-threads .chat-thread-row'); await snap('chat');
      measures[mode + '-chat'] = await page.evaluate(() => Array.from(document.querySelectorAll('#sc-chat *')).filter((e) => { const b = e.getBoundingClientRect(); return b.height > 30 && b.top > 240 && b.top < 345 && e.children.length < 4; }).slice(0, 12).map((e) => (e.id || e.className).toString().slice(0, 40) + ' ' + Math.round(e.getBoundingClientRect().top) + '-' + Math.round(e.getBoundingClientRect().bottom))); });
    await step('mates', async () => { await J.openTab(page, 'band', '#ml'); await snap('mates'); await page.evaluate(() => window.scrollTo(0, 99999)); await snap('mates-bottom'); await page.evaluate(() => window.scrollTo(0, 0)); });
    await pat.ctx.close(); await sam.ctx.close();
  }
} finally {
  fs.writeFileSync(path.join(OUT, 'measures.json'), JSON.stringify(measures, null, 1));
  await browser.close(); await server.close(); await testEnv.cleanup();
}
console.log('shots in', OUT);
