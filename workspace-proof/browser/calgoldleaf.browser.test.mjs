// Browser story CGL1 (Rich, Dec 9: the Calendar look "1 · Gold Leaf"; CAL-LIGHT-MARKS).
// A bandleader starts a band and books a gig, a rehearsal and an unavailable day through Calendar → a date → "What
// kind of event?". His Month view marks each day the Gold Leaf way: gig days gold with a gold bar, rehearsal days
// blue with a blue bar, the unavailable day red, days gone by dimmed, weekends a cooler blue, and today a gold disc
// in a gold ring. Every label and mark reads at WCAG AA in dark and in light mode (light mode was the failure:
// the rehearsal mark measured 2.74:1 and the unavailable red date 3.99:1). "SEPTEMBER 2026", the longest month name,
// fits a 360 px phone at full size; every day is at least 44 px tall to tap; the month keeps its fixed six-week
// height. A bandmate who joins sees the same gig and rehearsal days on her own phone.
// Local emulators, a fictional band, fictional people.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright (390 × 844, and 360 × 780);
//   - light mode is set through the app's saved preference (localStorage darkMode=0) before the page loads;
//   - moving between months swipes the grid, but reads the shown month and closes the day drawer with page.evaluate
//     (journeys.mjs toMonth);
//   - classes, sizes and contrast are read with page.evaluate, and the contrast reading hides each label with an
//     inline style for the background picture (calcontrast.mjs).
// Google Fonts (which the app loads for every customer, and the harness blocks by default) are let through on Rich's
// phones, so the 360 px fit is measured in the real Russo One lettering; Dana's phone uses the fallback font.
// Nothing is seeded: every account, the band and every event are made through the app's screens.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { calContrast } from './calcontrast.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Copper Lanterns (fictional)';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_CAL_GOLD_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-calgold-'));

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

const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const cell = (page, day) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first();
const classesOf = async (page, day) => (await cell(page, day).getAttribute('class')).split(/\s+/);
async function month(page, months) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, months);
}
/** Calendar → the date → What kind of event? → Unavailable → Save. */
async function addUnavailable(page, d, note) {
  await month(page, monthsFrom(d));
  await cell(page, d.getDate()).click();
  await page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
  if (!(await page.locator('#evm.on').count())) { await page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await page.waitForSelector('#evm.on'); }
  await page.click('#evm button[data-type="blackout"]');
  await page.waitForSelector('#gd-body[data-av-editor] .av-save');
  await page.fill('#gd-body .av-note', note);
  await page.click('#gd-body .av-save');
  await page.waitForFunction(() => !document.querySelector('#gd-body[data-av-editor] .av-save') || !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await page.waitForTimeout(600);
  await J.closeOverlays(page);
}
async function settle(page) {
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } scrollTo(0, 0); });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
}
/** Every group in the Month panel passes its WCAG AA level (by its weakest reading). */
async function assertAA(page, label) {
  const { groups } = await calContrast(page);
  for (const g of ['month name', 'weekday labels', 'day numbers']) assert.ok(groups[g], label + ': ' + g + ' measured');
  for (const [g, v] of Object.entries(groups)) assert.ok(v.minWorst >= v.need, `${label}: ${g} ${v.minWorst} (needs ${v.need})`);
  return groups;
}
const panel = (page) => page.evaluate(() => {
  const r = (id) => document.getElementById(id).getBoundingClientRect();
  const dcs = [...document.querySelectorAll('#cgrid .dc')].map((e) => e.getBoundingClientRect());
  const m = document.getElementById('mlbl'); const rg = document.createRange(); rg.selectNodeContents(m); const t = rg.getBoundingClientRect();
  return { label: m.textContent, font: parseFloat(getComputedStyle(m).fontSize), textLeft: t.left, textRight: t.right, vw: innerWidth,
    slots: document.querySelectorAll('#cgrid > :not(.dhdr)').length, wrapH: r('cgrid-wrap').height, rowH: r('calendar-hero-date-row').height,
    minH: Math.min(...dcs.map((b) => b.height)), minW: Math.min(...dcs.map((b) => b.width)) };
});

const GIG = plus(3), REH = plus(1), OFF = plus(5);
const TODAY = plus(0);

test('CGL1 Gold Leaf: gig, rehearsal and unavailable days, today, past and weekends; AA in dark and light; September fits at 360 px; a bandmate sees it', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CGL1-rich', [], null, CTX);
  await rich.ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.continue());
  const page = rich.page;
  await J.startBand(rich, 'Rich Fiction', 'rich@example.test', BAND);

  // 1. Book one of each through the app's screens.
  await J.addGig(page, { months: monthsFrom(GIG), day: GIG.getDate(), name: 'Harbor Lights Night', venue: 'Pier Street Hall (fictional)', settime: '8:00 PM' });
  await J.addRehearsal(page, { months: monthsFrom(REH), day: REH.getDate(), title: 'Set run-through', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });
  await addUnavailable(page, OFF, 'Out of town');

  // 2. The day classes rCal() writes, read where each date lives.
  await month(page, monthsFrom(GIG));
  assert.ok((await classesOf(page, GIG.getDate())).includes('has-gig'), 'gig day');
  await month(page, monthsFrom(REH));
  const reh = await classesOf(page, REH.getDate());
  assert.ok(reh.includes('has-rehearsal') && !reh.includes('has-gig'), 'rehearsal day');
  await month(page, monthsFrom(OFF));
  assert.ok((await classesOf(page, OFF.getDate())).includes('has-blackout'), 'unavailable day');

  // Today, its disc and ring; the days before it are past; Saturday and Sunday columns are weekends.
  await month(page, 0);
  await settle(page);
  const look = await page.evaluate(() => {
    const td = document.querySelector('#cgrid .dc.td'), dn = td.querySelector('.dn');
    const tcs = getComputedStyle(td), dcs = getComputedStyle(dn);
    const slots = [...document.getElementById('cgrid').children].filter((e) => !e.classList.contains('dhdr'));
    const wk = slots.map((e, i) => [i % 7, e.classList.contains('dc'), e.classList.contains('wkend')]).filter((x) => x[1]);
    const gig = document.querySelector('#cgrid .dc.has-gig'), reh = document.querySelector('#cgrid .dc.has-rehearsal:not(.has-gig)');
    return { today: +dn.textContent, tdPast: td.classList.contains('past'), ring: tcs.borderTopColor, ringW: tcs.borderTopWidth, animation: tcs.animationName,
      disc: { w: dn.getBoundingClientRect().width, h: dn.getBoundingClientRect().height, radius: dcs.borderTopLeftRadius, bg: dcs.backgroundImage },
      past: [...document.querySelectorAll('#cgrid .dc')].filter((e) => e.classList.contains('past')).map((e) => +e.querySelector('.dn').textContent),
      weekendsRight: wk.every(([col, , w]) => w === (col === 0 || col === 6)),
      gigBar: gig ? getComputedStyle(gig).boxShadow : null, rehBar: reh ? getComputedStyle(reh).boxShadow : null };
  });
  assert.equal(look.today, TODAY.getDate());
  assert.equal(look.tdPast, false, 'today is not past');
  assert.equal(look.ring, 'rgb(245, 197, 24)', 'today has a gold ring');
  assert.equal(look.ringW, '2px');
  assert.equal(look.animation, 'none', 'today no longer pulses');
  assert.ok(look.disc.w >= 27 && look.disc.h >= 27 && look.disc.radius === '50%' && /gradient/.test(look.disc.bg), 'today is a gold disc: ' + JSON.stringify(look.disc));
  assert.deepEqual(look.past, Array.from({ length: TODAY.getDate() - 1 }, (x, i) => i + 1), 'every day before today is past, none after');
  assert.ok(look.weekendsRight, 'Saturday and Sunday columns, and only those, are weekends');
  if (look.gigBar) assert.match(look.gigBar, /rgb\(245, 197, 24\) 0px -3px 0px 0px inset/, 'a gold bar under a gig day');
  if (look.rehBar) assert.match(look.rehBar, /rgb\(74, 158, 255\) 0px -3px 0px 0px inset/, 'a blue bar under a rehearsal day');
  await page.screenshot({ path: path.join(OUT, 'cgl1-month-dark.png') });

  // 3. Readability, dark: every month with an event, and the month before (shown normally: CAL-PAST-MONTHS).
  const seen = new Set();
  for (const d of [REH, GIG, OFF]) {
    const m = monthsFrom(d); if (seen.has(m)) continue; seen.add(m);
    await month(page, m); await settle(page);
    await assertAA(page, 'dark, month ' + m);
  }
  await month(page, -1); await settle(page);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#cgrid .dc.past').length), 0, 'last month is not dimmed (bandmates look back at past gigs)');
  await assertAA(page, 'dark, last month');

  // 4. Size: the fixed six-week grid, 52 px heading, 44 px days; September at 360 px at full size.
  await month(page, 0); await settle(page);
  const p390 = await panel(page);
  assert.equal(p390.slots, 42, 'six weeks of slots');
  assert.ok(p390.rowH >= 52 && p390.rowH <= 54, 'heading height ' + p390.rowH);
  assert.ok(p390.minH >= 44, 'days at least 44 px tall at 390: ' + p390.minH);
  await page.setViewportSize({ width: 360, height: 780 });
  const toSep = ((8 - new Date().getMonth()) + 12) % 12;
  await month(page, toSep); await settle(page);
  const p360 = await panel(page);
  assert.match(p360.label, /^SEPTEMBER \d{4}$/);
  assert.equal(p360.font, 30, 'no shrinking at 360 px');
  assert.ok(p360.textLeft >= 8 && p360.textRight <= p360.vw - 8, `"${p360.label}" fits: ${Math.round(p360.textLeft)}–${Math.round(p360.textRight)} of ${p360.vw}`);
  assert.ok(p360.minH >= 44 && p360.minW >= 44, 'days at least 44 × 44 at 360: ' + p360.minW + ' × ' + p360.minH);
  assert.equal(p360.slots, 42);
  await page.screenshot({ path: path.join(OUT, 'cgl1-september-360.png') });
  await page.setViewportSize(CTX.viewport);

  // 5. Light mode: Rich on a second phone with light mode chosen.
  const light = await J.phone('CGL1-rich-light', [], () => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} }, CTX);
  await light.ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.continue());
  const lp = light.page;
  await lp.goto(J.appUrl());
  await J.waitOnb(lp, 'welcome');
  await lp.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(lp, 'sign-in');
  await lp.fill('#oot-onboard .onb-email', 'rich@example.test');
  await lp.fill('#oot-onboard .onb-password', PW);
  await lp.click('#oot-onboard .onb-submit');
  await J.homeShows(lp, BAND);
  assert.equal(await lp.evaluate(() => document.body.classList.contains('light')), true, 'light mode');
  seen.clear();
  for (const d of [REH, GIG, OFF]) {
    const m = monthsFrom(d); if (seen.has(m)) continue; seen.add(m);
    await month(lp, m); await settle(lp);
    const g = await assertAA(lp, 'light, month ' + m);
    // CAL-LIGHT-MARKS: the two light-mode failures, by name.
    if (g['icon: rehearsal']) assert.ok(g['icon: rehearsal'].minWorst >= 3, 'rehearsal mark ' + g['icon: rehearsal'].minWorst);
    if (g['unavailable-day number']) assert.ok(g['unavailable-day number'].minWorst >= 4.5, 'unavailable date ' + g['unavailable-day number'].minWorst);
  }
  // Next month: in this month's last days there may be no plain weekday still to come (failed Dec 30).
  await month(lp, 1); await settle(lp);
  assert.equal(await lp.evaluate(() => getComputedStyle(document.querySelector('#cgrid .dc:not(.td):not(.has-gig):not(.has-rehearsal):not(.has-blackout):not(.past):not(.wkend)')).backgroundColor), 'rgb(255, 255, 255)', 'light tiles in light mode');
  await lp.setViewportSize({ width: 360, height: 780 });
  await month(lp, toSep); await settle(lp);
  const l360 = await panel(lp);
  assert.ok(l360.textLeft >= 8 && l360.textRight <= l360.vw - 8, 'September fits in light mode too');
  await assertAA(lp, 'light, September at 360');
  await lp.screenshot({ path: path.join(OUT, 'cgl1-september-360-light.png') });

  // 6. A bandmate joins and opens the Calendar on her own phone: the same gig and rehearsal days.
  const dana = await J.phone('CGL1-dana', [], null, CTX);
  await J.join(dana, await J.inviteLink(page), 'Dana Fiction', 'dana@example.test', BAND);
  const dp = dana.page;
  await month(dp, monthsFrom(GIG));
  await dp.waitForFunction(() => !!document.querySelector('#cgrid .dc.has-gig'), null, { timeout: 10000 });
  assert.ok((await classesOf(dp, GIG.getDate())).includes('has-gig'), 'Dana sees the gig day gold');
  await month(dp, monthsFrom(REH));
  await dp.waitForFunction(() => !!document.querySelector('#cgrid .dc.has-rehearsal'), null, { timeout: 10000 });
  assert.ok((await classesOf(dp, REH.getDate())).includes('has-rehearsal'), 'Dana sees the rehearsal day blue');
  await month(dp, 0); await settle(dp);
  assert.ok(await dp.evaluate(() => !!document.querySelector('#cgrid .dc.td .dn')), "today's disc on Dana's phone");
  await assertAA(dp, 'Dana, dark');
  await dp.screenshot({ path: path.join(OUT, 'cgl1-dana-month.png') });

  for (const s of [rich, light, dana]) await s.ctx.close();
});
