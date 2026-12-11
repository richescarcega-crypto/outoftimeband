// COLOUR-E screenshots: Gig Details, Home, the Home ⋮ sheet, Calendar Month and Agenda, Songs, Setlists, Chat, Mates and
// Pay, dark and light, at iPhone (390×844) and Galaxy (412×915) sizes. Run under the emulators:
//   npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node samples-tools/colour-e-shots.mjs"
// SHOT_OUT=<dir> (default: the colour-e samples folder; the committed copies were then halved to 1× and quantised to
// 256 colours with Python PIL to keep the folder small). SHOT_WAIT=1 keeps the band open after the first pass and takes
// another pass each time <dir>/go appears (its text: a comma list of screen names, or empty for all), for iterating on CSS.
//
// Shortcuts a customer can't take: the account is made in the emulator; light mode is chosen by setting the app's own
// saved preference (localStorage darkMode=0) and reloading, instead of tapping Display Mode → Light; the toast and
// banner are hidden with page.evaluate so they don't cover the screenshot. Everything else is tapping, as a person would.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startTestAppServer } from '../browser/test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from '../browser/emulator-helpers.mjs';
import { configureHarness, waitForToast } from '../browser/app-page.mjs';
import { homeMenuItem, journeys } from '../browser/journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.SHOT_OUT || path.join(HERE, '../../docs/audit/2026-11-29-app-audit/samples/colour-e');
const BAND = 'Harbor Street Practice';
const SIZES = { galaxy: { width: 412, height: 915 }, iphone: { width: 390, height: 844 } };
// Every screen at Galaxy size; the five most-used at iPhone size too (about 30 pictures in all).
const IPHONE = ['gig-details', 'home', 'home-menu', 'calendar-month', 'songs'];
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };

if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
fs.mkdirSync(OUT, { recursive: true });
const testEnv = await initTestEnv();
const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
const browser = await chromium.launch();
configureHarness({ browser, origin: server.origin });
const J = journeys(() => server);
try {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('CE-pat', [], null, { viewport: SIZES.galaxy, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  const gig = plus(7);
  await J.addGig(page, { months: monthsFrom(gig), day: gig.getDate(), name: 'Marigold Hall', venue: 'Marigold Hall', city: 'Port Fiction', loadin: '6:00', sc: '7:00', settime: '8:00' });
  await J.closeOverlays(page);

  const close = async () => {
    for (const b of await page.locator('.oot-action-backdrop').all()) await b.click({ position: { x: 5, y: 5 } }).catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
    await J.closeOverlays(page);
  };
  const SCREENS = {
    'home': async () => { await J.openTab(page, 'home', '#home-menu-btn'); },
    'home-menu': async () => { await J.openTab(page, 'home', '#home-menu-btn'); await page.click('#home-menu-btn'); await page.waitForTimeout(600); },
    'calendar-month': async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); },
    'calendar-agenda': async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); await page.click('#cal-viewseg button[data-v="agenda"]'); },
    'gig-details': async () => { await J.openGig(page, { months: monthsFrom(gig), day: gig.getDate() }); },
    'songs': async () => { await J.openTab(page, 'songs', '#songs-menu-btn'); },
    'setlists': async () => { await J.openTab(page, 'sets', '#sll'); await page.locator('#sll .slc').first().click(); },
    'chat': async () => { await J.openTab(page, 'chat', '#chat-threads .chat-thread-row'); },
    'mates': async () => { await J.openTab(page, 'band', '#ml'); },
    'pay': async () => { await J.openTab(page, 'pay', '#tb-pay'); },
  };
  const after = { 'calendar-agenda': async () => { await page.click('#cal-viewseg button[data-v="month"]'); } };
  async function pass(only) {
    for (const mode of ['dark', 'light']) {
      await page.evaluate((m) => { try { localStorage.setItem('darkMode', m === 'light' ? '0' : '1'); } catch (e) {} }, mode);
      for (const [size, vp] of Object.entries(SIZES)) {
        await page.setViewportSize(vp);
        await page.reload(); await J.homeShows(page, BAND);
        for (const [name, go] of Object.entries(SCREENS)) {
          if (only.length && !only.includes(name)) continue;
          if (size === 'iphone' && !IPHONE.includes(name)) continue;
          try {
            await go(); await page.waitForTimeout(700);
            await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
            await page.screenshot({ path: path.join(OUT, `${name}-${mode}-${size}.png`) });
            if (after[name]) await after[name]();
          } catch (e) { console.log('SHOT-ERROR', name, mode, size, String(e.message || e).split('\n')[0]); }
          await close().catch(() => {});
        }
      }
    }
    console.log('PASS-DONE', new Date().toISOString());
  }
  if (!process.env.SHOT_NOPASS) await pass([]);
  if (process.env.SHOT_WAIT) {
    const go = path.join(OUT, 'go');
    for (;;) {
      await new Promise((r) => setTimeout(r, 1000));
      if (!fs.existsSync(go)) continue;
      const txt = fs.readFileSync(go, 'utf8').trim(); fs.unlinkSync(go);
      if (txt === 'quit') break;
      if (txt.startsWith('eval:')) {   // development probe: run a script file in the page and write its answer
        try { const r = await page.evaluate(fs.readFileSync(txt.slice(5), 'utf8')); fs.writeFileSync(path.join(OUT, 'probe.json'), JSON.stringify(r, null, 1)); } catch (e) { fs.writeFileSync(path.join(OUT, 'probe.json'), String(e)); }
        fs.writeFileSync(path.join(OUT, 'done'), 'probe'); continue;
      }
      if (txt.startsWith('open:')) { try { await close(); await SCREENS[txt.slice(5)](); } catch (e) { console.log('OPEN-ERROR', e.message); } fs.writeFileSync(path.join(OUT, 'done'), 'open'); continue; }
      if (txt.startsWith('mode:')) { await page.evaluate((m) => { localStorage.setItem('darkMode', m === 'light' ? '0' : '1'); }, txt.slice(5)); await page.reload(); await J.homeShows(page, BAND); fs.writeFileSync(path.join(OUT, 'done'), 'mode'); continue; }
      await pass(txt ? txt.split(',') : []);
      fs.writeFileSync(path.join(OUT, 'done'), 'pass');
    }
  }
  await pat.ctx.close();
} finally {
  await browser.close(); await server.close(); await testEnv.cleanup();
}
