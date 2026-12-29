// PUB1: the page Rich will PUBLISH at the usual address (production/build-live.mjs), opened the way phones open it,
// with r968's collections LOCKED (production/firestore.r968-locked.rules) — the state after switch-over step 8.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//  - the build is made with --emulators (a demo project and the local emulators instead of the live project; the
//    unit test SW-U4 checks the real build keeps the live config) and --allow-dirty;
//  - the Firebase SDK files from gstatic.com are answered from the same 10.7.1 files on disk; OneSignal and every
//    other outside request is blocked;
//  - SEEDED: the r968 phone's saved name (localStorage oot_me / oot_me_id / oot_repick_version, as r968 leaves them) is set before the page loads (UPG2 proves
//    it with the real r968 page first).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules } from './emulator-helpers.mjs';
import { shot } from './app-page.mjs';
import { buildRules } from '../../production/build-rules.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-publish-'));
const VENDOR = path.join(__dirname, '..', 'node_modules', 'firebase-10-7-1');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, browser, server, origin, sha;

before(async () => {
  const outp = execFileSync('node', [path.join(ROOT, 'production', 'build-live.mjs'), '--emulators', '--allow-dirty', '--project', PROJECT_ID, '--firestore-port', String(FIRESTORE.port), '--auth-port', String(AUTH.port), '--out', DIST], { encoding: 'utf8' });
  sha = /from ([0-9a-f]{7})/.exec(outp)[1];
  testEnv = await initTestEnv();
  server = await new Promise((resolve) => {
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      let p = path.join(DIST, decodeURIComponent(u.pathname));
      if (!p.startsWith(DIST)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
      if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
  if (testEnv) await testEnv.cleanup();
});

async function phone(label, r968Name) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 } });
  const local = [], errors = [], logos = [];
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') { if (/\/(Logo-display\.png|logo\.jpg)$/.test(u.pathname)) logos.push(u.pathname); if (/\.(js|css)$/.test(u.pathname)) local.push(u.pathname.slice(1) + u.search); return route.continue(); }
    const m = /^\/firebasejs\/10\.7\.1\/(firebase-[a-z-]+-compat\.js)$/.exec(u.pathname);
    if (u.hostname === 'www.gstatic.com' && m) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(VENDOR, m[1])) });
    return route.abort();
  });
  if (r968Name) await ctx.addInitScript(([n, id]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('oot_me', n); localStorage.setItem('oot_me_id', id); localStorage.setItem('oot_repick_version', 'v2-rollout-2026-04'); sessionStorage.setItem('seeded', '1'); } }, r968Name);   // SEEDED
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, local, errors, logos };
}
const onb = (page, st) => page.waitForFunction((s) => { const o = document.getElementById('oot-onboard'); return s === 'none' ? (!o || o.style.display === 'none') : (o && o.style.display !== 'none' && o.getAttribute('data-onb') === s); }, st, { timeout: 20000 });

test('PUB1 the published page with r968 locked: versioned files, accounts on, an r968 phone is welcomed back and opens nothing, a new bandleader creates the band', async () => {
  // Only app files are published: no unused *_rNNN.js files, internal planning docs or tools.
  assert.deepEqual(fs.readdirSync(DIST).filter((n) => /_r\d+\.js$/i.test(n)).sort(), ['oot_compat_r941.js', 'oot_version_r941.js']);
  assert.deepEqual(fs.readdirSync(DIST).filter((n) => n === 'tools' || /^\d\d_[A-Z_]+$/.test(n)), []);
  await loadRules(buildRules('locked')); await testEnv.clearFirestore(); await clearAuthUsers();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {   // SEEDED: r968's data, as on the day
    await ctx.firestore().doc('members/m6').set({ id: 6, name: 'Zach', inst: 'Drums' });
    await ctx.firestore().doc('messages/1').set({ id: 1, text: 'See you Friday', from: 'Zach', ts: 1 });
  });

  // Zach's phone used r968: "Welcome back, Zach", and nothing of the band opens until he signs in.
  const zach = await phone('zach', ['Zach', '6']);
  await zach.page.goto(origin + '/');
  // FB-2: the published page names its own build (the commit), with nothing bumped by hand. Read with page.evaluate (a read only).
  const builtSha = (fs.readFileSync(path.join(DIST, 'index.html'), 'utf8').match(/<meta name="oot-build" content="([0-9a-f]{7,40})">/) || [])[1];
  assert.ok(builtSha, 'the published page carries its commit');
  assert.equal(await zach.page.evaluate(() => window.OOT_APP_BUILD), 'band-' + builtSha);
  await onb(zach.page, 'welcome-back').catch(async (e) => { throw new Error(e.message + ' state=' + JSON.stringify(await zach.page.evaluate(() => ({ onb: (document.getElementById('oot-onboard') || {}).getAttribute ? document.getElementById('oot-onboard').getAttribute('data-onb') : null, disp: document.getElementById('oot-onboard') && document.getElementById('oot-onboard').style.display, ls: Object.keys(localStorage), acc: window.OOT_ACCOUNTS, body: document.body.innerText.slice(0, 200) }))) + ' errors=' + zach.errors.join('; ')); });
  assert.match(await zach.page.innerText('#oot-onboard'), /Welcome back, Zach/);
  assert.doesNotMatch(await zach.page.innerText('body'), /See you Friday/, 'r968\'s chat is not shown');
  await shot(zach.page, 'pub1-welcome-back');
  // FIRST-OPEN-SPEED: the original band's logo pictures (about 290 KB) aren't fetched before a band is open.
  assert.deepEqual(zach.logos, []);
  // Every local script and style came with this build's version (no stale cached file can mix in).
  assert.ok(zach.local.length >= 25, zach.local.join(', '));
  // SHOW-1 (Dec 24): the service worker keeps one fixed address (a new address would register a second worker), and
  // the browser itself checks it and the file it imports for changes; those two alone are not versioned.
  const SW = ['OneSignalSDKWorker.js', 'oot-offline-sw.js'];
  for (const f of zach.local) if (!SW.includes(f.split('?')[0])) assert.ok(f.endsWith('?v=' + sha), 'versioned: ' + f);
  assert.equal(await zach.page.getAttribute('meta[name="oot-build"]', 'content'), sha);
  assert.deepEqual(zach.errors, []);

  // Rich, on a new phone: the plain welcome → creates his account and the band (works with r968 locked).
  const rich = await phone('rich');
  await rich.page.goto(origin + '/');
  await onb(rich.page, 'welcome');
  await rich.page.click('#oot-onboard .onb-go-create');
  await rich.page.fill('#oot-onboard .onb-name', 'Rich');
  await rich.page.fill('#oot-onboard .onb-email', 'rich@example.test');
  await rich.page.fill('#oot-onboard .onb-password', 'band-pass-123');
  await rich.page.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box
  await rich.page.click('#oot-onboard .onb-submit');
  await onb(rich.page, 'create-band');
  await rich.page.fill('#oot-onboard .onb-band-name', 'Fictional Fridays');
  await rich.page.click('#oot-onboard .onb-create-band');
  await onb(rich.page, 'none');
  await rich.page.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Fictional Fridays', null, { timeout: 20000 });
  assert.deepEqual(rich.errors, []);
  await shot(rich.page, 'pub1-band-created');
  await zach.ctx.close(); await rich.ctx.close();
});

test('DOOR1 a phone\'s first opening shows the sign-in screen before the app has arrived, the same picture as the real one; a tap is kept; other phones never see it', { timeout: 180000 }, async () => {
  await clearAuthUsers();
  const door = (p) => p.locator('#oot-door'), HELD = /\/js\/oot-app\.js$/;
  // SHORTCUT: the app's main file is held back until the test lets it through, to stand in for a slow signal.
  const slow = async (label) => { const s = await phone(label); let go; const wait = new Promise((r) => { go = r; }); await s.ctx.route((u) => HELD.test(u.pathname), async (r) => { await wait; await r.continue(); }); return { ...s, go }; };
  const a = await slow('door-a');
  a.page.goto(origin + '/').catch(() => {});
  await a.page.waitForFunction(() => document.getElementById('oot-door') && !document.getElementById('oot-door-pic'));
  assert.equal(await a.page.evaluate(() => typeof window._ootOnbWelcome), 'undefined', 'the app itself is not here yet');
  await a.page.waitForFunction(() => { const i = document.querySelector('#oot-door .d-logo'); return i.complete && i.naturalWidth; });
  const words = await a.page.innerText('#oot-door'), early = await a.page.screenshot();
  await a.page.click('#oot-door summary');
  a.go(); await door(a.page).waitFor({ state: 'detached', timeout: 30000 });
  assert.equal(await a.page.getAttribute('#oot-onboard', 'data-onb'), 'welcome');
  assert.equal(await a.page.locator('#oot-onboard details').getAttribute('open'), '', 'what was opened stays open');
  await a.page.click('#oot-onboard summary'); await a.page.mouse.move(0, 0); await a.page.evaluate(() => document.activeElement && document.activeElement.blur()); await a.page.waitForTimeout(400);
  assert.equal(words, await a.page.innerText('#oot-onboard'), 'the same words');
  const off = await a.page.evaluate(async ([x, y]) => {
    const px = async (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
    const p = await px(x), q = await px(y); let n = 0; for (let k = 0; k < p.length; k += 4) if (Math.max(Math.abs(p[k] - q[k]), Math.abs(p[k + 1] - q[k + 1]), Math.abs(p[k + 2] - q[k + 2])) > 60) n++; return n;
  }, [early.toString('base64'), (await a.page.screenshot()).toString('base64')]);
  assert.ok(off < 200, 'the two pictures match, but for ' + off + ' points');
  // The Home Screen name and icon are read from the head only.
  assert.deepEqual(await a.page.evaluate(() => ['link[rel=manifest]', 'link[rel=apple-touch-icon]', 'meta[name=viewport]', 'title'].map((q) => document.head.querySelectorAll(q).length)), [1, 1, 1, 1]);
  assert.deepEqual(a.errors, []);
  await a.page.reload(); await onb(a.page, 'welcome'); assert.equal(await door(a.page).count(), 0, 'the second opening is the usual one');
  await a.ctx.close();
  // Tapped before the app was there: it says so, and opens the right screen as soon as it is.
  for (const [btn, want] of [['.d-create', 'create-account'], ['.d-signin', 'sign-in']]) {
    const b = await slow('door' + btn); b.page.goto(origin + '/').catch(() => {});
    await b.page.waitForFunction(() => document.getElementById('oot-door') && !document.getElementById('oot-door-pic'));
    await b.page.click('#oot-door ' + btn); assert.equal(await b.page.innerText('#oot-door ' + btn), 'One moment…');
    b.go(); await onb(b.page, want); await door(b.page).waitFor({ state: 'detached' }); assert.deepEqual(b.errors, []); await b.ctx.close();
  }
  // An r968 phone, and a phone opening a link, get their own first screens.
  const z = await phone('door-r968', 'Zach'); await z.page.goto(origin + '/', { waitUntil: 'commit' }); await z.page.waitForSelector('#app', { state: 'attached' }); assert.equal(await door(z.page).count(), 0); await z.ctx.close();
  const l = await phone('door-link'); await l.page.goto(origin + '/?join=none', { waitUntil: 'commit' }); await l.page.waitForSelector('#app', { state: 'attached' }); assert.equal(await door(l.page).count(), 0); await l.ctx.close();
});
