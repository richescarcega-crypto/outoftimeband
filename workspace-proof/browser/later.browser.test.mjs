// Browser test LATER1 (FIRST-OPEN-SPEED): the parts nobody needs at sign-in (js/oot-later.js) are not asked for until the
// page itself has loaded, a dropped one is tried again, and once in, each works. An empty phone, no sign-in.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH } from './emulator-helpers.mjs';

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

const { chromium } = createRequire(import.meta.url)('playwright');
let server, browser;
before(async () => { server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port }); browser = await chromium.launch(); });
after(async () => { if (browser) await browser.close(); if (server) await server.close(); });

test('LATER1 the later parts wait for the first screen, try again after a dropped signal, and all arrive', { timeout: 120000 }, async () => {
  const want = [...fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8').matchAll(/<script type="oot\/later" src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(want.length >= 6, 'later parts listed: ' + want.length);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await ctx.newPage();
  const errors = [], asked = []; let loaded = false, dropped = false;
  p.on('pageerror', (e) => errors.push(String(e))); p.on('load', () => { loaded = true; });
  await p.route('**/*', (r) => {
    const f = want.find((w) => new URL(r.request().url()).pathname.endsWith('/' + w));
    if (!f) return r.continue();
    asked.push([f, loaded]);
    if (f.endsWith('oot-assist-parse.js') && !dropped) { dropped = true; return r.abort('internetdisconnected'); }   // SHORTCUT: a dropped signal
    return r.continue();
  });
  await p.goto(server.origin + '/?accounts=1');
  await p.waitForFunction(() => window.OOT_ASSIST_PARSE && window.OOT_ASSIST_SCHEMA && window.OOT_ASSIST_UI && window.OOT_BETA_DASH && window.OOT_STAGE_VOICE && window.qrcode, null, { timeout: 30000 });
  assert.deepEqual(asked.filter((a) => !a[1]), [], 'none asked for before the page had loaded');
  assert.deepEqual([...new Set(asked.map((a) => a[0]))].sort(), [...want].sort());
  assert.equal(asked.filter((a) => a[0].endsWith('oot-assist-parse.js')).length, 2, 'the dropped one was asked for again');
  assert.equal(await p.evaluate(() => { const q = window.qrcode(0, 'M'); q.addData('https://example.test/tickets'); q.make(); return q.getModuleCount() >= 21; }), true, 'the QR maker works');
  assert.equal(await p.evaluate(() => window._ootLater()), true, 'asking again answers at once');
  assert.deepEqual(errors, []);
  await ctx.close();
});
