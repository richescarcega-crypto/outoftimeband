// LOGO-SWEEP pictures (Dec 25): every app screen that shows the GigLine logo, at phone size, dark and light, plus the
// staging build's Home ⋮ header. Not part of the suite: it writes pictures for a person to look at.
//
//   OUT=<dir> [STAGING_ROOT=<a checkout to build staging from>] \
//     npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace \
//       "node --test samples-tools/logo-sweep-shots.mjs"
//
// Fictional people and band, local emulators only. Shortcuts a customer can't take: accounts are made in the Auth
// emulator through the app's own sign-up form, light mode is the app's saved preference (localStorage darkMode=0) set
// before load, and the test harness pre-sets the one-time notices (tutorial card, alerts prompt) as seen.
import { test, before, after } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from '../browser/test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from '../browser/emulator-helpers.mjs';
import { configureHarness } from '../browser/app-page.mjs';
import { journeys, homeMenuItem } from '../browser/journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = process.env.OUT || path.join(REPO_ROOT, 'docs/audit/2026-11-29-app-audit/samples/logo-sweep');
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
let testEnv, server, browser;
const J = journeys(() => server);
const save = async (page, name, clip) => { await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 85, clip }); };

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

test('LS-SHOTS the app screens with the GigLine logo, dark and light', { timeout: 600000 }, async () => {
  for (const mode of ['dark', 'light']) {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const light = mode === 'light' ? () => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} } : null;
    // The opening screen: a phone that has never opened the app shows the product mark alone.
    const first = await J.phone('LS-first-' + mode, [], light, CTX);
    await first.page.goto(J.appUrl());
    await first.page.waitForSelector('#oot-splash', { state: 'visible' });
    await first.page.screenshot({ path: path.join(OUT, `${mode}-splash.jpg`), type: 'jpeg', quality: 85 });
    await J.waitOnb(first.page, 'welcome', 20000);
    await first.page.waitForSelector('#oot-splash', { state: 'hidden', timeout: 10000 }).catch(() => {});
    await save(first.page, `${mode}-welcome`);
    await first.page.click('#oot-onboard .onb-go-signin');
    await save(first.page, `${mode}-sign-in`);
    await first.ctx.close();
    // A bandleader starts a band; the Home ⋮ menu header and the Help page.
    const pat = await J.phone('LS-pat-' + mode, [], light, CTX);
    await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Practice');
    await J.openTab(pat.page, 'home', '#home-menu-btn');
    await pat.page.click('#home-menu-btn');
    await pat.page.waitForSelector('#home-action-sheet .hm-glrow');
    await save(pat.page, `${mode}-home-menu`);
    await (await homeMenuItem(pat.page, 'Help & tutorials')).click();
    await pat.page.waitForSelector('#oot-help .hlp-gl', { state: 'visible' });
    await save(pat.page, `${mode}-help`);
    await pat.page.keyboard.press('Escape').catch(() => {});
    await pat.page.goto(J.appUrl()); await J.homeShows(pat.page, 'Harbor Street Practice');
    const link = await J.inviteLink(pat.page);
    // The invitation a bandmate opens from the link.
    const sam = await J.phone('LS-sam-' + mode, [], light, CTX);
    await sam.page.goto(link);
    await sam.page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && /^(invite|join)$/.test(o.getAttribute('data-onb')); }, null, { timeout: 20000 });
    await sam.page.waitForSelector('#oot-splash', { state: 'hidden', timeout: 10000 }).catch(() => {});
    await save(sam.page, `${mode}-invite`);
    await sam.ctx.close(); await pat.ctx.close();
    // The beta landing page and the credits page.
    const web = await browser.newContext(Object.assign({ colorScheme: mode }, CTX));
    const wp = await web.newPage();
    await wp.goto(server.origin + '/beta.html'); await save(wp, `${mode}-beta-page`);
    await wp.goto(server.origin + '/credits.html'); await save(wp, `${mode}-credits-page`);
    await web.close();
  }
});

// The staging build (staging/build-staging.mjs) of STAGING_ROOT (default: this checkout): the Home ⋮ header, and whether
// the icon file it shows was shipped.
test('LS-STAGING the staging build: Home ⋮ header and its icon file', { timeout: 300000 }, async () => {
  const root = process.env.STAGING_ROOT || REPO_ROOT, DIST = path.join(root, 'staging', 'dist'), tag = process.env.STAGING_TAG || 'staging';
  execFileSync('node', [path.join(root, 'staging', 'build-staging.mjs'), '--emulators', '--project', PROJECT_ID, '--firestore-port', String(FIRESTORE.port), '--auth-port', String(AUTH.port)], { stdio: 'pipe' });
  const missing = [];
  const srv = await new Promise((resolve) => {
    const s = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      let p = path.join(DIST, decodeURIComponent(u.pathname));
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
      if (!p.startsWith(DIST) || !fs.existsSync(p)) { missing.push(u.pathname); res.writeHead(404); return res.end(); }
      const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' }[path.extname(p)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type }); fs.createReadStream(p).pipe(res);
    });
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
  const origin = 'http://127.0.0.1:' + srv.address().port;
  const VENDOR = path.join(REPO_ROOT, 'workspace-proof', 'node_modules', 'firebase-10-7-1');
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const ctx = await browser.newContext(CTX);
  await ctx.addInitScript(() => { window.OOT_VERIFY_FROM = Date.parse('2100-01-01T00:00:00Z'); try { localStorage.setItem('oot_tut_welcome', '999'); localStorage.setItem('oot_push_prompted', '1'); localStorage.setItem('oot_ios_install_done', '1'); } catch (e) {} });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    const m = /^\/firebasejs\/10\.7\.1\/(firebase-[a-z-]+-compat\.js)$/.exec(u.pathname);
    if (u.hostname === 'www.gstatic.com' && m) {
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(VENDOR, m[1])) });
    }
    return route.abort();
  });
  const page = await ctx.newPage();
  await page.goto(origin + '/');
  const onb = (st) => page.waitForFunction((s) => { const o = document.getElementById('oot-onboard'); return s === 'none' ? (!o || o.style.display === 'none') : (o && o.style.display !== 'none' && o.getAttribute('data-onb') === s); }, st, { timeout: 30000 });
  await onb('welcome');
  await page.click('#oot-onboard .onb-go-create'); await onb('create-account');
  await page.fill('#oot-onboard .onb-name', 'Pat Rivera'); await page.fill('#oot-onboard .onb-email', 'pat@example.test'); await page.fill('#oot-onboard .onb-password', 'band-pass-123');
  if (await page.locator('#oot-onboard .onb-terms').count()) await page.check('#oot-onboard .onb-terms');
  await page.click('#oot-onboard .onb-submit'); await onb('create-band');
  await page.fill('#oot-onboard .onb-band-name', 'Harbor Street Practice'); await page.click('#oot-onboard .onb-create-band'); await onb('none');
  await page.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Harbor Street Practice', null, { timeout: 20000 });
  await page.click('#home-menu-btn');
  await page.waitForSelector('#home-action-sheet .hm-glrow');
  await page.waitForTimeout(800);
  const img = await page.evaluate(() => { const i = document.querySelector('#home-action-sheet .hm-glrow img'); return { src: i.getAttribute('src'), w: i.naturalWidth }; });
  await page.screenshot({ path: path.join(OUT, `${tag}-home-menu.jpg`), type: 'jpeg', quality: 85 });
  fs.writeFileSync(path.join(OUT, `${tag}-home-menu.json`), JSON.stringify({ img, missing: [...new Set(missing)].filter((p) => /\.(png|jpg|ico)$/.test(p)) }, null, 2) + '\n');
  await ctx.close(); srv.close();
});
