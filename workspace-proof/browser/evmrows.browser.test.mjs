// EVM-ROWS (Dec 24, busy-lesson review): the "What kind of event?" list is one style for every row. Each choice's name is
// the same size, weight and colour; only its icon carries the event type's colour. Seen in the busy lesson: "Gig" and
// "Gig offer" showed a small yellow name while Rehearsal, Blackout, Custom and Personal showed the bold white one.
//
// The customer's way in: Rich starts a fictional band, opens Calendar, taps a day next week and gets the list; then the
// same in light mode. Shortcuts a customer can't take: light mode is chosen by the app's own saved setting
// (localStorage darkMode=0) and a reload; the computed styles are read with page.evaluate (a check only).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_EVMROWS_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-evmrows-'));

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

const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const dayTile = (page, d) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first();

async function openList(page, d) {
  await page.goto(J.appUrl());
  await page.waitForFunction(() => !!document.querySelector('#oot-band-bar .bb-name'), null, { timeout: 20000 });
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="month"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="month"]');
  await page.waitForSelector('#sc-cal .dc', { state: 'visible' });
  await J.toMonth(page, monthsFrom(d));
  await dayTile(page, d).click();
  await page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn');
  if (!(await page.locator('#evm.on').count())) { await page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await page.waitForSelector('#evm.on'); }
  await page.waitForSelector('#evm button[data-type] .evt-pick-l');
}
// Each row's name: its words and how it is drawn.
const names = (page) => page.$$eval('#evm button[data-type]', (bs) => bs.map((b) => {
  const l = b.querySelector('.evt-pick-l'), cs = l ? getComputedStyle(l) : null;
  return { type: b.getAttribute('data-type'), text: l ? l.textContent : '', cls: l ? l.className : '', size: cs && cs.fontSize, weight: cs && cs.fontWeight, family: cs && cs.fontFamily, color: cs && (cs.webkitTextFillColor || cs.color), transform: cs && cs.textTransform };
}));

function oneStyle(rows, mode) {
  console.log('# EVM-ROWS ' + mode + ' ' + JSON.stringify(rows));
  assert.ok(rows.length >= 5, mode + ': the list has its choices');
  const key = (r) => [r.size, r.weight, r.family, r.color, r.transform].join(' | ');
  const first = rows.find((r) => r.type === 'rehearsal' || r.type === 'blackout') || rows[0];
  for (const r of rows) assert.equal(key(r), key(first), mode + ': "' + r.text + '" is drawn like "' + first.text + '"');
  assert.ok(parseFloat(first.size) >= 13, mode + ': names are 13 px or more');
}

test('EVM1 "What kind of event?": Gig and Gig offer are named in the same style as every other choice, dark and light', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('EVM1-rich', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  const day = new Date(); day.setHours(12, 0, 0, 0); day.setDate(day.getDate() + 8);

  await openList(rich.page, day);
  const dark = await names(rich.page);
  assert.ok(dark.some((r) => r.type === 'gig'), 'Rich (owner) can book a gig here');
  await rich.page.screenshot({ path: path.join(OUT, 'evm-rows-dark.png') });
  oneStyle(dark, 'dark');

  await rich.page.evaluate(() => localStorage.setItem('darkMode', '0'));
  await openList(rich.page, day);
  assert.equal(await rich.page.evaluate(() => document.body.classList.contains('light')), true, 'light mode');
  const light = await names(rich.page);
  await rich.page.screenshot({ path: path.join(OUT, 'evm-rows-light.png') });
  oneStyle(light, 'light');
  await rich.ctx.close();
});
