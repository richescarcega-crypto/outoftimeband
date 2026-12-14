// Browser tests: Calendar Option A — edit and move gigs and rehearsals (private band, Galaxy size).
// Local emulators, fictional band and events; everything through the screens.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - the phone's Back button is Playwright's page.goBack() (the same history step Android's Back takes);
//   - Firestore is read directly (rules off) only to check what was stored: the same record id, its date,
//     its linked setlist, gig details and agenda, the proposal link. Nothing is written that way.
//
// Screenshots: OOT_WRITE_CALEDIT_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/calendaredit/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openProposalsMenu, editFromCard, closeEditorDiscarding } from './journeys.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const GALAXY_CTX = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_CALEDIT_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'calendaredit') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-caledit-'));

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

/** A day a number of months from now: { months, day, key: 'YYYY-MM-DD' }. */
const at = (months, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(day); return { months, day, key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0'), d }; };
const pretty = (w) => w.d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' });
const nice = (w) => w.d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };

/** What the Calendar drawer shows: each card's type, title, times line, its buttons; the header. */
const drawer = (page) => page.evaluate(() => {
  const d = document.getElementById('cal-drawer');
  if (!d || getComputedStyle(d).display === 'none') return null;
  const txt = (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
  const on = document.querySelector('.sc.on');
  return {
    tab: on ? on.id.replace(/^sc-/, '') : '', month: CY * 12 + CM,
    head: txt(d.querySelector('.cal-drawer-title')), add: !!d.querySelector('.cal-drawer-head .cal-drawer-add-head'),
    bottomAdd: !!d.querySelector(':scope > .cal-drawer-add-btn:not(.cal-drawer-add-head)'),
    back: d.querySelector('.cal-drawer-back') ? d.querySelector('.cal-drawer-back').getAttribute('aria-label') : null,
    cards: Array.from(d.querySelectorAll('.cal-event-detail-card')).map((c) => ({
      id: c.getAttribute('data-event-id'), tag: txt(c.querySelector('.cal-ev-tag')), title: txt(c.querySelector('.cal-event-title')),
      times: txt(c.querySelector('.cal-event-meta')), edit: txt(c.querySelector('.cal-ev-edit')), kebab: !!c.querySelector('.cal-ev-kebab'),
      trash: !!c.querySelector('button[aria-label="Delete event"]'),
      pills: Array.from(c.querySelectorAll('.r633-gig-action-pill')).map(txt),
    })),
  };
});
async function openDay(page, w) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, w.months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + w.day + '$') }) }).first().click();
  await page.waitForTimeout(500);
}
async function menuItems(page, title) {
  const card = page.locator('#cal-drawer .cal-event-detail-card', { has: page.locator('.cal-event-title', { hasText: title }) });
  await card.locator('.cal-ev-kebab').click();
  await page.waitForSelector('.cal-ev-menu');
  // The event ⋮ is the standard sheet (CAL-EV-MENU-NAVY): each row's label, then its line under it.
  return page.$$eval('.cal-ev-menu .cal-ev-item', (els) => els.map((e) => [...e.querySelectorAll('.songs-sheet-btn-label, .songs-sheet-btn-sub')].map((x) => x.innerText.trim()).join(' ')));
}
const eventsOn = async (bandId) => Object.entries(await listDocs(testEnv, `bands/${bandId}/events`)).map(([id, e]) => Object.assign({ docId: id }, e));

let S = null;
async function band() {
  if (S) return S;
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rowan = await J.phone('CE-rowan', [], null, GALAXY_CTX);
  const dana = await J.phone('CE-dana', [], null, GALAXY_CTX);
  await J.startBand(rowan, 'Rowan', 'rowan@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rowan.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const bandId = await rowan.page.evaluate(() => _ootBandIdNow());
  S = { rowan, dana, bandId };
  return S;
}

test('CE1 a gig: Edit gig opens it filled in; Cancel leaves it untouched; moved across a month boundary from Home it keeps its record, setlist and details, leaves the old date, shows once on the new one, and Home updates (a bandmate’s too); Back returns to Home; Delete asks by name', async () => {
  const { rowan, dana, bandId } = await band();
  const page = rowan.page;
  const A = at(1, 28), B = at(2, 3);
  await J.addGig(page, { months: A.months, day: A.day, name: 'November Party', venue: 'Fictional Ballroom', loadin: '5:30', sc: '6:45', settime: '8' });
  // A linked setlist (Add setlist on the gig), then back.
  await openDay(page, A);
  await page.click('#cal-drawer .r633-setlist-pill');
  await page.waitForSelector('#app-prompt-ok', { state: 'visible' });
  await page.click('#app-prompt-ok');
  await page.waitForSelector('#sc-sets.on', { timeout: 15000 });
  const gig0 = (await eventsOn(bandId)).find((e) => e.title === 'November Party');
  const setlist0 = Object.values(await listDocs(testEnv, `bands/${bandId}/setlists`)).find((x) => String(x.linkedGigId) === String(gig0.docId));
  assert.ok(setlist0, 'the setlist is linked to the gig');

  // The day's details, as a bandleader sees them.
  await openDay(page, A);
  let D = await drawer(page);
  assert.ok(D.add && !D.bottomAdd, '+ Add event beside the date (not at the bottom)');
  assert.equal(D.cards.length, 1);
  assert.deepEqual([D.cards[0].tag, D.cards[0].title, D.cards[0].times, D.cards[0].edit, D.cards[0].kebab, D.cards[0].trash],
    ['GIG', 'November Party', 'Load-in 5:30 PM · Sound check 6:45 PM · Show 8:00 PM', '', true, false]);   // no Edit pill: it's in the card's ⋮
  assert.deepEqual((await menuItems(page, 'November Party')).map((t) => t.split(' — ')[0]).slice(0, 2), ['Edit gig', 'Share gig']);
  await page.click('#cal-ev-sheet .songs-sheet-x');   // its × closes it (a sheet, like every ⋮)
  assert.ok(D.cards[0].pills.some((p) => /^♫ ?View setlist$/.test(p)), 'View setlist once one exists: ' + D.cards[0].pills.join(' | '));
  assert.equal(await page.getAttribute('#cal-drawer .r633-setlist-pill', 'aria-label'), 'View setlist: November Party', 'its name is the button\'s accessible name');
  await shot(page, 'ce1-day-details-leader');

  // Edit gig: everything filled in. Cancel (×): nothing changes.
  await editFromCard(page);
  await page.waitForSelector('#gig-detail-modal.on #gd-name');
  const filled = await page.evaluate(() => ['gd-date', 'gd-name', 'gd-venue', 'gd-loadin', 'gd-sc', 'gd-settime'].map((id) => document.getElementById(id).value));
  assert.deepEqual(filled, [A.key, 'November Party', 'Fictional Ballroom', '5:30 PM', '6:45 PM', '8:00 PM'], 'the existing details, filled in');
  await shot(page, 'ce1-edit-gig-filled');
  await page.fill('#gd-date', B.key);
  assert.equal(await closeEditorDiscarding(page), true, 'an unsaved edit asks first: Discard changes');
  await page.waitForTimeout(800);
  assert.equal((await eventsOn(bandId)).find((e) => e.docId === gig0.docId).date, A.key, 'Cancel leaves it untouched');
  D = await drawer(page);
  assert.deepEqual(D.cards.map((c) => c.title), ['November Party'], 'still on its day');

  // From Home: the gold pill → the gig → ⋮ → ✎ Edit gig → move to next month's 3rd → Save.
  await J.openTab(page, 'home', '#oot-twin .oot-pill-gig');
  await page.click('#oot-twin .oot-pill-gig');
  await page.click('#oot-show .sv-kebab');
  await page.click('.cal-ev-menu .sv-m-edit');
  await page.waitForSelector('#gig-detail-modal.on #gd-date');
  await page.fill('#gd-date', B.key);
  await page.click('#gig-detail-modal #r366-gig-save');
  // Save shows the review first: the date change, Dana ticked, the linked setlist. Saved quietly here (GF1 tells the band).
  await page.waitForSelector('#oot-edit-review .er-quiet');
  assert.match(await page.innerText('#oot-edit-review'), /Date: /);
  await page.click('#oot-edit-review .er-quiet');
  await waitForToast(page, (t) => /^Moved to /.test(t.text));
  await page.waitForTimeout(800);
  // Saved from the show: the show stays open, on its new date.
  assert.match(await page.innerText('#oot-show .sv-date'), new RegExp('^' + nice(B)));
  await shot(page, 'ce1-moved-details');
  // Same record, setlist and details.
  const all = await eventsOn(bandId);
  const moved = all.filter((e) => e.title === 'November Party');
  assert.equal(moved.length, 1, 'one gig');
  assert.deepEqual([moved[0].docId, moved[0].date], [gig0.docId, B.key], 'the same record, on the new date');
  const det = (await listDocs(testEnv, `bands/${bandId}/gigdetails`))[gig0.docId];
  assert.deepEqual([det.venue, det.loadin, det.sc, det.settime], ['Fictional Ballroom', '5:30 PM', '6:45 PM', '8:00 PM'], 'details kept');
  // Still linked; a setlist named for the old date is renamed for the new one (GF-3).
  const sl1 = Object.values(await listDocs(testEnv, `bands/${bandId}/setlists`)).filter((x) => String(x.linkedGigId) === String(gig0.docId));
  assert.equal(sl1.length, 1, 'setlist still linked');
  const newTag = ' · ' + B.d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  assert.ok(/ · /.test(setlist0.name) ? sl1[0].name.endsWith(newTag) : sl1[0].name === setlist0.name, 'setlist name follows the date: ' + setlist0.name + ' → ' + sl1[0].name);
  // Back → Home, which now counts down to the new date; Dana's Home (open all along) too.
  await phoneBack(page);
  assert.equal(await page.evaluate(() => document.querySelector('.sc.on').id), 'sc-home', 'one Back: Home');
  await page.waitForFunction((p) => ((document.querySelector('#oot-twin .oot-pill-gig') || {}).innerText || '').includes(p), nice(B), { timeout: 10000 });
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.waitForFunction((p) => ((document.querySelector('#oot-twin .oot-pill-gig') || {}).innerText || '').includes(p), nice(B), { timeout: 15000 });
  // The old date is empty; the new date shows it once.
  await openDay(page, A);
  D = await drawer(page);
  assert.ok(!D || !D.cards.some((c) => c.title === 'November Party'), 'gone from the old date');
  await page.locator('#evm.on [onclick="clM(\'evm\')"]').first().click().catch(() => {});
  await openDay(page, B);
  D = await drawer(page);
  assert.equal(D.cards.filter((c) => c.title === 'November Party').length, 1, 'once on the new date');
  assert.ok(D.cards[0].pills.some((p) => /^♫ ?View setlist$/.test(p)), 'its setlist shows with it');
  assert.equal(await page.getAttribute('#cal-drawer .r633-setlist-pill', 'aria-label'), 'View setlist: November Party');

  // Delete is in its ⋮, and asks by name and date; Keep it changes nothing.
  const items = await menuItems(page, 'November Party');
  assert.deepEqual(items, ['Edit gig', 'Share gig', 'Send a gig change…', 'Cancel gig… Stays on the calendar as canceled; tells the band', 'Delete gig… Removes the record (no notice)']);
  await shot(page, 'ce1-gig-menu-leader');
  await page.click('.cal-ev-menu .cal-ev-delete');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  const confirmText = await page.innerText('#app-confirm-card');
  assert.match(confirmText, /Delete November Party\?/);
  assert.match(confirmText, new RegExp(B.d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' }).replace(' ', '\\s+') + '.*Fictional Ballroom', 's'));
  assert.match(confirmText, /Keep it[\s\S]*Delete|Delete[\s\S]*Keep it/);
  await shot(page, 'ce1-delete-asks-by-name');
  await page.click('#app-confirm-cancel');
  await page.waitForTimeout(500);
  assert.equal((await eventsOn(bandId)).filter((e) => e.title === 'November Party').length, 1, 'Keep it: still there');

  // Dana (a musician) on the same day: no Edit, no Delete; ⋮ only shares; View setlist, View flyer, no Make flyer.
  await openDay(dana.page, B);
  const M = await drawer(dana.page);
  assert.deepEqual([M.cards[0].edit, M.cards[0].trash], ['', false], 'no Edit or Delete for a musician');
  // A musician: View setlist, and View flyer when the band has saved one (never Make or Update flyer).
  assert.ok(M.cards[0].pills.some((p) => /^♫ ?View setlist$/.test(p)) && M.cards[0].pills.every((p) => /^♫ ?View setlist$|^View flyer$/.test(p)), 'View setlist (and View flyer) only: ' + M.cards[0].pills.join(' | '));
  assert.deepEqual(await menuItems(dana.page, 'November Party'), ['Share gig']);
  await shot(dana.page, 'ce1-musician-view');
  await phoneBack(dana.page);   // closes the menu
});

test('CE2 rehearsals: a directly booked one, edited and moved (filled in, agenda kept); one a musician proposed and confirmed herself, moved by the leader and still tied to its proposal; the musician still marks herself unavailable and proposes, and can’t book or edit directly', async () => {
  const { rowan, dana, bandId } = await band();
  const page = rowan.page;
  const C = at(1, 10), Dd = at(1, 12), E = at(1, 15), F = at(1, 18), U = at(1, 20);
  // Directly booked by the leader.
  await J.addRehearsal(page, { months: C.months, day: C.day, title: 'Run-through', loc: 'Garage', start: '7', end: '9' });
  const reh0 = (await eventsOn(bandId)).find((e) => e.title === 'Run-through');
  await openDay(page, C);
  let D = await drawer(page);
  assert.deepEqual([D.cards[0].tag, D.cards[0].edit], ['REHEARSAL', ''], 'Edit rehearsal is in the card\'s ⋮ (no pill)');
  await editFromCard(page);
  await page.waitForSelector('#gig-detail-modal.on #rh-date');
  const filled = await page.evaluate(() => ['rh-date', 'rh-title', 'rh-loc', 'rh-start', 'rh-end'].map((id) => document.getElementById(id).value));
  assert.deepEqual(filled, [C.key, 'Run-through', 'Garage', '7:00 PM', '9:00 PM'], 'the rehearsal, filled in');
  await page.fill('#rh-date', Dd.key);
  await page.click('#gig-detail-modal #gd-body .oot-rh-save');
  await waitForToast(page, (t) => /^Moved to /.test(t.text));
  // A moved rehearsal offers a line in band chat, naming the old and new day.
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /Tell the band\?[\s\S]*📌 Rehearsal moved — Run-through: /);
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text === 'Posted in band chat');
  await page.waitForTimeout(800);
  D = await drawer(page);
  assert.deepEqual(D.cards.map((c) => c.title), ['Run-through'], 'on its new date');
  let all = await eventsOn(bandId);
  assert.deepEqual(all.filter((e) => e.title === 'Run-through').map((e) => [e.docId, e.date]), [[reh0.docId, Dd.key]], 'same record, moved');
  assert.ok((await listDocs(testEnv, `bands/${bandId}/agendas`))[reh0.docId], 'its agenda is kept');
  await openDay(page, C);
  D = await drawer(page);
  assert.ok(!D || !D.cards.length, 'gone from the old date');
  await page.locator('#evm.on [onclick="clM(\'evm\')"]').first().click().catch(() => {});
  // Home's rehearsal reminder follows it.
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.waitForFunction(() => /Run-through/.test((document.querySelector('#oot-twin .oot-pill-reh') || {}).innerText || ''), null, { timeout: 10000 });
  const dayName = Dd.d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  assert.ok((await page.innerText('#oot-twin .oot-pill-reh')).includes(dayName), 'Home’s blue pill shows the new date (' + dayName + ')');

  // Dana: an empty day offers Propose rehearsal and Blackout — no Gig or Rehearsal booking.
  await openDay(dana.page, E);
  await dana.page.waitForSelector('#evm.on #eex button');
  const choices = await dana.page.$$eval('#eex button', (b) => b.map((x) => (x.querySelector('.evt-pick-l') || x).innerText.trim()));
  assert.ok(choices.some((c) => /propose rehearsal/i.test(c)) && choices.some((c) => /^blackout$/i.test(c)), 'propose and Blackout (the app names unavailable days Blackout, 8e7dae0): ' + choices.join(' | '));
  assert.ok(!choices.some((c) => /^gig$/i.test(c)) && !choices.some((c) => /^rehearsal$/i.test(c)), 'no direct booking for a musician');
  await shot(dana.page, 'ce2-musician-chooser');
  // She proposes this date, then confirms her own proposal (that books it, under the new rules too).
  await dana.page.locator('#eex button', { hasText: 'PROPOSE REHEARSAL' }).click();
  await dana.page.waitForSelector('#reh-sheet .reh-field-title');
  assert.equal(await dana.page.inputValue('#reh-sheet .reh-date-row >> nth=0 >> .reh-date'), E.key, 'the proposal starts on the day she tapped');
  await dana.page.fill('#reh-sheet .reh-field-title', 'Harmony Session');
  await dana.page.fill('#reh-sheet .reh-field-location', 'Studio B');
  await dana.page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(dana.page, (t) => t.text.includes('Proposal posted'));
  const [pid] = Object.keys(await listDocs(testEnv, `bands/${bandId}/proposals`));
  await J.openTab(dana.page, 'cal', '#sc-cal .dc');
  const openList = await dana.page.evaluate(() => { const el = document.getElementById('proposals-list'); return !!el && el.style.display === 'block'; });
  if (!openList) await openProposalsMenu(dana.page);
  await dana.page.waitForSelector(`#proposals-list .reh-card[data-proposal-id="${pid}"] [data-reh-action="confirm"]`, { timeout: 15000 });
  await dana.page.locator(`#proposals-list .reh-card[data-proposal-id="${pid}"] [data-reh-action="confirm"]`).click();
  await dana.page.waitForSelector('#reh-sheet .reh-confirm-option');
  await dana.page.locator('#reh-sheet .reh-confirm-option').first().click();
  await dana.page.waitForSelector('#app-confirm', { state: 'visible' });
  await dana.page.click('#app-confirm-ok');
  await waitForToast(dana.page, (t) => t.text.includes('Rehearsal confirmed'));
  all = await eventsOn(bandId);
  const conf = all.find((e) => e.docId === 'reh-' + pid);
  assert.ok(conf && conf.date === E.key && conf.proposalId === pid, 'the musician’s confirmation booked it');

  // The leader moves it: filled in, same record, still tied to its proposal (⋮ cancels, not deletes).
  await openDay(page, E);
  D = await drawer(page);
  assert.deepEqual(D.cards.map((c) => [c.title, c.edit]), [['Harmony Session', '']]);
  await editFromCard(page);
  await page.waitForSelector('#gig-detail-modal.on #rh-date');
  assert.deepEqual(await page.evaluate(() => ['rh-date', 'rh-title', 'rh-loc'].map((id) => document.getElementById(id).value)), [E.key, 'Harmony Session', 'Studio B']);
  await page.fill('#rh-date', F.key);
  await page.click('#gig-detail-modal #gd-body .oot-rh-save');
  await waitForToast(page, (t) => /^Moved to /.test(t.text));
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await page.click('#app-confirm-cancel');
  await page.waitForTimeout(800);
  all = await eventsOn(bandId);
  const movedConf = all.filter((e) => e.title === 'Harmony Session');
  assert.deepEqual(movedConf.map((e) => [e.docId, e.date, e.proposalId]), [['reh-' + pid, F.key, pid]], 'same record, new date, still from its proposal');
  assert.equal((await listDocs(testEnv, `bands/${bandId}/proposals`))[pid].confirmedEventId, 'reh-' + pid);
  D = await drawer(page);
  assert.deepEqual(D.cards.map((c) => c.title), ['Harmony Session']);
  const items = await menuItems(page, 'Harmony Session');
  assert.deepEqual(items, ['Edit rehearsal', 'Share rehearsal', 'Cancel rehearsal… Stays on the calendar as canceled; tells the band'], 'a rehearsal from a proposal is canceled, not deleted; Edit and Share in the same ⋮');
  await shot(page, 'ce2-confirmed-rehearsal-moved-menu');
  await phoneBack(page);
  await openDay(page, E);
  D = await drawer(page);
  assert.ok(!D || !D.cards.length, 'gone from its old date');
  await page.locator('#evm.on [onclick="clM(\'evm\')"]').first().click().catch(() => {});

  // Dana still marks herself unavailable.
  // She closes the proposals list with the phone's Back (one level), back to the month.
  await phoneBack(dana.page);
  assert.equal(await dana.page.evaluate(() => { const el = document.getElementById('proposals-list'); return !!el && el.style.display === 'block'; }), false, 'Back closes the proposals list');
  await openDay(dana.page, U);
  await dana.page.locator('#eex button', { hasText: 'Blackout' }).click();   // the app names an unavailable day Blackout (8e7dae0)
  await dana.page.waitForSelector('#gd-body[data-av-editor] .av-save');
  await dana.page.click('#gd-body .av-save');
  await waitForToast(dana.page, (t) => /marked unavailable/.test(t.text));
  assert.ok((await eventsOn(bandId)).some((e) => e.type === 'blackout' && e.date === U.key), 'her own unavailability is saved');
});
