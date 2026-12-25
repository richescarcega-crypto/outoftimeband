// Browser tests on the STAGING build output itself (staging/build-staging.mjs), served as
// static files the way Firebase Hosting serves them, at its plain address (no test switch).
//
// Only difference from what the phones get: the build is made with `--emulators`, so the
// page talks to the local emulators instead of the staging project, and the Firebase SDK
// files the page requests from gstatic.com are answered from the same 10.7.1 files on disk
// (named shortcuts). Everything else, including accounts being on, the missing push, the
// name/icon and the sign-in library, is the shipped file.
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, seed, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess, shot } from './app-page.mjs';
import { openInvite } from './journeys.mjs';
import { homeGeometry } from './home-geometry.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST = path.join(ROOT, 'staging', 'dist');
const VENDOR = path.join(__dirname, '..', 'node_modules', 'firebase-10-7-1');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const PW = 'band-pass-123';

let testEnv, browser, server, origin;
const requests = [];
const pageErrors = [];

function startStatic() {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      let p = path.join(DIST, decodeURIComponent(u.pathname));
      if (!p.startsWith(DIST)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
      if (!fs.existsSync(p)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      fs.createReadStream(p).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}
async function newPhone(label, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 412, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }, opts.context || {}));
  // EMAIL-VERIFY: the "confirm your email" row is switched off here, as in every other browser test (shortcut: an injected
  // date); its own test is emailverify EV1. This test measures Home's layout for a fresh band.
  await ctx.addInitScript(() => { window.OOT_VERIFY_FROM = Date.parse('2100-01-01T00:00:00Z'); });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    requests.push(`[${label}] ${u.host}${u.pathname}`);
    if (u.hostname === '127.0.0.1') return route.continue();
    const m = /^\/firebasejs\/10\.7\.1\/(firebase-[a-z-]+-compat\.js)$/.exec(u.pathname);
    if (u.hostname === 'www.gstatic.com' && m) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(VENDOR, m[1])) });
    return route.abort();
  });
  await ctx.addInitScript(() => {
    window.__toasts = [];
    document.addEventListener('DOMContentLoaded', () => {
      const el = document.getElementById('app-toast');
      if (el) new MutationObserver(() => window.__toasts.push({ text: el.textContent, color: el.style.color, at: Date.now() })).observe(el, { childList: true, characterData: true, subtree: true });
    });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`[${label}] ${e.message}`));
  return { ctx, page };
}
const tagline = (page, name) => page.waitForFunction((n) => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === n, name, { timeout: 20000 });
const onb = (page, st) => page.waitForFunction((s) => { const o = document.getElementById('oot-onboard'); return s === 'none' ? (!o || o.style.display === 'none') : (o && o.style.display !== 'none' && o.getAttribute('data-onb') === s); }, st, { timeout: 20000 });
async function signUp(page, name, email) {
  await page.fill('#oot-onboard .onb-name', name);
  await page.fill('#oot-onboard .onb-email', email);
  await page.fill('#oot-onboard .onb-password', PW);
  await page.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box
  await page.click('#oot-onboard .onb-submit');
}
const onTab = (page, id) => page.evaluate((i) => document.getElementById('sc-' + i).classList.contains('on'), id);

before(async () => {
  execFileSync('node', [path.join(ROOT, 'staging', 'build-staging.mjs'), '--emulators', '--project', PROJECT_ID, '--firestore-port', String(FIRESTORE.port), '--auth-port', String(AUTH.port)], { stdio: 'pipe' });
  testEnv = await initTestEnv();
  server = await startStatic();
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
  configureHarness({ browser, origin, accountsBuild: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
  if (testEnv) await testEnv.cleanup();
});

test('SB1 the staging build: accounts on at its plain address, staging name/icon, no Out of Time push or project', async () => {
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  for (const m of ['outoftimeband-27c19', '310888502812', 'e06e94e9-9159-4218-a2e0-50a9ea8d9138', 'oot-push.rich-escarcega.workers.dev', 'cdn.onesignal.com']) assert.ok(!html.includes(m), 'live marker in staging build: ' + m);
  assert.match(html, /window\.OOT_ACCOUNTS = true;/);
  assert.match(html, /firebase-auth-compat\.js/);
  const manifest = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.json'), 'utf8'));
  assert.deepEqual([manifest.short_name, manifest.start_url, manifest.icons[0].src], ['OOT Staging', '/', 'icon-staging-192.png']);
  assert.ok(!fs.existsSync(path.join(DIST, 'band_image_01.png')), 'Out of Time photography not shipped');
  // LOGO-SWEEP: the GigLine icon and logo files the page shows ship (the Home ⋮ header and the tab icon use icon-192.png;
  // it was left out as Out of Time art before, so staging drew a broken picture); Out of Time's band photo still doesn't.
  for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'brand/GigLine-stacked-gold-480.png', 'brand/GigLine-wordmark-gold-shadow.png', 'brand/GigLine-wordmark.png']) assert.ok(fs.existsSync(path.join(DIST, f)), f + ' shipped');
  assert.ok(!fs.existsSync(path.join(DIST, 'icon.png')), 'Out of Time\'s band photo (the pre-Dec 5 icon) not shipped');
  // Unused *_rNNN.js files at the repo root (not app code) are not shipped;
  // only the *_rNNN.js files the page loads are.
  const rjs = fs.readdirSync(DIST).filter((n) => /_r\d+\.js$/i.test(n)).sort();
  assert.deepEqual(rjs, ['oot_compat_r941.js', 'oot_version_r941.js']);
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const p = await newPhone('SB1');
  await p.page.goto(origin + '/');
  await onb(p.page, 'welcome');
  assert.equal(await p.page.title(), 'OOT Staging');
  assert.equal(await p.page.evaluate(() => getComputedStyle(document.getElementById('oot-staging-ribbon')).display !== 'none'), true, 'STAGING ribbon');
  // The ribbon and a meta tag name the commit the build was made from (which build is staging serving?).
  assert.match(await p.page.innerText('#oot-staging-ribbon'), /^STAGING · [0-9a-f]{7}\+?$/);
  assert.match(await p.page.getAttribute('meta[name="oot-build"]', 'content'), /^[0-9a-f]{7}\+?$/);
  assert.equal(await p.page.evaluate(() => document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href')), 'icon-staging.png');
  assert.equal(await p.page.evaluate(() => firebase.app().options.projectId), PROJECT_ID);
  await shot(p.page, 'sb1-welcome');
  await p.ctx.close();
});

test('SB2 on the staging build: create a band, tap Mates at once (stays), invite, join, setlist delivered, outsider refused, reset link returns to the site', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  // Rich (Samsung role): sign up → Create my band → immediately tap Mates.
  const rich = await newPhone('SB2-rich');
  await rich.page.goto(origin + '/');
  await onb(rich.page, 'welcome');
  await rich.page.click('#oot-onboard .onb-go-create');
  await signUp(rich.page, 'Rich Rocker', 'rich@example.test');
  await onb(rich.page, 'create-band');
  await rich.page.fill('#oot-onboard .onb-band-name', 'Out of Time Test Band');
  await rich.page.click('#oot-onboard .onb-create-band');
  await onb(rich.page, 'none');
  await tagline(rich.page, 'Out of Time Test Band');
  await rich.page.click('#tb-band');                    // no waiting: the first thing a new bandleader does
  await rich.page.waitForTimeout(3000);
  assert.equal(await onTab(rich.page, 'band'), true, 'still on Mates 3 s after an immediate tap');
  // Invite.
  await openInvite(rich.page);
  await rich.page.click('#oot-invite .inv-create');
  await rich.page.waitForSelector('#oot-invite .inv-link');
  const link = await rich.page.inputValue('#oot-invite .inv-link');
  assert.ok(link.startsWith(origin + '/?join='), 'the link returns to this site: ' + link);
  await rich.page.click('#oot-invite .inv-close');
  // Sara (iPhone role): opens the link, signs up, joins; reopens → straight into the band.
  const sara = await newPhone('SB2-sara', { context: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' } });
  await sara.page.goto(link);
  await onb(sara.page, 'invite');
  await sara.page.click('#oot-onboard .onb-go-create');
  await signUp(sara.page, 'Sara Sings', 'sara@example.test');
  await onb(sara.page, 'join');
  await sara.page.click('#oot-onboard .onb-join');
  await onb(sara.page, 'none');
  await tagline(sara.page, 'Out of Time Test Band');
  // HOME-GAPS on the shipped build: logo panel, twin pills and photo panel with only thin strips between them.
  await sara.page.waitForSelector('#oot-twin .oot-pill', { timeout: 15000 });
  await sara.page.waitForTimeout(800);
  const gaps = await homeGeometry(sara.page);
  assert.ok(gaps.gapAbove <= gaps.margin + 2 && gaps.gapBelow <= gaps.margin + 2, 'thin gaps around the pills on the staging build: ' + JSON.stringify(gaps));
  // Immediate tap after reopening as well.
  const reopened = await sara.ctx.newPage();
  await reopened.goto(origin + '/');
  await tagline(reopened, 'Out of Time Test Band');
  await reopened.click('#tb-sets');
  await reopened.waitForTimeout(2500);
  assert.equal(await onTab(reopened, 'sets'), true, 'reopened app keeps an immediate tap');
  // Rich: Setlists → Add setlist → Share → Send to <band> chat; Sara sees it in chat.
  await rich.page.click('#tb-sets');
  await rich.page.waitForSelector('#sll [data-setlists-state="empty"], #sll .slc', { timeout: 15000 });
  await rich.page.click('#setlists-menu-btn');
  await rich.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await rich.page.fill('#r636-setlist-name', 'Saturday Set');
  await rich.page.click('#r636-create-save');
  // The new setlist opens straight away in its editor (CREATE-SETLIST-FLASH, 3a6637a); its × returns to the list.
  await rich.page.waitForSelector('.setlist-edit-x-r886', { state: 'visible', timeout: 15000 });
  await rich.page.click('.setlist-edit-x-r886');
  await rich.page.waitForSelector('#sll .slc', { timeout: 15000 });
  const card = rich.page.locator('#sll .slc').first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await rich.page.locator('.setlist-expanded-kebab').first().click();
  await rich.page.locator('button.songs-sheet-btn', { hasText: 'Share setlist' }).click();
  await rich.page.locator('#oot-share-pv .spv-chat').click();   // the share preview's "Send to … chat"
  await waitForToast(rich.page, (t) => isSuccess(t) && t.text === 'Sent to Band Chat');
  await reopened.click('#tb-chat');
  await reopened.waitForSelector('#chat-threads .chat-thread-row', { timeout: 15000 });
  await reopened.locator('#chat-threads .chat-thread-row').first().click();
  await reopened.waitForFunction(() => /SATURDAY SET/i.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  // Outsider with the band address: refused.
  const bandId = new URL(link).searchParams.get('join').split('.')[0];
  const eve = await newPhone('SB2-eve');
  await eve.page.goto(origin + '/?band=' + bandId);
  await onb(eve.page, 'welcome');
  await eve.page.click('#oot-onboard .onb-go-create');
  await signUp(eve.page, 'Eve Outsider', 'eve@example.test');
  await onb(eve.page, 'not-member');
  // Password reset: the email's link continues back to this site.
  const sara2 = await newPhone('SB2-reset');
  await sara2.page.goto(origin + '/');
  await onb(sara2.page, 'welcome');
  await sara2.page.click('#oot-onboard .onb-go-signin');
  await sara2.page.fill('#oot-onboard .onb-email', 'sara@example.test');
  await sara2.page.click('#oot-onboard .onb-forgot');
  await waitForToast(sara2.page, (t) => t.text === 'Check your email for a password reset link.');
  const codes = await (await fetch(`http://${AUTH.host}:${AUTH.port}/emulator/v1/projects/${PROJECT_ID}/oobCodes`)).json();
  const reset = codes.oobCodes.find((c) => c.email === 'sara@example.test' && c.requestType === 'PASSWORD_RESET');
  assert.ok(reset, 'reset email requested');
  assert.equal(new URL(reset.oobLink).searchParams.get('continueUrl'), origin + '/', 'reset link returns to the staging site');
  for (const c of [rich, sara, eve, sara2]) await c.ctx.close();
});

test('SB2b UPD-1 a phone with the app open is told a new build is ready, and one tap loads it', async () => {
  // Shortcuts a customer can't take: the "new publish" is the built page edited on disk (its update marker changed,
  // as the next build's commit would change it), and coming back to the app is a visibilitychange event sent
  // with page.evaluate instead of switching apps on a phone. The marker on the phone is read with page.evaluate.
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const file = path.join(DIST, 'index.html'), built = fs.readFileSync(file, 'utf8');
  const marker = built.match(/var WHATS_NEW_VERSION = '([^']+)';/)[1];
  assert.match(marker, /-b[0-9a-f]{7}\+?$/, 'the staging build stamps its commit on the update marker');
  const p = await newPhone('SB2b');
  try {
    await p.page.goto(origin + '/');
    await onb(p.page, 'welcome');
    await p.page.click('#oot-onboard .onb-go-create');
    await signUp(p.page, 'Una Update', 'una@example.test');
    await onb(p.page, 'create-band');
    await p.page.fill('#oot-onboard .onb-band-name', 'Update Test Band');
    await p.page.click('#oot-onboard .onb-create-band');
    await onb(p.page, 'none');
    await tagline(p.page, 'Update Test Band');
    await p.page.waitForTimeout(12000);   // the start-up checks (0.25 s and 10 s) find nothing new
    assert.equal(await p.page.locator('#update-banner').count(), 0, 'no banner while the phone has the published build');
    fs.writeFileSync(file, built.replace(`var WHATS_NEW_VERSION = '${marker}';`, `var WHATS_NEW_VERSION = '${marker}-next';`));
    await p.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    // What the phone shows on coming back: the green banner, and over it the "A fresh update is ready" card.
    await p.page.waitForSelector('#update-banner', { state: 'attached', timeout: 20000 });
    await p.page.waitForSelector('#critical-update-overlay', { state: 'visible', timeout: 5000 });
    assert.match(await p.page.innerText('#critical-update-overlay'), /A fresh update is ready/);
    await shot(p.page, 'sb2b-update-ready');
    await Promise.all([p.page.waitForEvent('load', { timeout: 30000 }), p.page.click('#critical-update-overlay button:has-text("Update now")')]);
    await p.page.waitForFunction((m) => typeof WHATS_NEW_VERSION === 'string' && WHATS_NEW_VERSION === m, marker + '-next', { timeout: 20000 });
    await tagline(p.page, 'Update Test Band');
    assert.equal(await p.page.locator('#stuck-update-banner').count(), 0, 'the update took');
  } finally {
    fs.writeFileSync(file, built);
    await p.ctx.close();
  }
});

test('SB3 nothing left the machine except the Firebase SDK files; no page errors', () => {
  const outside = requests.filter((r) => !/\] 127\.0\.0\.1/.test(r) && !/\] www\.gstatic\.com\/firebasejs\/10\.7\.1\//.test(r));
  // Other hosts the staging page may ask for: Google Fonts, Firebase Auth's sign-in helper
  // (apis.google.com), and r968's artwork/video thumbnails (all blocked here).
  assert.deepEqual([...new Set(outside.map((r) => r.replace(/^\[[^\]]+\] /, '').split('/')[0]))].filter((h) => !/^fonts\.(googleapis|gstatic)\.com$/.test(h) && !/^(apis\.google\.com|img\.youtube\.com|i\.ytimg\.com|itunes\.apple\.com)$/.test(h)), []);
  assert.ok(!requests.some((r) => /onesignal|workers\.dev|outoftimeband-27c19/.test(r)), 'no live push or project requests');
  assert.deepEqual(pageErrors, []);
});
