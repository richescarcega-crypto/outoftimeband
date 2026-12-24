// Browser story ET1 (Rich, Dec 9: EVT-TYPES-NAMES, EVT-TYPES-ICONS, EVT-FILTER-ALL, EVT-PERSONAL-PRIVATE).
// A bandleader books one of each event type through "What kind of event?" (+ Event in Agenda, or a date in Month,
// which opens the same picker): Gig, Rehearsal, Blackout, Custom and Personal. Every place that names a
// type — the calendar key, the picker, Agenda's type chips and the Agenda filter — shows the same word and the same
// drawing (one SVG <symbol> per type, compared by its id). Filtering by each type shows only that type. A bandmate,
// on her own phone, sees the gig, the rehearsal, the important date and the leader's unavailable day, and only
// "Rich · Busy" (a silver Busy row) for his personal appointment: never its title or note, anywhere.
// Galaxy width with Chrome's bar (412 × 770), dark; light-mode pictures from a second phone signed in as Rich.
// Local emulators, a fictional band, fictional people.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - light mode is set through the app's saved preference (localStorage darkMode=0) before the page loads;
//   - the privacy sweep reads the bandmate's in-memory events and calendar export through page.evaluate (what a
//     modified app could hold), as PV1 does. Nothing is seeded: every event is made through the app's sheets.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, agendaFilter, agendaFilterState } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_EVENT_TYPES_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-evtypes-'));
const TYPES = [['gig', 'Gig'], ['rehearsal', 'Rehearsal'], ['blackout', 'Blackout'], ['custom', 'Custom'], ['personal', 'Personal']];
const SECRET = /Vet visit \(fictional\)|Bring Biscuit's chart/;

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

const shot = async (page, name) => { await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }); await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
async function agenda(page) {
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  if (await page.locator('#cal-viewseg button[data-v="agenda"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.waitForSelector('#cal-agenda .ag-list');
}
async function month(page) {
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="month"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="month"]');
  await page.waitForSelector('#sc-cal .dc', { state: 'visible' });
}
const cell = (page, d) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first();
/** Month → tap the date: an empty date opens "What kind of event?" straight away; a busy one opens its day, then + Add event. */
async function pickerFor(page, d) {
  await month(page);
  await J.toMonth(page, monthsFrom(d));
  await cell(page, d).click();
  await page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
  if (!(await page.locator('#evm.on').count())) { await page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await page.waitForSelector('#evm.on'); }
}
const kinds = (page) => page.$$eval('#cal-agenda .ag-row', (rs) => [...new Set(rs.map((r) => (r.className.match(/ag-k-(\w+)/) || [])[1]))].sort());
/** [symbol id, visible name] for each type, as each place draws it. */
const keyMarks = (page) => page.$$eval('#cal-legend-panel .cal-legend-item[data-evt]', (e) => e.map((x) => [x.getAttribute('data-evt'), x.querySelector('use').getAttribute('href'), x.textContent.trim()]));
const pickerMarks = (page) => page.$$eval('#evm button[data-type]', (e) => e.map((x) => [x.getAttribute('data-type'), (x.querySelector('svg use') || { getAttribute: () => null }).getAttribute('href'), x.querySelector('.evt-pick-l').textContent.trim()]));
const filterMarks = (page) => page.$$eval('#ag-filter-sheet .agf-row', (e) => e.map((x) => [x.querySelector('.agf-cb').getAttribute('data-k'), (x.querySelector('.agf-ico use') || { getAttribute: () => null }).getAttribute('href'), x.querySelector('.agf-name').textContent.trim()]));
/** The filter lists the five types, then bandmates' busy time (BUSY-MARK-3: its own silver person, not a type symbol). */
const filterMarksOk = async (page, msg) => { const fm = await filterMarks(page); assert.deepEqual(fm.slice(0, 5), expected(), msg); assert.deepEqual(fm.slice(5), [['busy', null, 'Busy']], msg + ': then Busy'); };
const agendaMarks = (page) => page.$$eval('#cal-agenda .ag-row', (rs) => {
  const seen = {};
  rs.forEach((r) => { const k = (r.className.match(/ag-k-(\w+)/) || [])[1]; const c = r.querySelector('.ag-type'); if (k && !seen[k]) seen[k] = [k, c.querySelector('use').getAttribute('href'), c.querySelector('.oot-evt-name').textContent.trim(), c.classList.contains('oot-evt-chip')]; });
  return Object.values(seen).sort((a, b) => a[0].localeCompare(b[0]));
});
const expected = (extra) => TYPES.map(([k, n]) => [k, '#oot-evt-' + k, n].concat(extra || []));
const sorted = (a) => [...a].sort((x, y) => x[0].localeCompare(y[0]));

test('ET1 one name and one icon per event type in the key, + Event, Agenda and the filter; filtering by each type; personal events stay private on a bandmate’s phone', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('ET1-rich', [], null, CTX);
  const dana = await J.phone('ET1-dana', [], null, CTX);
  const page = rich.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', BAND);
  const D = { gig: plus(3), rehearsal: plus(4), blackout: plus(5), custom: plus(6), personal: plus(7) };

  // 1. Agenda → + Event: "What kind of event?" lists every type a leader can add, each with its one icon and name.
  await agenda(page);
  await page.click('#cal-agenda .ag-add');
  await page.waitForSelector('#evm.on button[data-type]');
  // GIG-OFFER (Dec 24): a leader's picker also offers Gig offer, drawn with the calendar's own gold "?" mark (not an
  // event type: an offer isn't booked yet, so it has no type symbol).
  assert.deepEqual(sorted(await pickerMarks(page)), sorted([...expected(), ['gigoffer', null, 'Gig offer']]), 'the picker: one icon and one name per type, then Gig offer');
  assert.equal(await page.$eval('#evm button[data-type="gigoffer"] .gof-pip', (e) => e.textContent.trim()), '?', 'Gig offer: the calendar\'s gold "?"');
  await shot(page, 'et1-picker-dark');
  await page.locator('#evm.on [onclick="clM(\'evm\')"]').first().click();

  // 2. One of each, through the picker.
  await pickerFor(page, D.gig);
  await page.click('#evm button[data-type="gig"]');
  await page.waitForSelector('#gd-name');
  await page.fill('#gd-name', 'Harbor Lights Night'); await page.fill('#gd-venue', 'Pier Street Hall');
  await page.fill('#gd-settime', '8:00 PM'); await page.locator('#gd-settime').blur();
  await page.click('#gig-detail-modal #gd-body button.sb');
  await page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });

  await pickerFor(page, D.rehearsal);
  await page.click('#evm button[data-type="rehearsal"]');
  await page.waitForSelector('#rh-title');
  await page.fill('#rh-title', 'Run-through'); await page.fill('#rh-loc', 'Garage');
  await page.fill('#rh-start', '7:00 PM'); await page.locator('#rh-start').blur();
  await page.fill('#rh-end', '9:00 PM'); await page.locator('#rh-end').blur();
  await page.click('#gig-detail-modal #gd-body button.r460-rehearsal-save');
  await page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });

  await pickerFor(page, D.blackout);
  await page.click('#evm button[data-type="blackout"]');
  await page.waitForSelector('#gd-body[data-av-editor] .av-save');
  await page.fill('#gd-body .av-note', 'Out of town');
  await page.click('#gd-body .av-save');
  await waitForToast(page, (t) => /unavailable/i.test(t.text));

  await pickerFor(page, D.custom);
  await page.click('#evm button[data-type="custom"]');
  await page.waitForSelector('#idate-modal.on #idate-name');
  await page.fill('#idate-name', 'Band photo shoot');
  await page.waitForFunction((d) => document.getElementById('idate-date').value === d, ymd(D.custom));
  await page.click('#idate-save-btn');
  await page.waitForFunction(() => !document.getElementById('idate-modal').classList.contains('on'), null, { timeout: 10000 });

  await pickerFor(page, D.personal);
  await page.click('#evm button[data-type="personal"]');
  await page.waitForSelector('#oot-personal .ps-save');
  assert.equal(await page.locator('#oot-personal .onb-brand use').getAttribute('href'), '#oot-evt-personal', 'the Personal sheet wears the same icon');
  await page.fill('#oot-personal .ps-title', 'Vet visit (fictional)');
  await page.fill('#oot-personal .ps-start', '10:00 AM'); await page.fill('#oot-personal .ps-end', '11:00 AM');
  await page.fill('#oot-personal .ps-note', "Bring Biscuit's chart");
  // Sharing busy time starts on (BUSY-MARK-2); Rich keeps it private for now: he unticks the band.
  for (const box of await page.$$('#oot-personal .ps-band:checked')) await box.uncheck();
  await page.click('#oot-personal .ps-save');
  await waitForToast(page, (t) => t.text === 'Saved — only you see it');

  // 3. Agenda: every event carries its type chip — the same icon and name as the picker; the key matches too.
  await agenda(page);
  await page.waitForFunction(() => document.querySelectorAll('#cal-agenda .ag-row').length >= 5, null, { timeout: 10000 });
  assert.deepEqual(await kinds(page), ['blackout', 'custom', 'gig', 'personal', 'rehearsal']);
  assert.deepEqual(await agendaMarks(page), sorted(expected([true])), 'Agenda: a chip with icon + name for every type');
  // The day strips lead with the same icon (gig and rehearsal days).
  assert.equal(await page.locator(`#cal-agenda .ag-day[data-date="${ymd(D.gig)}"] .ag-dhead use`).getAttribute('href'), '#oot-evt-gig');
  assert.equal(await page.locator(`#cal-agenda .ag-day[data-date="${ymd(D.rehearsal)}"] .ag-dhead use`).getAttribute('href'), '#oot-evt-rehearsal');
  await shot(page, 'et1-agenda-dark');
  await page.click('#calendar-hero-menu-btn');
  await page.waitForSelector('#cal-legend-panel.cal-legend-open');
  assert.deepEqual(await keyMarks(page), expected(), 'the calendar key');
  await shot(page, 'et1-key-dark');
  await page.click('#cal-key-sheet .songs-sheet-x');   // the key is a standard sheet (MENU-CONSISTENCY): its × closes it

  // 4. The filter lists every type with the same icon and name; each one alone shows only that type.
  await page.click('#cal-agenda .ag-filter');
  await page.waitForSelector('#ag-filter-sheet .agf-cb');
  await filterMarksOk(page, 'the filter panel');
  await shot(page, 'et1-filter-dark');
  await page.click('#ag-filter-sheet .agf-close');
  for (const [k] of TYPES) {
    await agendaFilter(page, [k]);
    assert.deepEqual(await kinds(page), [k], 'filtered to ' + k);
    assert.equal((await agendaFilterState(page)).active, true);
  }
  await agendaFilter(page, []);
  assert.deepEqual(await kinds(page), ['blackout', 'custom', 'gig', 'personal', 'rehearsal'], 'Show all types brings everything back');

  // Month: the same symbols on the dates, and in the day's details.
  await month(page);
  await J.toMonth(page, monthsFrom(D.gig));
  assert.equal(await cell(page, D.gig).locator('.cal-marker use').first().getAttribute('href'), '#oot-evt-gig', 'Month: the gig');
  if (D.personal.getMonth() === D.gig.getMonth()) {
    assert.equal(await cell(page, D.personal).locator('.cal-pip-personal use').getAttribute('href'), '#oot-evt-personal', 'Month: my personal event');
    await cell(page, D.personal).click();
    await page.waitForSelector('#cal-drawer .cal-event-detail-card');
    assert.equal(await page.locator('#cal-drawer .cal-event-title use').first().getAttribute('href'), '#oot-evt-personal', 'day details: the same icon');
    assert.match(await page.innerText('#cal-drawer .cal-event-title'), /Vet visit \(fictional\)\s+Personal/);
    await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  }

  // 5. Rich shares only that he's busy with the band (his choice), then Dana looks on her own phone.
  await agenda(page);
  await page.locator('#cal-agenda .ag-row', { hasText: 'Vet visit' }).click();
  await page.waitForSelector('#oot-personal .ps-save');
  await page.locator('#oot-personal .ps-band').first().check();
  await page.click('#oot-personal .ps-save');
  await waitForToast(page, (t) => /sees only that you're busy/.test(t.text));
  assert.match(await page.locator('#cal-agenda .ag-row.ag-k-personal').innerText(), /Vet visit \(fictional\)\s+Busy shared\s+Personal/);

  await dana.page.reload(); await J.homeShows(dana.page, BAND);
  await agenda(dana.page);
  await dana.page.waitForFunction(() => document.querySelectorAll('#cal-agenda .ag-row').length >= 5, null, { timeout: 10000 }).catch(() => {});
  const danaRows = await dana.page.$$eval('#cal-agenda .ag-row', (r) => r.map((x) => [(x.className.match(/ag-k-(\w+)/) || [])[1], x.innerText.replace(/\s+/g, ' ').trim()]));
  assert.deepEqual(danaRows.map((r) => r[0]), ['gig', 'rehearsal', 'blackout', 'custom', 'busy'], 'Dana: the band’s gig, rehearsal, Rich’s unavailable day, the important date, and Rich busy');
  assert.match(danaRows[4][1], /Rich Busy$/, 'only busy: his name and a silver Busy chip (BUSY-MARK)');
  assert.ok(!danaRows.some((r) => SECRET.test(r[1])), 'no title or note');
  await shot(dana.page, 'et1-dana-agenda-dark');
  // Her filter: Personal shows only her own (none) — never Rich's.
  await agendaFilter(dana.page, ['personal']);
  assert.deepEqual(await kinds(dana.page), []);
  await agendaFilter(dana.page, []);
  // Month and the day: no personal marker, no title; the day shows Rich busy only.
  await month(dana.page);
  await J.toMonth(dana.page, monthsFrom(D.personal));
  assert.equal(await cell(dana.page, D.personal).locator('.cal-pip-personal').count(), 0, 'no personal marker on Dana’s Month');
  // Everything Dana's phone shows or holds: screens, events in memory, the calendar file export.
  const leak = await dana.page.evaluate(() => document.body.innerText + JSON.stringify(window.events || []) + (typeof _genICSEvents === 'function' ? _genICSEvents() : ''));
  assert.doesNotMatch(leak, SECRET, 'no trace of Rich’s personal event on Dana’s phone');
  // Home too.
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  assert.doesNotMatch(await dana.page.innerText('body'), SECRET);
  // What the band holds is only the interval.
  const bandId = Object.keys(await listDocs(testEnv, 'bands'))[0];
  assert.deepEqual(Object.values(await listDocs(testEnv, `bands/${bandId}/busy`)).map((b) => Object.keys(b).sort()), [['date', 'end', 'memberId', 'start', 'updatedAt']]);
  assert.ok(!JSON.stringify(await listDocs(testEnv, `bands/${bandId}/events`)).match(SECRET), 'nothing personal among the band’s events');

  // 6. Light mode (Rich on a second phone with light mode chosen): the same pictures.
  const light = await J.phone('ET1-rich-light', [], () => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} }, CTX);
  const lp = light.page;
  await lp.goto(J.appUrl());
  await J.waitOnb(lp, 'welcome');
  await lp.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(lp, 'sign-in');
  await lp.fill('#oot-onboard .onb-email', 'rich@example.test');
  await lp.fill('#oot-onboard .onb-password', 'band-pass-123');
  await lp.click('#oot-onboard .onb-submit');
  await J.homeShows(lp, BAND);
  assert.equal(await lp.evaluate(() => document.body.classList.contains('light')), true, 'light mode');
  await agenda(lp);
  await lp.waitForFunction(() => document.querySelectorAll('#cal-agenda .ag-row.ag-k-personal').length === 1, null, { timeout: 10000 });
  assert.deepEqual(await agendaMarks(lp), sorted(expected([true])));
  // Light chips are the darker twins (readable on white).
  assert.equal(await lp.$eval('#cal-agenda .ag-row.ag-k-gig .ag-type svg', (s) => getComputedStyle(s).color), 'rgb(138, 98, 0)');
  await shot(lp, 'et1-agenda-light');
  await lp.click('#calendar-hero-menu-btn');
  await lp.waitForSelector('#cal-legend-panel.cal-legend-open');
  assert.deepEqual(await keyMarks(lp), expected());
  await shot(lp, 'et1-key-light');
  await lp.click('#cal-key-sheet .songs-sheet-x');
  await lp.click('#cal-agenda .ag-filter');
  await lp.waitForSelector('#ag-filter-sheet .agf-cb');
  await filterMarksOk(lp, 'the filter panel, light');
  await shot(lp, 'et1-filter-light');
  await lp.click('#ag-filter-sheet .agf-close');
  await lp.click('#cal-agenda .ag-add');
  await lp.waitForSelector('#evm.on button[data-type]');
  assert.deepEqual(sorted(await pickerMarks(lp)), sorted([...expected(), ['gigoffer', null, 'Gig offer']]));
  await shot(lp, 'et1-picker-light');
  for (const s of [rich, dana, light]) await s.ctx.close();
});
