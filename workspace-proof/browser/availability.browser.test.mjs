// Browser tests: private-band availability through the real screens (local emulators,
// fictional bands ALPHA Crew (4 members) and BRAVO Unit (4 members); Dana is in both;
// entries reuse the same record id in both bands and in the shared r968 list).
//
// Covers: Dana marks an evening unavailable in ALPHA (not BRAVO); ALPHA's leader sees it
// beside the right date with her vote shown separately; an owner corrects it on her
// behalf (recorded) and the conflict clears; date and time boundaries; a plain member
// can't change someone else's entry; an admin demoted mid-edit can't save; switching
// bands with the editor open; zero shared `availability` access; r968 legacy.
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openProposalsMenu } from './journeys.mjs';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, createUser,
  seed, readDoc, waitForDoc, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, newMusicianPage, waitForToast, isSuccess, isError, shot, assertCleanRun,
  startWatchedPage, forbiddenSeen, openApp
} from './app-page.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const REH = require('../../js/oot-rehearsal.js');
const AV = require('../../js/oot-availability.js');

let testEnv, server, browser;
const ALPHA = 'alpha-crew';
const BRAVO = 'bravo-unit';
const SAME_ID = '1700000000001';
const H = 3600 * 1000;
const ROSTER = {
  [ALPHA]: [['a1', 'Avery Alpha'], ['a2', 'Blake Alpha'], ['a3', 'Dana Both'], ['a4', 'Casey Alpha']],
  [BRAVO]: [['b1', 'Emery Bravo'], ['b2', 'Finley Bravo'], ['b3', 'Gray Bravo'], ['b4', 'Dana Both']]
};
const USERS = {
  avery: { email: 'a1@alpha.example.test', m: [[ALPHA, 'a1', 'owner']] },
  blake: { email: 'a2@alpha.example.test', m: [[ALPHA, 'a2', 'member']] },
  casey: { email: 'a4@alpha.example.test', m: [[ALPHA, 'a4', 'admin']] },
  emery: { email: 'b1@bravo.example.test', m: [[BRAVO, 'b1', 'owner']] },
  gray: { email: 'b3@bravo.example.test', m: [[BRAVO, 'b3', 'member']] },
  dana: { email: 'dana@example.test', m: [[ALPHA, 'a3', 'member'], [BRAVO, 'b4', 'member']] }
};
const SHARED = ['SHARED-DECOY'];
const OOT_ROSTER = ['Jim Loughrie', 'Amy Eisenberg', 'Rich Escarcega', 'Ed Escarcega', 'Rachel Cervantes', 'Zach Dennert'];
const A_MARKS = ['ALPHA Garage Session'];
const B_MARKS = ['BRAVO Horn Sectional'];

function dayKey(offsetDays) {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const D4 = dayKey(4), D5 = dayKey(5), D3 = dayKey(3);
const ids = (band) => ROSTER[band].map((r) => r[0]);

function proposal(band, by, title, options, votes = {}) {
  let p = REH.newProposal({ id: SAME_ID, by, now: Date.now() - H, title, location: '', options, expectedResponderIds: ids(band) });
  for (const [mid, a] of Object.entries(votes)) p = Object.assign(p, REH.votePatch(p, mid, a, Date.now() - H + 1).patch);
  return p;
}
/** An entry exactly as the app saves it. */
function entry(band, id, who, by, date, extra = {}) {
  const name = ROSTER[band].find((r) => r[0] === who)[1];
  return AV.buildEntries(Object.assign({ ids: [id], dates: [date], scope: 'member', member: { id: who, name }, me: by, now: Date.now() - H }, extra))[0];
}

async function resetData(extra = []) {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
  const w = [
    [`bands/${ALPHA}`, { bandId: ALPHA, name: 'ALPHA Crew', ownerUid: 'x' }],
    [`bands/${BRAVO}`, { bandId: BRAVO, name: 'BRAVO Unit', ownerUid: 'x' }],
    // r968 shared decoy: same id, Dana-like name, on the same evening.
    [`availability/${SAME_ID}`, { id: Number(SAME_ID), who: 2, name: 'SHARED-DECOY Dana', startDate: D4, endDate: D4, note: 'SHARED-DECOY' }]
  ];
  const prof = {};
  for (const u of Object.values(USERS)) {
    u.uid = await createUser(u.email);
    for (const [band, memberId, role] of u.m) {
      const name = ROSTER[band].find((r) => r[0] === memberId)[1];
      w.push([`bands/${band}/memberships/${u.uid}`, { uid: u.uid, memberId, role, status: 'active', displayName: name }]);
      prof[band + '/' + memberId] = { uid: u.uid, role };
    }
  }
  for (const [band, list] of Object.entries(ROSTER)) {
    list.forEach(([id, name], i) => w.push([`bands/${band}/members/${id}`, Object.assign({ name, inst: '', color: '#4a9eff', status: 'active', order: i, role: 'member' }, prof[band + '/' + id] || {})]));
  }
  await seed(testEnv, [...w, ...extra]);
}
const q = (band, user) => `setlists=band&band=${band}&as=${user.email}`;
async function musician(label, band, user) {
  const s = await startWatchedPage(label, [...SHARED, ...OOT_ROSTER, ...(band === ALPHA ? B_MARKS : A_MARKS)], server.origin);
  await openApp(s.page, q(band, user), server.origin);
  await s.page.waitForFunction(() => _ootRehStore().status() !== 'loading' && members.length > 0, null, { timeout: 15000 });
  return s;
}
/** Calendar → a day → "+ add" chooser → Blackout (the real chooser buttons). */
async function openUnavailableFor(page, date) {
  await page.click('#tb-cal');
  await page.waitForTimeout(300);
  await page.evaluate((d) => { CY = Number(d.slice(0, 4)); CM = Number(d.slice(5, 7)) - 1; rCal(); openNewEventModal(Number(d.slice(8, 10))); }, date);
  await page.locator('#eex button', { hasText: 'Blackout' }).click();
  await page.waitForSelector('#gd-body[data-av-editor] .av-save');
}
/** Rehearsal proposals covers the tabs (CAL-PROPS-BACKDROP): a person closes it, here with a tap beside it, before going on. */
async function closeProposals(page) {
  const open = () => page.evaluate(() => (document.getElementById('proposals-list') || { style: {} }).style.display === 'block');
  if (!(await open())) return;
  await page.mouse.click(4, 4);
  await page.waitForFunction(() => document.getElementById('proposals-list').style.display !== 'block', null, { timeout: 5000 });
}
/** Opens an existing entry the way tapping it on Calendar does. */
async function openEntry(page, id) {
  await closeProposals(page);
  await page.click('#tb-cal');
  await page.evaluate((eid) => editEv(eid), id);
  await page.waitForSelector('#gd-body[data-av-editor] .av-save');
}
/** BLACKOUT-VIEW: an entry this person can't change opens read-only (no inputs, no Save, no dropdown). */
async function openView(page, id) {
  await page.click('#tb-cal');
  await page.evaluate((eid) => editEv(eid), id);
  await page.waitForSelector('#gig-detail-modal.on #gd-body[data-av-view]');
}
async function viewState(page) {
  return page.evaluate(() => {
    const b = document.getElementById('gd-body');
    const fields = {};
    b.querySelectorAll('.r366-gig-field').forEach((f) => { fields[f.querySelector('.r366-gig-label').textContent.trim()] = f.querySelector('.r366-gig-value').textContent.trim(); });
    return { title: document.getElementById('gd-title').innerText.trim(), heading: b.querySelector('.r366-gig-title').innerText.trim(), fields,
      note: b.querySelector('.av-view-note').innerText.trim(),
      controls: b.querySelectorAll('input, select, textarea, button').length, save: !!document.querySelector('#gig-detail-modal .av-save'),
      menu: !!document.getElementById('r366-gig-menu-wrap'), close: !!document.querySelector('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]') };
  });
}
async function editorState(page) {
  return page.evaluate(() => {
    const b = document.getElementById('gd-body');
    const n = b.querySelector('.av-notice');
    const save = b.querySelector('.av-save');
    return { notice: n && n.style.display !== 'none' ? n.innerText.trim() : '', save: save.innerText.trim(), saveDisabled: save.disabled, del: (() => { const t = b.querySelector(':scope > .oot-sheet-foot > button.oot-trash.av-delete'); if (!t) return false; const r = t.getBoundingClientRect(), br = b.getBoundingClientRect(), sv = b.querySelector('.av-save').getBoundingClientRect(); return b.lastElementChild === t.parentElement && Math.abs((r.left + r.right) / 2 - (br.left + br.right) / 2) <= 2 && Math.round(r.width) === 40 && r.top >= sv.bottom && sv.width <= br.width && /^Delete .*unavailability$/.test(t.getAttribute('aria-label')); })(), who: b.querySelector('.av-who').value, whoDisabled: b.querySelector('.av-who').disabled };
  });
}
async function openProposals(page) {
  await page.click('#tb-cal');
  await page.waitForTimeout(300);
  const open = await page.evaluate(() => { const el = document.getElementById('proposals-list'); return !!el && el.style.display === 'block'; });
  if (!open) { if (await page.locator('#cal-viewbar .cal-more').count()) await openProposalsMenu(page); else await page.click('.proposals-head'); }
  await page.waitForSelector(`#proposals-list .reh-card[data-proposal-id="${SAME_ID}"]`, { timeout: 15000 });
}
async function optionUnavailable(page) {
  return page.$$eval(`#proposals-list .reh-card[data-proposal-id="${SAME_ID}"] .reh-opt`, (els) => els.map((o) => { const u = o.querySelector('.reh-unavail'); return u ? u.innerText.trim() : ''; }));
}
async function confirmSheetLines(page) {
  await page.locator(`#proposals-list .reh-card[data-proposal-id="${SAME_ID}"] [data-reh-action="confirm"]`).click();
  await page.waitForSelector('#reh-sheet .reh-confirm-option');
  const lines = await page.$$eval('#reh-sheet .reh-confirm-option', (els) => els.map((e) => Array.from(e.querySelectorAll('.reh-conflict')).map((x) => x.innerText.trim())));
  await page.evaluate(() => _ootRehCloseSheet());
  return lines;
}
async function noSharedAvailability(page, label) {
  const top = await page.evaluate(() => Object.assign({}, window.__fsTop));
  for (const c of ['availability', 'events', 'proposals', 'activity']) assert.ok(!top[c], `${label}: touched shared "${c}" (${JSON.stringify(top)})`);
}
async function sharedUntouched() {
  const a = await listDocs(testEnv, 'availability');
  assert.deepEqual(Object.keys(a), [SAME_ID]);
  assert.equal(a[SAME_ID].note, 'SHARED-DECOY');
  assert.deepEqual(await listDocs(testEnv, 'events'), {});
}
async function bandEntries(band) {
  const all = await listDocs(testEnv, `bands/${band}/events`);
  return Object.values(all).filter((e) => e.type === 'blackout');
}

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

const OPTS = [{ date: D4, startTime: '19:00', endTime: '21:00' }, { date: D5, startTime: '19:00', endTime: '21:00' }];

test('AB1 Dana marks an evening unavailable in ALPHA; the leader sees it beside the right date with her Yes vote; an owner correction clears it', async () => {
  await resetData([
    [`bands/${ALPHA}/proposals/${SAME_ID}`, proposal(ALPHA, 'a1', 'ALPHA Garage Session', OPTS, { a3: { o1: 'yes', o2: 'yes' } })],
    [`bands/${BRAVO}/proposals/${SAME_ID}`, proposal(BRAVO, 'b1', 'BRAVO Horn Sectional', [{ date: D4, startTime: '19:00', endTime: '21:00' }], { b4: { o1: 'yes' } })],
    // Same record id in both bands: Blake's day-before entry in ALPHA, Gray's in BRAVO.
    [`bands/${ALPHA}/events/${SAME_ID}`, entry(ALPHA, SAME_ID, 'a2', 'a2', D3)],
    [`bands/${BRAVO}/events/${SAME_ID}`, entry(BRAVO, SAME_ID, 'b3', 'b3', D3)]
  ]);
  const dana = await musician('AB1-dana', ALPHA, USERS.dana);
  // Dana: Calendar → day → Blackout. Her own entry; no bandmate choice for a member.
  await openUnavailableFor(dana.page, D4);
  let ed = await editorState(dana.page);
  assert.deepEqual([ed.who, ed.whoDisabled, ed.save, ed.notice], ['a3', true, 'Mark unavailable', '']);
  await dana.page.fill('#gd-body .av-startTime', '18:00');
  await dana.page.fill('#gd-body .av-endTime', '23:00');
  await dana.page.fill('#gd-body .av-note', 'Day job late shift');
  await shot(dana.page, 'ab1-mark-unavailable');
  await dana.page.click('#gd-body .av-save');
  await waitForToast(dana.page, (t) => t.text === 'Saved — you\'re marked unavailable' && isSuccess(t));
  const mine = (await bandEntries(ALPHA)).filter((e) => e.memberId === 'a3');
  assert.equal(mine.length, 1);
  assert.deepEqual([mine[0].date, mine[0].startTime, mine[0].endTime, mine[0].scope, mine[0].onBehalf, mine[0].updatedBy, mine[0].title],
    [D4, '18:00', '23:00', 'member', false, 'a3', 'Dana Both unavailable · 6:00 PM–11:00 PM']);
  const danaEntryId = String(mine[0].id);
  assert.deepEqual((await bandEntries(BRAVO)).filter((e) => e.memberId === 'b4'), [], 'nothing in BRAVO');

  // ALPHA leader: Dana's conflict beside the first date only; her Yes shown separately.
  const avery = await musician('AB1-avery', ALPHA, USERS.avery);
  await openProposals(avery.page);
  await avery.page.waitForFunction(() => /Dana Both/.test((document.querySelector('.reh-card .reh-opt .reh-unavail') || {}).innerText || ''), null, { timeout: 10000 });
  assert.deepEqual(await optionUnavailable(avery.page), ['Unavailable: Dana Both (6:00 PM–11:00 PM)', ''], 'Blake\'s day-before entry does not flag either date');
  const sheet = await confirmSheetLines(avery.page);
  assert.deepEqual(sheet, [
    ['Blake Alpha — No answer yet', 'Dana Both — Unavailable 6:00 PM–11:00 PM · Voted Yes', 'Casey Alpha — No answer yet'],
    ['Blake Alpha — No answer yet', 'Casey Alpha — No answer yet']
  ]);
  assert.ok(!JSON.stringify(sheet).includes('Day job'), 'the note stays on the Calendar');
  await shot(avery.page, 'ab1-leader-sees-conflict');

  // BRAVO: Dana is available there; Emery's same-day proposal shows no conflict for her.
  const emery = await musician('AB1-emery', BRAVO, USERS.emery);
  await openProposals(emery.page);
  assert.deepEqual(await optionUnavailable(emery.page), ['']);
  assert.ok(!(await confirmSheetLines(emery.page))[0].some((l) => l.startsWith('Dana Both')), 'Dana is clear in BRAVO');

  // Owner correction on Dana's behalf: she is only out until 7 PM.
  await openEntry(avery.page, danaEntryId);
  ed = await editorState(avery.page);
  assert.equal(ed.notice, 'Correcting on behalf of Dana Both as an owner. Your name is recorded on the entry and in Band activity.');
  assert.deepEqual([ed.save, ed.del, ed.whoDisabled], ['Save for Dana Both', true, true]);
  await avery.page.fill('#gd-body .av-endTime', '19:00');
  await avery.page.click('#gd-body .av-save');
  await waitForToast(avery.page, (t) => t.text === 'Saved for Dana Both — your change is recorded' && isSuccess(t));
  const fixed = await waitForDoc(testEnv, `bands/${ALPHA}/events/${danaEntryId}`, (d) => d && d.endTime === '19:00');
  assert.deepEqual([fixed.memberId, fixed.onBehalf, fixed.createdBy, fixed.updatedBy, fixed.history.map((h) => h.action + ':' + h.by)], ['a3', true, 'a3', 'a1', ['added:a3', 'edited:a1']]);
  // Until 7:00 PM vs a 7:00 PM start: touching, not overlapping — the conflict clears.
  await openProposals(avery.page);
  await avery.page.waitForFunction(() => !document.querySelector('.reh-card .reh-opt .reh-unavail'), null, { timeout: 10000 });
  assert.deepEqual(await optionUnavailable(avery.page), ['', '']);
  assert.deepEqual((await confirmSheetLines(avery.page))[0], ['Blake Alpha — No answer yet', 'Casey Alpha — No answer yet']);
  // Band activity records who changed whose entry.
  await avery.page.evaluate(() => showMemberActivityModal());
  await avery.page.waitForSelector('#reorder-activity-view .reh-activity-row');
  const row = await avery.page.$eval('#reorder-activity-view .reh-activity-row', (e) => e.innerText.replace(/\s+/g, ' ').trim());
  assert.match(row, /^. Avery Alpha Corrected availability corrected Dana Both's unavailability: \w{3}, \w{3} \d+ · 6:00 PM–7:00 PM/);
  // Dana's Calendar shows the corrected entry.
  await dana.page.waitForFunction((id) => (events.find((e) => String(e.id) === id) || {}).endTime === '19:00', danaEntryId, { timeout: 10000 });
  for (const s of [dana, avery, emery]) { await noSharedAvailability(s.page, 'AB1'); assert.deepEqual(await forbiddenSeen(s.page), []); }
  // DELETE-CENTRED (P2): Dana deletes her entry with the trash can at the bottom, centred; it asks first.
  await openEntry(dana.page, danaEntryId);
  assert.equal((await editorState(dana.page)).del, true, 'the round red can, last and centred, under a Save that isn\'t full width');
  await dana.page.click('#gd-body .oot-sheet-foot button.oot-trash.av-delete');
  await dana.page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.deepEqual([await dana.page.innerText('#app-confirm-title'), await dana.page.innerText('#app-confirm-ok'), await dana.page.innerText('#app-confirm-cancel')],
    ['Delete this unavailability?', 'Delete', 'Keep it']);
  await dana.page.click('#app-confirm-ok');
  await waitForToast(dana.page, (t) => t.text === 'Unavailability deleted' && isSuccess(t));
  await waitForDoc(testEnv, `bands/${ALPHA}/events/${danaEntryId}`, (d) => d === null);
  // The shared modal's next screen (a new entry) has no can left over.
  await openUnavailableFor(dana.page, D3);
  assert.equal(await dana.page.locator('#gig-detail-modal .oot-trash').count(), 0, 'a new entry has nothing to delete');
  await sharedUntouched();
  for (const s of [dana, avery, emery]) await s.ctx.close();
});

test('AB2 date ranges and whole-band blackouts: inclusive days, band blackout separate from personal entries', async () => {
  await resetData([[`bands/${ALPHA}/proposals/${SAME_ID}`, proposal(ALPHA, 'a1', 'ALPHA Garage Session', OPTS)]]);
  const blake = await musician('AB2-blake', ALPHA, USERS.blake);
  // Blake: unavailable all day from the 5th through the 6th (a range = one entry per day).
  await openUnavailableFor(blake.page, D5);
  await blake.page.fill('#gd-body .av-end', dayKey(6));
  await blake.page.click('#gd-body .av-save');
  await waitForToast(blake.page, (t) => t.text === 'Saved — you\'re marked unavailable' && isSuccess(t));
  assert.deepEqual((await bandEntries(ALPHA)).map((e) => e.date).sort(), [D5, dayKey(6)]);
  // Members can't add a whole-band blackout: the option isn't offered.
  await openUnavailableFor(blake.page, D4);
  assert.deepEqual(await blake.page.$$eval('#gd-body .av-who option', (o) => o.map((x) => x.value)), ['a2']);
  await blake.page.evaluate(() => clM('gig-detail-modal'));
  // Avery (owner) adds a whole-band blackout on the 4th, evening only.
  const avery = await musician('AB2-avery', ALPHA, USERS.avery);
  await openUnavailableFor(avery.page, D4);
  await avery.page.selectOption('#gd-body .av-who', 'band');
  assert.match((await editorState(avery.page)).notice, /^Whole-band blackout: nobody in the band is available\. Owners and admins only\.$/);
  await avery.page.fill('#gd-body .av-startTime', '20:00');
  await avery.page.click('#gd-body .av-save');
  await waitForToast(avery.page, (t) => t.text === 'Band blackout saved' && isSuccess(t));
  const band = (await bandEntries(ALPHA)).find((e) => e.scope === 'band');
  assert.deepEqual([band.date, band.memberId, band.title, band.startTime], [D4, undefined, 'Band blackout · from 8:00 PM', '20:00']);
  await openProposals(avery.page);
  await avery.page.waitForFunction(() => document.querySelectorAll('.reh-card .reh-opt .reh-unavail').length === 2, null, { timeout: 10000 });
  assert.deepEqual(await optionUnavailable(avery.page), ['Unavailable: Whole band (from 8:00 PM)', 'Unavailable: Blake Alpha (all day)']);
  const lines = await confirmSheetLines(avery.page);
  assert.equal(lines[0][0], 'Whole band — Band blackout from 8:00 PM');
  assert.ok(lines[1].includes('Blake Alpha — Unavailable all day · No answer yet'));
  // Blake can't edit or remove the band blackout: it opens read-only (BLACKOUT-VIEW).
  await openView(blake.page, String(band.id));
  const v = await viewState(blake.page);
  assert.deepEqual([v.title, v.heading, v.fields.Who, v.fields.Time, v.controls, v.save], ['Blackout', 'Whole band unavailable', 'Whole band', 'From 8:00 PM', 0, false]);
  for (const s of [blake, avery]) { await noSharedAvailability(s.page, 'AB2'); }
  for (const s of [blake, avery]) await s.ctx.close();
});

test('AB3 a member can\'t change someone else\'s entry; an admin demoted while editing can\'t save', async () => {
  const danaEntry = entry(ALPHA, SAME_ID, 'a3', 'a3', D4, { startTime: '18:00', endTime: '23:00' });
  await resetData([[`bands/${ALPHA}/events/${SAME_ID}`, danaEntry]]);
  // Blake (member) opens Dana's entry: a read-only Blackout view (BLACKOUT-VIEW): who, date, time, note and the X;
  // no inputs, no Save, no dropdown, no leftover ⋮. The database refuses a direct write too.
  const blake = await musician('AB3-blake', ALPHA, USERS.blake);
  await openView(blake.page, SAME_ID);
  const v = await viewState(blake.page);
  assert.deepEqual([v.title, v.heading, v.fields.Who, v.fields.Time, v.controls, v.save, v.menu, v.close], ['Blackout', 'Dana Both can\'t play', 'Dana Both', '6:00 PM–11:00 PM', 0, false, false, true]);
  assert.ok(v.fields.Date, 'the date is shown');
  await shot(blake.page, 'ab3-blackout-view');
  const direct = await blake.page.evaluate(async (id) => {
    const out = {};
    try { await db.doc('bands/alpha-crew/events/' + id).update({ endTime: '19:00', updatedBy: 'a2' }); out.update = 'ok'; } catch (e) { out.update = e.code; }
    try { await db.doc('bands/alpha-crew/events/' + id).delete(); out.del = 'ok'; } catch (e) { out.del = e.code; }
    return out;
  }, SAME_ID);
  assert.deepEqual(direct, { update: 'permission-denied', del: 'permission-denied' });
  // Calling the save anyway (no editor is open): nothing is written.
  await blake.page.evaluate(() => _ootAvSave());
  assert.equal((await readDoc(testEnv, `bands/${ALPHA}/events/${SAME_ID}`)).endTime, '23:00');
  // Dana still gets the edit form for her own entry.
  const dana = await musician('AB3-dana', ALPHA, USERS.dana);
  await openEntry(dana.page, SAME_ID);
  const own = await editorState(dana.page);
  assert.deepEqual([own.save, own.del, own.notice], ['Save changes', true, '']);
  assert.equal(await dana.page.locator('#gd-body[data-av-view]').count(), 0);
  await dana.ctx.close();

  // Casey (admin) opens Dana's entry to correct it; Avery demotes Casey meanwhile.
  const casey = await musician('AB3-casey', ALPHA, USERS.casey);
  const avery = await musician('AB3-avery', ALPHA, USERS.avery);
  await openEntry(casey.page, SAME_ID);
  let ed = await editorState(casey.page);
  // Save is dimmed until something changes (SAVE-WHEN-CHANGED); the change enables it.
  assert.deepEqual([ed.saveDisabled, ed.notice.startsWith('Correcting on behalf of Dana Both as an admin')], [true, true]);
  await casey.page.fill('#gd-body .av-endTime', '20:00');
  await casey.page.waitForFunction(() => !document.querySelector('#gd-body .av-save').disabled, null, { timeout: 3000 });
  await avery.page.evaluate((uid) => _ootSetlistStore().session().setMemberRole(uid, 'member'), USERS.casey.uid);
  await casey.page.waitForFunction(() => document.querySelector('#gd-body .av-save').disabled, null, { timeout: 10000 });
  ed = await editorState(casey.page);
  assert.deepEqual([ed.notice, ed.save, ed.del], ['Your admin access changed. You can no longer save changes to this entry.', 'Can\'t save', false]);
  await shot(casey.page, 'ab3-admin-demoted');
  await casey.page.evaluate(() => _ootAvSave());
  await waitForToast(casey.page, (t) => t.text === 'Not saved — your admin access changed.' && isError(t));
  const direct2 = await casey.page.evaluate(async (id) => { try { await db.doc('bands/alpha-crew/events/' + id).update({ endTime: '20:00', updatedBy: 'a4', onBehalf: true }); return 'ok'; } catch (e) { return e.code; } }, SAME_ID);
  assert.equal(direct2, 'permission-denied');
  assert.equal((await readDoc(testEnv, `bands/${ALPHA}/events/${SAME_ID}`)).endTime, '23:00', 'unchanged');
  for (const s of [blake, casey, avery]) { await noSharedAvailability(s.page, 'AB3'); }
  for (const s of [blake, casey, avery]) await s.ctx.close();
});

test('AB4 switching bands with the editor open closes it; nothing is saved to either band', async () => {
  await resetData();
  const dana = await musician('AB4-dana', ALPHA, USERS.dana);
  await openUnavailableFor(dana.page, D4);
  await dana.page.fill('#gd-body .av-startTime', '18:00');
  await dana.page.evaluate((b) => ootSwitchBand(b), BRAVO);
  await dana.page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 5000 });
  assert.equal(await dana.page.evaluate(() => _ootAvEditor), null);
  await dana.page.waitForFunction(() => String(ME) === 'b4', null, { timeout: 15000 });
  assert.deepEqual(await bandEntries(ALPHA), []);
  assert.deepEqual(await bandEntries(BRAVO), []);
  // In BRAVO she marks the 5th instead; ALPHA stays empty.
  await openUnavailableFor(dana.page, D5);
  assert.equal((await editorState(dana.page)).who, 'b4');
  await dana.page.click('#gd-body .av-save');
  await waitForToast(dana.page, (t) => t.text === 'Saved — you\'re marked unavailable' && isSuccess(t));
  assert.deepEqual((await bandEntries(BRAVO)).map((e) => [e.memberId, e.date]), [['b4', D5]]);
  assert.deepEqual(await bandEntries(ALPHA), []);
  await noSharedAvailability(dana.page, 'AB4');
  await sharedUntouched();
  await dana.ctx.close();
});

test('AL1 legacy (r968): the shared availability list is still read and the blackout sheet is unchanged', async () => {
  await resetData();
  const s = await newMusicianPage('AL1-legacy', server.origin);
  await openApp(s.page, '', server.origin);
  await s.page.click('#tb-cal');
  await s.page.evaluate((d) => { CY = Number(d.slice(0, 4)); CM = Number(d.slice(5, 7)) - 1; rCal(); openNewEventModal(Number(d.slice(8, 10))); }, D4);
  await s.page.locator('#eex button', { hasText: 'BLACKOUT' }).click();
  await s.page.waitForSelector('#gd-body #bo-member');
  assert.equal(await s.page.evaluate(() => document.getElementById('gd-title').textContent), 'New Blackout Date');
  assert.equal(await s.page.$('#gd-body[data-av-editor]'), null, 'r968 sheet, not the band editor');
  const top = await s.page.evaluate(() => Object.assign({}, window.__fsTop));
  assert.ok(top.availability, 'legacy reads the shared availability list');
  assert.ok(!top.bands, 'legacy never touches bands/');
  await s.ctx.close();
});

// DATE-UTC-SLICE (Dec 27): a phone east of UTC (Berlin) marks a range on the r968 sheet; each day is saved on its own
// date, not a day early. (Band mode was already right: js/oot-availability.js expandRange counts local days.)
test('AL2 legacy (r968) in Berlin: a blackout range saves the days picked, not the day before each', async () => {
  await resetData();
  const s = await newMusicianPage('AL2-berlin', server.origin, { timezoneId: 'Europe/Berlin' });
  await openApp(s.page, '', server.origin);
  await s.page.click('#tb-cal');
  await s.page.evaluate((d) => { CY = Number(d.slice(0, 4)); CM = Number(d.slice(5, 7)) - 1; rCal(); openNewEventModal(Number(d.slice(8, 10))); }, D4);
  await s.page.locator('#eex button', { hasText: 'BLACKOUT' }).click();
  await s.page.waitForSelector('#gd-body #bo-start');
  await s.page.fill('#gd-body #bo-start', D4);
  await s.page.fill('#gd-body #bo-end', dayKey(6));
  await s.page.locator('#gd-body button.sb').last().click();
  await s.page.waitForFunction(() => (events || []).filter((e) => e.type === 'blackout').length >= 3, null, { timeout: 10000 });
  const days = await s.page.evaluate(() => events.filter((e) => e.type === 'blackout').map((e) => e.date).sort());
  assert.deepEqual(days, [D4, dayKey(5), dayKey(6)], 'the days picked, in Berlin');
  await s.ctx.close();
});

test('AB5 whole run: no production traffic, no unexpected hosts, no page errors', () => {
  assertCleanRun({ allowLegacyPush: ['AL1'] });
});
