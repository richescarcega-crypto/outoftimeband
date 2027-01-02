// Browser story CKS1 (CAL-KEY-OVER-LOGO and CAL-KEY-HOLIDAY, Dec 26). The bandleader, on his Android phone: "The
// calendar key is sitting on the logo; it moved. Fix it, move it back." And: the US flag on the month marks holidays,
// "but that's not in the key".
//
// A bandleader starts a band and adds the band's logo through Home, as a person does. With no next gig or rehearsal
// in the Calendar header the key sat on top of that logo (since Dec 10, when the key moved to the left for the two
// pills); held sideways (Dec 25) it sat on the logo even with the pills. Now: with no pills the key is top right (where
// it sat before Dec 10) and the return-to-this-month button sits clear of it; with the pills it is under the logo
// upright (Rich, Dec 10) and just left of the pills sideways. Checked at 360 and 412 px upright and 800 px sideways,
// on another month too (the return button shows there). The key's sheet lists Holiday with the same flag the month
// marks the day with, and Birthday; held sideways every row show without scrolling (Holiday and Birthday were
// below the screen's edge). A bandmate who joins sees the key clear of the logo on her own phone.
// Local emulators, a fictional band, fictional people.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright, and turning the phone is a
//     viewport change (412 x 915 → 800 x 360);
//   - boxes, classes and the flag's picture are read with page.evaluate / boundingBox;
//   - moving between months swipes the grid but reads the shown month with page.evaluate (journeys.mjs toMonth).
// Dark mode only: the placement rules don't depend on the theme (light was checked in the pictures for this fix).
// Nothing is seeded: both accounts, the band, the logo, the gig and the rehearsal are made through the app's screens.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openProposalsMenu } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Copper Lanterns (fictional)';
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SIZES = [[360, 780, 'upright 360'], [412, 915, 'upright 412'], [430, 932, 'upright 430'], [800, 360, 'sideways 800']];

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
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
const meets = (a, b) => a && b && a.width > 0 && b.width > 0 && !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
const box = async (page, sel) => (await page.locator(sel).count()) && await page.locator(sel).first().isVisible() ? page.locator(sel).first().boundingBox() : null;

async function header(page) {
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  await page.waitForTimeout(400);
  return {
    hero: await box(page, '#calendar-hero'),
    logo: await box(page, '#calendar-hero .oot-hero-logo'),
    key: await box(page, '#calendar-hero-menu-btn'),
    today: await box(page, '#calendar-hero-today'),
    pills: (await Promise.all(['#cal-next-gig-widget', '#cal-next-rehearsal'].map((s) => box(page, s)))).filter(Boolean)
  };
}
/** The key is inside the header, clear of the logo, the pills and (on another month) the return button. */
function assertClear(h, label) {
  assert.ok(h.key && h.logo, label + ': key and logo show');
  assert.ok(h.key.x >= h.hero.x && h.key.x + h.key.width <= h.hero.x + h.hero.width && h.key.y >= h.hero.y - 1 && h.key.y + h.key.height <= h.hero.y + h.hero.height + 1, label + ': the key sits inside the header');
  assert.ok(!meets(h.key, h.logo), label + ': the key does not sit on the logo ' + JSON.stringify([h.key, h.logo]));
  for (const p of h.pills) assert.ok(!meets(h.key, p), label + ': the key is clear of the Next gig / Next rehearsal pills');
  if (h.today) {
    assert.ok(!meets(h.today, h.key), label + ': the return button is clear of the key');
    assert.ok(!meets(h.today, h.logo), label + ': the return button is clear of the logo');
    for (const p of h.pills) assert.ok(!meets(h.today, p), label + ': the return button is clear of the pills');
  }
}
async function eachSize(page, fn) {
  for (const [w, hgt, label] of SIZES) {
    await page.setViewportSize({ width: w, height: hgt });
    await J.openTab(page, 'cal', '#sc-cal .dc');
    await fn(await header(page), label, w, hgt);
  }
  await page.setViewportSize(PHONE.viewport);
}
/**
 * CAL-LOGO-SIZE (the bandleader, Dec 27: "the logo on the calendar app header is too small it's smaller than all the other
 * ones"): the logo, or the initials circle of a band with none, is the size it is on Setlists; upright it clears the key.
 */
/** Upright the key is always in the bottom right corner, with or without the pills (CAL-KEY-CORNER). */
function assertCorner(h, label) {
  assert.ok(Math.abs(h.hero.x + h.hero.width - h.key.x - h.key.width) < 3 && Math.abs(h.hero.y + h.hero.height - h.key.y - h.key.height) < 3, label + ': the key is in the bottom right corner ' + JSON.stringify(h));
}
async function sameLogo(page, part, label) {
  const got = [];
  for (const [w, hgt, size] of SIZES) {
    await page.setViewportSize({ width: w, height: hgt });
    await J.openTab(page, 'sets', '#setlists-menu-btn');
    const sets = await box(page, '#sc-sets ' + part);
    await J.openTab(page, 'cal', '#sc-cal .dc'); await page.waitForTimeout(400);
    const tabs = {};
    for (const t of ['songs', 'chat', 'band', 'pay']) { await page.click('#tb-' + t); await page.waitForTimeout(400); tabs[t] = await box(page, (t === 'songs' && part === '.oot-hero-logo' ? '#songs-hero-logo' : `#sc-${t} ${part}`)); }
    tabs.sets = sets;
    await J.openTab(page, 'cal', '#sc-cal .dc'); await page.waitForTimeout(400);
    got.push({ w, size, sets, tabs, pic: await box(page, '#calendar-hero-menu-btn .calendar-key-img'), cal: await box(page, '#calendar-hero ' + part), key: await box(page, '#calendar-hero-menu-btn'), hero: await box(page, '#calendar-hero') });
    if (process.env.OOT_VER_SHOTS) await page.screenshot({ path: `${process.env.OOT_VER_SHOTS}/callogo-${label.replace(/\W+/g, '-')}-${w}.png` });
  }
  await page.setViewportSize(PHONE.viewport);
  console.log('[CAL-LOGO-SIZE]', label, JSON.stringify(got.map((g) => [g.size, g.sets && [g.sets.width, g.sets.height], g.cal])));
  for (const g of got) {
    assert.ok(g.cal && g.key && !meets(g.cal, g.key), label + ', ' + g.size + ': clear of the key ' + JSON.stringify(g));
    if (g.w > 600) continue;   // sideways the Calendar has its own one-band header
    assert.ok(Math.abs(g.cal.width - g.sets.width) < 1 && Math.abs(g.cal.height - g.sets.height) < 1, label + ', ' + g.size + ': the same size as on Setlists ' + JSON.stringify(g));
    assert.ok(g.cal.y >= g.hero.y, label + ', ' + g.size + ': inside the header');
    // CAL-LOGO-STILL (Jan 2, the bandleader: the logo "gives the effect of moving" on this tab): the same spot on all six.
    for (const [tab, b] of Object.entries(g.tabs)) assert.ok(b && ['x', 'y', 'width', 'height'].every((k) => Math.abs(b[k] - g.cal[k]) < 0.6), `${label}, ${g.size}: the logo does not move between the Calendar and ${tab} ` + JSON.stringify([g.cal, b]));
    // "Use bottom right corner" (Jan 2): the key's drawing ends in line with the pills' right edge (12 px in), by the bottom.
    const r = g.hero.x + g.hero.width - (g.pic.x + g.pic.width), d = g.hero.y + g.hero.height - (g.pic.y + g.pic.height);
    assert.ok(r >= 5 && r <= 10 && d >= 3 && d <= 9, label + ', ' + g.size + ': the key is in the bottom right corner ' + JSON.stringify([r, d]));
  }
}
/** Opens the key; returns its rows (word, icon class, in view) and closes it with its ×. */
async function keyRows(page) {
  await page.click('#calendar-hero-menu-btn');
  await page.waitForSelector('#cal-key-sheet #cal-legend-panel', { state: 'visible' });
  await page.waitForTimeout(400);
  if (process.env.OOT_VER_SHOTS) for (const m of ['dark', 'light']) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), m === 'light'); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(process.env.OOT_VER_SHOTS, 'key-' + m + '-' + page.viewportSize().width + '.png') });
    await page.evaluate(() => document.body.classList.remove('light'));
  }
  const rows = await page.evaluate(() => [...document.querySelectorAll('#cal-key-sheet .cal-legend-item')].filter((e) => e.getClientRects().length).map((e) => {
    const b = e.getBoundingClientRect(), ico = e.querySelector('.icon-usflag, .icon-cake');
    return { word: e.innerText.trim(), ico: ico ? ico.className : '', pic: ico ? getComputedStyle(ico).backgroundImage.slice(0, 80) : '', inView: b.top >= 0 && b.bottom <= innerHeight + 0.5 && b.height > 0 };
  }));
  await page.click('#cal-key-sheet .songs-sheet-x');
  await page.waitForSelector('#cal-key-sheet', { state: 'detached' });
  return rows;
}

test('CKS1 the calendar key stays off the band logo (no pills, with pills, upright and sideways, another month); the key lists Holiday and Birthday; a bandmate sees the same', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CKS1-rich', [], null, PHONE);
  const page = rich.page;
  await J.startBand(rich, 'Rich Ferreira', 'rich@lanterns.example.test', BAND);

  await sameLogo(page, '.oot-hero-mark', 'initials, no pills');

  // The band's logo, added on Home as a bandleader does.
  await J.openTab(page, 'home', '#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add, #oot-home-logo .oot-logo-edit, #oot-band-logo');
  await page.waitForSelector('#oot-media .med-file-any', { state: 'attached' });
  await page.setInputFiles('#oot-media .med-file-any', path.join(FIX, 'alpha-logo-transparent.png'));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await J.openTab(page, 'cal', '#sc-cal .dc');
  assert.match(await page.getAttribute('#calendar-hero .oot-hero-logo', 'class'), /oot-band-logo-on/, 'the Calendar header shows the uploaded logo');

  // 1. No next gig or rehearsal yet: the key was on the logo here. Upright it is in the bottom right corner, the same
  //    spot as with the pills (CAL-KEY-CORNER, Jan 2); sideways top right.
  await eachSize(page, async (h, label, w) => {
    if (w < 600) assertCorner(h, label + ', no pills');
    assert.equal(h.pills.length, 0, label + ': no pills yet');
    assertClear(h, label + ', no pills');
  });
  await sameLogo(page, '.oot-hero-logo', 'logo, no pills');
  // …and on another month, with the return button showing.
  await J.toMonth(page, 1);
  await eachSize(page, async (h, label) => { assert.ok(h.today, label + ': the return button shows on another month'); assertClear(h, label + ', no pills, another month'); });
  await J.toMonth(page, 0);

  // 2. The key lists Holiday with the same flag the month marks a holiday with, and Birthday.
  const upright = await keyRows(page);
  assert.deepEqual(upright.map((r) => r.word), ['Gig', 'Rehearsal', 'Blackout', 'Custom', 'Personal', 'Bandmate busy', 'Holiday', 'Birthday']);
  const flagRow = upright.find((r) => r.word === 'Holiday');
  assert.match(flagRow.ico, /\bicon-usflag\b/, 'Holiday shows the US flag');
  assert.match(upright.find((r) => r.word === 'Birthday').ico, /\bicon-cake\b/, 'Birthday shows the cake');
  assert.ok(upright.every((r) => r.inView), 'upright: every row of the key shows');
  // The month's own holiday mark: the nearest month with a US federal holiday (all but March, April and August).
  let ahead = 0; while ([2, 3, 7].includes((new Date().getMonth() + ahead) % 12)) ahead++;
  await J.toMonth(page, ahead);
  const cellFlag = await page.evaluate(() => { const f = document.querySelector('#sc-cal .dc .icon-usflag'); return f ? getComputedStyle(f).backgroundImage.slice(0, 80) : ''; });
  assert.ok(cellFlag && cellFlag !== 'none', 'a holiday on the month shows the flag');
  assert.equal(flagRow.pic, cellFlag, 'the key\'s Holiday flag is the same picture as the month\'s');
  await J.toMonth(page, 0);
  // Held sideways the sheet was taller than the screen: Holiday and Birthday sat below its edge.
  await page.setViewportSize({ width: 800, height: 360 });
  await J.openTab(page, 'cal', '#sc-cal .dc');
  const sideways = await keyRows(page);
  assert.deepEqual(sideways.filter((r) => !r.inView).map((r) => r.word), [], 'sideways: every row of the key shows without scrolling');
  await page.setViewportSize(PHONE.viewport);

  // 3. A gig and a rehearsal ahead: the two pills show. Upright the key stays in the corner under them; sideways
  //    (one short band) just left of the pills.
  const gig = plus(9), reh = plus(4);
  await J.addGig(page, { months: monthsFrom(gig), day: gig.getDate(), name: 'Harbor Lights Night', venue: 'Pier Nine Hall' });
  await J.addRehearsal(page, { months: monthsFrom(reh), day: reh.getDate(), title: 'Rehearsal', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });
  await J.toMonth(page, 0);
  await eachSize(page, async (h, label, w) => {
    assert.equal(h.pills.length, 2, label + ': Next gig and Next rehearsal show');
    assertClear(h, label + ', pills');
    if (w < 600) assertCorner(h, label + ', pills');
    else assert.ok(h.key.x + h.key.width <= Math.min(...h.pills.map((p) => p.x)), label + ': the key is just left of the pills');
  });
  await sameLogo(page, '.oot-hero-logo', 'logo, with pills');
  await J.toMonth(page, 1);
  await eachSize(page, async (h, label, w) => { assertClear(h, label + ', pills, another month'); if (w < 600) assertCorner(h, label + ', pills, another month'); });
  await J.toMonth(page, 0);

  // Rehearsal proposals opens over the header's corner: its × is under nothing (the key's box lay over it, Jan 2).
  await page.setViewportSize(PHONE.viewport);
  await openProposalsMenu(page);
  const shut = page.locator('#proposals-list .r828-proposal-close-btn');
  await shut.waitFor({ state: 'visible' });
  await shut.click({ timeout: 5000 });
  await page.waitForSelector('#proposals-list', { state: 'hidden' });
  assert.ok((await keyRows(page)).length, 'and the key still opens');

  // 4. A bandmate joins: on her phone the key is clear of the band's logo too.
  const dana = await J.phone('CKS1-dana', [], null, PHONE);
  await J.join(dana, await J.inviteLink(page), 'Dana Whitlock', 'dana@lanterns.example.test', BAND);
  await J.openTab(dana.page, 'cal', '#sc-cal .dc');
  await dana.page.waitForFunction(() => /oot-band-logo-on/.test((document.querySelector('#calendar-hero .oot-hero-logo') || {}).className || ''), null, { timeout: 15000 });
  await eachSize(dana.page, async (h, label) => assertClear(h, 'Dana, ' + label));
  const danaRows = await keyRows(dana.page);
  assert.ok(danaRows.some((r) => r.word === 'Holiday') && danaRows.some((r) => r.word === 'Birthday'), 'Dana\'s key lists Holiday and Birthday');
});
