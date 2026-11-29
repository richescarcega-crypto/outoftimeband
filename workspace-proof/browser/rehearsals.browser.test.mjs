// Browser tests: private-band rehearsal scheduling through the real screens (local
// emulators, fictional bands ALPHA Crew (3 members) and BRAVO Unit (4 members); Dana is
// in both; proposals reuse the same record id in both bands and in the shared r968
// collection).
//
// Covers: propose → vote → change vote → confirm → Home and Calendar; repeat confirm;
// an admin editing and an owner canceling another member's proposal; a refused
// override; manual reminders (preview, a response arriving just before sending, double
// tap); automatic reminders on a simulated clock; switching bands with a proposal open;
// canceling a confirmed rehearsal from Calendar; r968 legacy proposals.
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, createUser,
  seed, readDoc, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, newMusicianPage, waitForToast, isSuccess, isError, shot, assertCleanRun,
  startWatchedPage, forbiddenSeen, openApp, toasts
} from './app-page.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const REH = require('../../js/oot-rehearsal.js');

let testEnv, server, browser;

const ALPHA = 'alpha-crew';
const BRAVO = 'bravo-unit';
const SAME_ID = '1700000000001';
const H = 3600 * 1000;
const ROSTER = {
  [ALPHA]: [['a1', 'Avery Alpha'], ['a2', 'Blake Alpha'], ['a3', 'Dana Both']],
  [BRAVO]: [['b1', 'Emery Bravo'], ['b2', 'Finley Bravo'], ['b3', 'Gray Bravo'], ['b4', 'Dana Both']]
};
const USERS = {
  avery: { email: 'a1@alpha.example.test', m: [[ALPHA, 'a1', 'owner']] },
  blake: { email: 'a2@alpha.example.test', m: [[ALPHA, 'a2', 'member']] },
  emery: { email: 'b1@bravo.example.test', m: [[BRAVO, 'b1', 'owner']] },
  finley: { email: 'b2@bravo.example.test', m: [[BRAVO, 'b2', 'admin']] },
  gray: { email: 'b3@bravo.example.test', m: [[BRAVO, 'b3', 'member']] },
  dana: { email: 'dana@example.test', m: [[ALPHA, 'a3', 'member'], [BRAVO, 'b4', 'member']] }
};
const OOT_ROSTER = ['Jim Loughrie', 'Amy Eisenberg', 'Rich Escarcega', 'Ed Escarcega', 'Rachel Cervantes', 'Zach Dennert'];
const SHARED = ['SHARED-DECOY'];
const A_MARKS = ['ALPHA Garage Session', 'ALPHA Loft'];
const B_MARKS = ['BRAVO Horn Sectional', 'BRAVO Basement'];

function dayKey(offsetDays) {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const ids = (band) => ROSTER[band].map((r) => r[0]);

/** A proposal document as the app writes it (same module). */
function proposalDoc(band, by, title, location, options, proposedAt) {
  return REH.newProposal({ id: SAME_ID, by, now: proposedAt, title, location, options, expectedResponderIds: ids(band) });
}

async function resetData(extra = []) {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
  const now = Date.now();
  const w = [
    [`bands/${ALPHA}`, { bandId: ALPHA, name: 'ALPHA Crew', ownerUid: 'x' }],
    [`bands/${BRAVO}`, { bandId: BRAVO, name: 'BRAVO Unit', ownerUid: 'x' }],
    // r968 shared decoys with the same id.
    [`proposals/${SAME_ID}`, { id: SAME_ID, type: 'rehearsal', date: dayKey(9), title: 'SHARED-DECOY rehearsal', location: 'SHARED-DECOY room', startTime: '18:00', proposedBy: '1', proposedAt: now, status: 'open', expectedResponderIds: ['1', '2'], responses: {}, responseState: {}, reminderState: {} }],
    ['activity/2', { memberId: '2', memberName: 'SHARED-DECOY', total: { open_app: 5 }, byDay: {}, recent: [] }]
  ];
  for (const [band, list] of Object.entries(ROSTER)) {
    list.forEach(([id, name], i) => w.push([`bands/${band}/members/${id}`, { name, inst: '', color: '#4a9eff', status: 'active', order: i }]));
  }
  for (const u of Object.values(USERS)) {
    u.uid = await createUser(u.email);
    for (const [band, memberId, role] of u.m) {
      const name = ROSTER[band].find((r) => r[0] === memberId)[1];
      w.push([`bands/${band}/memberships/${u.uid}`, { uid: u.uid, memberId, role, status: 'active', displayName: name }]);
    }
  }
  await seed(testEnv, [...w, ...extra]);
}

const q = (band, user) => `setlists=band&band=${band}&as=${user.email}`;
const forbiddenFor = (band) => [...SHARED, ...OOT_ROSTER, ...(band === ALPHA ? B_MARKS : A_MARKS)];

async function musician(label, band, user, opts = {}) {
  const s = await startWatchedPage(label, forbiddenFor(band), server.origin);
  if (opts.clock) await s.page.clock.install({ time: opts.clock });
  await openApp(s.page, q(band, user), server.origin);
  return s;
}

/** Calendar → Rehearsal Proposals, open. Waits for the band list to be ready. */
async function openProposals(page) {
  await page.click('#tb-cal');
  await page.waitForTimeout(400);
  const open = await page.evaluate(() => { const el = document.getElementById('proposals-list'); return !!el && el.style.display === 'block'; });
  if (!open) await page.click('.proposals-head');
  await page.waitForFunction(() => {
    const el = document.getElementById('proposals-list');
    return el && el.style.display === 'block' && !el.querySelector('[data-reh-state="loading"]') && el.querySelector('.r828-proposal-workspace-head');
  }, null, { timeout: 15000 });
}
const card = (page, id) => page.locator(`#proposals-list .reh-card[data-proposal-id="${id}"]`);
async function cardInfo(page, id) {
  return page.evaluate((pid) => {
    const c = document.querySelector(`#proposals-list .reh-card[data-proposal-id="${pid}"]`);
    if (!c) return null;
    const txt = (sel) => { const e = c.querySelector(sel); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
    return {
      status: c.getAttribute('data-status'), badge: txt('.reh-badge'), title: txt('.reh-title'), count: txt('.reh-count'), owed: txt('.reh-owed'),
      edited: txt('.reh-edited'), closed: txt('.reh-closed'), mine: txt('.reh-mine'), received: txt('.reh-received'), reminders: txt('.reh-reminders'),
      actions: Array.from(c.querySelectorAll('.reh-actions [data-reh-action]')).map((b) => b.innerText.replace(/\s+/g, ' ').trim()),
      options: Array.from(c.querySelectorAll('.reh-opt')).map((o) => ({
        id: o.getAttribute('data-option-id'), label: o.querySelector('.reh-opt-label').innerText.trim(), tally: o.querySelector('.reh-opt-tally').innerText.trim(),
        flag: o.querySelector('.reh-new') ? o.querySelector('.reh-new').innerText.trim() : '',
        people: Object.fromEntries(Array.from(o.querySelectorAll('.reh-person')).map((p) => [p.getAttribute('data-member'), p.getAttribute('data-answer')]))
      }))
    };
  }, id);
}
async function waitCard(page, id, pred, timeout = 10000) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < timeout) {
    last = await cardInfo(page, id);
    if (last && pred(last)) return last;
    await page.waitForTimeout(150);
  }
  throw new Error('card condition not met: ' + JSON.stringify(last));
}
async function onlyCardId(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('#proposals-list .reh-card')).map((c) => c.getAttribute('data-proposal-id')));
}
/** Vote sheet: answers is { optionIndex: 'yes'|'maybe'|'no' } or 'cant'. */
async function vote(page, id, answers) {
  await card(page, id).locator('[data-reh-action="vote"]').click();
  await page.waitForSelector('#reh-sheet .reh-vote-row');
  if (answers === 'cant') {
    await page.click('#reh-sheet .reh-cant');
  } else {
    const rows = page.locator('#reh-sheet .reh-vote-row');
    for (const [i, a] of Object.entries(answers)) await rows.nth(Number(i)).locator(`.reh-answer[data-answer="${a}"]`).click();
    await page.click('#reh-sheet .reh-save-vote');
  }
  await page.waitForSelector('#reh-sheet', { state: 'detached', timeout: 8000 });
}
async function confirmDialog(page, expectTitle) {
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  const text = await page.evaluate(() => document.getElementById('app-confirm-card').innerText);
  if (expectTitle) assert.match(text, expectTitle);
  await page.click('#app-confirm-ok');
  return text;
}
async function assertNoSharedProposalActivity(page, label) {
  const top = await page.evaluate(() => Object.assign({}, window.__fsTop));
  for (const c of ['proposals', 'activity', 'notiflog', 'members']) assert.ok(!top[c], `${label}: touched shared "${c}" (${JSON.stringify(top)})`);
}
async function sharedUnchanged() {
  const p = await listDocs(testEnv, 'proposals');
  assert.deepEqual(Object.keys(p), [SAME_ID]);
  assert.equal(p[SAME_ID].title, 'SHARED-DECOY rehearsal');
  assert.deepEqual(p[SAME_ID].responses, {});
  assert.deepEqual(Object.keys(await listDocs(testEnv, 'activity')), ['2']);
}
async function activityRows(page) {
  await page.evaluate(() => { showMemberActivityModal(); });
  await page.waitForSelector('#reorder-activity-view .reh-activity-row, #reorder-activity-view .reh-activity-empty');
  const rows = await page.$$eval('#reorder-activity-view .reh-activity-row', (els) => els.map((e) => [e.querySelector('.reh-activity-who').innerText.trim(), e.querySelector('.reh-activity-label').innerText.trim(), e.querySelector('.reh-activity-summary').innerText.trim()]));
  const title = await page.evaluate(() => document.querySelector('#member-activity-modal .mot').innerText.trim());
  await page.evaluate(() => clM('member-activity-modal'));
  return { title, rows };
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

test('RS1 ALPHA: propose two dates, vote, change a vote to "can\'t", confirm once → Home and Calendar', async () => {
  await resetData([[`bands/${BRAVO}/proposals/${SAME_ID}`, proposalDoc(BRAVO, 'b3', 'BRAVO Horn Sectional', 'BRAVO Basement', [{ date: dayKey(6), startTime: '18:00', endTime: '20:00' }], Date.now())]]);
  const avery = await musician('RS1-avery', ALPHA, USERS.avery);
  const blake = await musician('RS1-blake', ALPHA, USERS.blake);
  const dana = await musician('RS1-dana', ALPHA, USERS.dana);
  const { page } = avery;
  await openProposals(page);
  // Propose: two dates through the form.
  await page.click('#proposals-list .r828-proposal-add-btn');
  await page.waitForSelector('#reh-sheet .reh-field-title');
  await page.fill('#reh-sheet .reh-field-title', 'ALPHA Garage Session');
  await page.fill('#reh-sheet .reh-field-location', 'ALPHA Loft');
  await page.fill('#reh-sheet .reh-date-row >> nth=0 >> .reh-date', dayKey(4));
  await page.click('#reh-sheet .reh-add-date');
  await page.fill('#reh-sheet .reh-date-row >> nth=1 >> .reh-date', dayKey(5));
  await page.fill('#reh-sheet .reh-date-row >> nth=1 >> .reh-startTime', '18:30');
  await page.fill('#reh-sheet .reh-date-row >> nth=1 >> .reh-endTime', '20:30');
  await shot(page, 'rs1-propose-form');
  await page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(page, (t) => t.text.includes('Proposal posted') && isSuccess(t));
  const docs = await listDocs(testEnv, `bands/${ALPHA}/proposals`);
  const [id] = Object.keys(docs);
  assert.equal(Object.keys(docs).length, 1);
  let c = await waitCard(page, id, (x) => x.count === '1 of 3 responded');
  assert.equal(c.owed, 'Still to respond: Blake Alpha, Dana Both');
  assert.deepEqual(c.options.map((o) => o.people), [{ a1: 'yes', a2: 'none', a3: 'none' }, { a1: 'yes', a2: 'none', a3: 'none' }]);
  assert.deepEqual(c.actions, ['🗳 Change vote', '✓ Confirm rehearsal', '✎ Edit proposal', '✕ Cancel proposal', '🔔 Remind nonresponders']);
  assert.match(c.reminders, /^Automatic reminders \(24 h after proposing, then every 10 h\): next to Blake Alpha/);

  // Blake (member, not the proposer): Vote only. Votes Yes / Maybe.
  await openProposals(blake.page);
  c = await waitCard(blake.page, id, (x) => x.count === '1 of 3 responded');
  assert.deepEqual(c.actions, ['🗳 Vote'], 'members see only Vote on someone else\'s proposal');
  assert.equal(c.mine, 'You haven\'t responded yet.');
  await vote(blake.page, id, { 0: 'yes', 1: 'maybe' });
  c = await waitCard(page, id, (x) => x.count === '2 of 3 responded');
  assert.deepEqual(c.options.map((o) => o.people.a2), ['yes', 'maybe']);
  // Blake changes his vote: can't make any of them. Still counts as a response.
  await vote(blake.page, id, 'cant');
  c = await waitCard(page, id, (x) => x.options[0].people.a2 === 'no');
  assert.equal(c.count, '2 of 3 responded');
  assert.equal(c.owed, 'Still to respond: Dana Both');
  assert.deepEqual(c.options.map((o) => o.tally), ['1 yes · 0 maybe · 1 can\'t · 1 no answer', '1 yes · 0 maybe · 1 can\'t · 1 no answer']);
  c = await waitCard(blake.page, id, (x) => x.mine.includes('can\'t make any'));
  assert.deepEqual(c.actions, ['🗳 Change vote']);

  // Dana votes the first date Yes.
  await openProposals(dana.page);
  await vote(dana.page, id, { 0: 'yes', 1: 'no' });
  c = await waitCard(page, id, (x) => x.count === '3 of 3 responded');
  assert.equal(c.owed, 'Everyone has responded');
  assert.equal(c.reminders, 'Reminders stopped — everyone has responded.');
  assert.ok(!c.actions.includes('🔔 Remind nonresponders'));
  await shot(page, 'rs1-all-responded');

  // Confirm the first date; tapping twice still makes one rehearsal.
  await card(page, id).locator('[data-reh-action="confirm"]').click();
  await page.waitForSelector('#reh-sheet .reh-confirm-option');
  await page.locator('#reh-sheet .reh-confirm-option').first().click();
  const msg = await confirmDialog(page, /Confirm rehearsal\?/);
  assert.match(msg, /Can't make it: Blake Alpha/);
  await waitForToast(page, (t) => t.text.includes('Rehearsal confirmed') && isSuccess(t));
  // A second confirm (another phone / stale screen) writes nothing new.
  const again = await page.evaluate((pid) => _ootRehStore().confirm(pid, 'o1'), id);
  assert.equal(again.already, true);
  const events = await listDocs(testEnv, `bands/${ALPHA}/events`);
  assert.deepEqual(Object.keys(events), ['reh-' + id]);
  assert.deepEqual([events['reh-' + id].date, events['reh-' + id].title, events['reh-' + id].note, events['reh-' + id].type], [dayKey(4), 'ALPHA Garage Session', 'ALPHA Loft', 'rehearsal']);
  c = await waitCard(blake.page, id, (x) => x.status === 'confirmed');
  assert.equal(c.badge, 'CONFIRMED');
  assert.deepEqual(c.actions, [], 'no Vote after confirmation');
  assert.match(c.closed, /Confirmed by Avery Alpha for .* · on the Calendar\. Reminders have stopped\./);
  assert.equal(c.reminders, 'Reminders stopped — rehearsal confirmed.');

  // Home shows the confirmed rehearsal; opening it lands on the Calendar day.
  await blake.page.click('#tb-home');
  await blake.page.waitForFunction(() => /ALPHA Garage Session/.test(document.getElementById('sc-home').innerText), null, { timeout: 10000 });
  await shot(blake.page, 'rs1-home');
  await blake.page.evaluate((eid) => _r535OpenHomeRehearsal(eid), 'reh-' + id);
  await blake.page.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return d && /ALPHA Garage Session/.test(d.innerText); }, null, { timeout: 8000 });
  await shot(blake.page, 'rs1-calendar-drawer');

  // Band Activity: the right musician and action for each step.
  const act = await activityRows(page);
  assert.equal(act.title, 'Band Activity');
  assert.deepEqual(act.rows.map((r) => r[0] + ' · ' + r[1]).reverse(), [
    'Avery Alpha · Proposed', 'Blake Alpha · Voted', 'Blake Alpha · Voted', 'Dana Both · Voted', 'Avery Alpha · Confirmed rehearsal'
  ]);
  assert.match(act.rows[2][2], /^can't make ALPHA Garage Session$/);
  assert.match(act.rows[3][2], /^voted on ALPHA Garage Session · .* Yes, .* Maybe$/);

  for (const s of [avery, blake, dana]) {
    await assertNoSharedProposalActivity(s.page, 'RS1');
    assert.deepEqual(await forbiddenSeen(s.page), []);
  }
  await sharedUnchanged();
  for (const s of [avery, blake, dana]) await s.ctx.close();
});

/** A seeded proposal with some answers already in (applied with the app's own vote logic). */
function seededProposal(band, by, title, location, options, proposedAt, votes = {}) {
  let p = proposalDoc(band, by, title, location, options, proposedAt);
  for (const [mid, a] of Object.entries(votes)) p = Object.assign(p, REH.votePatch(p, mid, a === 'cant' ? REH.cantAnswers(p) : a, proposedAt + 1000).patch);
  return p;
}

test('RS2 BRAVO: admin edits a member\'s proposal (answers kept for the unchanged date), owner cancels it; a member\'s override is refused', async () => {
  const OPTS = [{ date: dayKey(6), startTime: '18:00', endTime: '20:00' }, { date: dayKey(7), startTime: '18:00', endTime: '20:00' }];
  await resetData([[`bands/${BRAVO}/proposals/${SAME_ID}`, seededProposal(BRAVO, 'b3', 'BRAVO Horn Sectional', 'BRAVO Basement', OPTS, Date.now() - H, { b4: { o1: 'yes', o2: 'yes' }, b1: { o1: 'maybe', o2: 'yes' } })]]);
  const dana = await musician('RS2-dana', BRAVO, USERS.dana);
  const finley = await musician('RS2-finley', BRAVO, USERS.finley);
  const emery = await musician('RS2-emery', BRAVO, USERS.emery);
  await openProposals(dana.page);
  let c = await waitCard(dana.page, SAME_ID, (x) => x.count === '3 of 4 responded');
  assert.equal(c.owed, 'Still to respond: Finley Bravo');
  // Refused override: Dana is a member and did not propose it.
  assert.deepEqual(c.actions, ['🗳 Change vote'], 'no Edit / Cancel / Confirm / Remind for a member on someone else\'s proposal');
  const refused = await dana.page.evaluate(async (id) => {
    const out = {};
    try { await _ootRehStore().cancel(id); out.store = 'ok'; } catch (e) { out.store = e.code; }
    try { await _ootRehStore().edit(id, { location: 'Dana\'s place' }); out.edit = 'ok'; } catch (e) { out.edit = e.code; }
    try { await db.doc('bands/bravo-unit/proposals/' + id).update({ status: 'canceled', canceledBy: 'b4', canceledAt: Date.now() }); out.direct = 'ok'; } catch (e) { out.direct = e.code; }
    try { await db.doc('bands/bravo-unit/proposals/' + id).update({ location: 'Dana\'s place', updatedBy: 'b4', updatedAt: Date.now() }); out.directEdit = 'ok'; } catch (e) { out.directEdit = e.code; }
    return out;
  }, SAME_ID);
  assert.deepEqual(refused, { store: 'permission-denied', edit: 'permission-denied', direct: 'permission-denied', directEdit: 'permission-denied' });
  assert.equal((await readDoc(testEnv, `bands/${BRAVO}/proposals/${SAME_ID}`)).status, 'open');

  // Finley (admin) edits Gray's proposal: moves the second date and changes the room.
  await openProposals(finley.page);
  await waitCard(finley.page, SAME_ID, (x) => x.count === '3 of 4 responded');
  c = await cardInfo(finley.page, SAME_ID);
  // Finley is the only one still to respond, so there is nobody else to remind.
  assert.deepEqual(c.actions, ['🗳 Vote', '✓ Confirm rehearsal', '✎ Edit proposal', '✕ Cancel proposal']);
  await card(finley.page, SAME_ID).locator('[data-reh-action="edit"]').click();
  await finley.page.waitForSelector('#reh-sheet .reh-date-row');
  await finley.page.fill('#reh-sheet .reh-field-location', 'BRAVO Basement B');
  await finley.page.fill('#reh-sheet .reh-date-row >> nth=1 >> .reh-startTime', '19:00');
  await finley.page.fill('#reh-sheet .reh-date-row >> nth=1 >> .reh-endTime', '21:00');
  await finley.page.click('#reh-sheet .reh-save-proposal');
  const dlg = await confirmDialog(finley.page, /Save changes\?/);
  assert.match(dlg, /Changed .* 6:00 PM–8:00 PM → .* 7:00 PM–9:00 PM/);
  assert.match(dlg, /Location: BRAVO Basement → BRAVO Basement B/);
  assert.match(dlg, /These bandmates will need to respond again: Gray Bravo, Dana Both, Emery Bravo\. Answers for unchanged dates are kept\./);
  await waitForToast(finley.page, (t) => /Proposal updated — 3 need to respond again/.test(t.text) && isSuccess(t));
  c = await waitCard(dana.page, SAME_ID, (x) => x.edited.includes('Finley'));
  assert.equal(c.count, '0 of 4 responded');
  assert.match(c.edited, /^✎ Edited by Finley Bravo · .*: Changed .* → .*; Location: BRAVO Basement → BRAVO Basement B Needs a new response from: Gray Bravo, Dana Both, Emery Bravo$/);
  assert.deepEqual(c.options.map((o) => o.flag), ['', 'CHANGED']);
  assert.deepEqual(c.options[0].people, { b1: 'maybe', b2: 'none', b3: 'yes', b4: 'yes' }, 'answers for the unchanged date are kept');
  assert.deepEqual(c.options[1].people, { b1: 'none', b2: 'none', b3: 'none', b4: 'none' });
  assert.equal(c.mine, 'You need to answer the changed or new date(s).');
  const stored = await readDoc(testEnv, `bands/${BRAVO}/proposals/${SAME_ID}`);
  assert.equal(stored.updatedBy, 'b2');
  assert.equal(stored.editHistory.length, 1);
  assert.equal(stored.proposedBy, 'b3', 'still Gray\'s proposal');
  // Dana answers only the changed date (her first answer is kept in the sheet).
  await card(dana.page, SAME_ID).locator('[data-reh-action="vote"]').click();
  await dana.page.waitForSelector('#reh-sheet .reh-vote-row');
  assert.equal(await dana.page.locator('#reh-sheet .reh-vote-row >> nth=0 >> .reh-answer[aria-pressed="true"]').innerText(), 'Yes');
  await dana.page.locator('#reh-sheet .reh-vote-row >> nth=1 >> .reh-answer[data-answer="maybe"]').click();
  await dana.page.click('#reh-sheet .reh-save-vote');
  c = await waitCard(finley.page, SAME_ID, (x) => x.count === '1 of 4 responded');
  assert.deepEqual(c.options.map((o) => o.people.b4), ['yes', 'maybe']);

  // Emery (owner) cancels Gray's proposal.
  await openProposals(emery.page);
  await waitCard(emery.page, SAME_ID, (x) => x.count === '1 of 4 responded');
  await card(emery.page, SAME_ID).locator('[data-reh-action="cancel"]').click();
  await confirmDialog(emery.page, /Cancel proposal\?[\s\S]*will show as Canceled\. Voting closes and reminders stop\./);
  await waitForToast(emery.page, (t) => t.text === 'Proposal canceled' && isSuccess(t));
  c = await waitCard(dana.page, SAME_ID, (x) => x.status === 'canceled');
  assert.equal(c.badge, 'CANCELED');
  assert.deepEqual(c.actions, [], 'canceled: no Vote');
  assert.match(c.closed, /^✕ Canceled by Emery Bravo · .*\. Voting is closed and reminders have stopped\.$/);
  assert.equal(c.reminders, 'Reminders stopped — proposal canceled.');
  assert.equal(c.owed, '', 'no "Still to respond" once voting is closed');
  await shot(dana.page, 'rs2-canceled');
  const late = await dana.page.evaluate(async (id) => { try { await _ootRehStore().vote(id, 'cant'); return 'ok'; } catch (e) { return e.code; } }, SAME_ID);
  assert.equal(late, 'closed');
  const lateDirect = await dana.page.evaluate(async (id) => {
    const ref = db.doc('bands/bravo-unit/proposals/' + id);
    const d = (await ref.get()).data();
    try { await ref.update({ votes: Object.assign({}, d.votes, { b4: { o1: 'no', o3: 'no' } }), responses: Object.assign({}, d.responses, { b4: 'cant' }), respondedAt: Object.assign({}, d.respondedAt, { b4: Date.now() }) }); return 'ok'; } catch (e) { return e.code; }
  }, SAME_ID);
  assert.equal(lateDirect, 'permission-denied', 'the database refuses votes on a canceled proposal');
  assert.deepEqual(await listDocs(testEnv, `bands/${BRAVO}/reminders`), {}, 'no reminders after cancel');

  const act = await activityRows(emery.page);
  assert.deepEqual(act.rows.map((r) => r[0] + ' · ' + r[1]).reverse(), ['Finley Bravo · Edited proposal', 'Dana Both · Voted', 'Emery Bravo · Canceled proposal']);
  assert.match(act.rows[2][2], /^edited BRAVO Horn Sectional: Changed .*; Location: BRAVO Basement → BRAVO Basement B$/);
  for (const s of [dana, finley, emery]) { await assertNoSharedProposalActivity(s.page, 'RS2'); assert.deepEqual(await forbiddenSeen(s.page), []); }
  await sharedUnchanged();
  for (const s of [dana, finley, emery]) await s.ctx.close();
});

test('RS3 BRAVO: Remind nonresponders previews names, skips someone who just answered, and a double tap sends once', async () => {
  const OPTS = [{ date: dayKey(8), startTime: '18:00', endTime: '20:00' }];
  await resetData([[`bands/${BRAVO}/proposals/${SAME_ID}`, seededProposal(BRAVO, 'b1', 'BRAVO Horn Sectional', 'BRAVO Basement', OPTS, Date.now() - H)]]);
  const emery = await musician('RS3-emery', BRAVO, USERS.emery);
  const dana = await musician('RS3-dana', BRAVO, USERS.dana);
  const gray = await musician('RS3-gray', BRAVO, USERS.gray);
  await openProposals(emery.page);
  await waitCard(emery.page, SAME_ID, (x) => x.count === '1 of 4 responded');
  await card(emery.page, SAME_ID).locator('[data-reh-action="remind"]').click();
  await emery.page.waitForSelector('#reh-sheet .reh-remind-preview');
  const preview = await emery.page.evaluate(() => ({ count: document.querySelector('#reh-sheet .reh-remind-count').innerText, names: document.querySelector('#reh-sheet .reh-remind-names').innerText, btn: document.querySelector('#reh-sheet .reh-send-reminders').innerText }));
  assert.deepEqual(preview, { count: '3 people haven\'t responded', names: 'Finley Bravo, Gray Bravo, Dana Both', btn: '🔔 Send reminder to 3' });
  await shot(emery.page, 'rs3-remind-preview');
  // Dana answers while the preview is open.
  await openProposals(dana.page);
  await vote(dana.page, SAME_ID, 'cant');
  await waitCard(emery.page, SAME_ID, (x) => x.count === '2 of 4 responded');
  // Double tap Send.
  await emery.page.locator('#reh-sheet .reh-send-reminders').dblclick();
  const t = await waitForToast(emery.page, (x) => x.text.startsWith('Reminder sent'));
  assert.equal(t.text, 'Reminder sent to Finley Bravo, Gray Bravo · Skipped Dana Both (already responded)');
  const outbox = await listDocs(testEnv, `bands/${BRAVO}/reminders`);
  assert.deepEqual(Object.values(outbox).map((r) => [r.to, r.mode, r.createdBy, r.reminderNumber, r.push]).sort(), [['b2', 'manual', 'b1', 1, 'disabled'], ['b3', 'manual', 'b1', 1, 'disabled']]);
  // Retrying the same send (same action id, e.g. after a dropped connection) sends nothing more;
  // a new tap on Remind later is a new action and does send.
  const names = { b2: 'Finley Bravo', b3: 'Gray Bravo' };
  const send = (actionId) => emery.page.evaluate(([id, a, n]) => _ootRehStore().remind(id, ['b2', 'b3'], { mode: 'manual', actionId: a, rosterIds: ['b1', 'b2', 'b3', 'b4'], names: n }), [SAME_ID, actionId, names]);
  const first = Object.values(outbox)[0];
  const usedAction = Object.keys(outbox)[0].split('-m')[1];
  assert.deepEqual((await send(usedAction)).map((r) => r.reason), ['duplicate', 'duplicate']);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${BRAVO}/reminders`)).length, 2);
  assert.deepEqual((await send('later-tap')).map((r) => r.reason), ['sent', 'sent']);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${BRAVO}/reminders`)).length, 4);
  assert.equal(first.title, 'Rehearsal proposal waiting for your response');
  // Gray receives it in the app.
  await gray.page.waitForFunction(() => /Reminder: Rehearsal proposal waiting for your response/.test(document.getElementById('app-banner-title').innerText), null, { timeout: 10000 });
  await openProposals(gray.page);
  const c = await waitCard(gray.page, SAME_ID, (x) => !!x.received);
  assert.match(c.received, /^🔔 Reminder received .* \(2 so far\)$/);
  assert.deepEqual(c.actions, ['🗳 Vote']);
  // Gray is a member, not the proposer: manual reminders are refused by the database.
  const refused = await gray.page.evaluate((id) => _ootRehStore().remind(id, ['b2'], { mode: 'manual', actionId: 'g1', rosterIds: ['b1', 'b2', 'b3', 'b4'] }), SAME_ID);
  assert.deepEqual(refused.map((r) => [r.memberId, r.sent, r.reason]), [['b2', false, 'permission-denied']]);
  const act = await activityRows(emery.page);
  assert.deepEqual(act.rows.map((r) => r[0] + ' · ' + r[1] + ' · ' + r[2]).reverse(), [
    'Dana Both · Voted · can\'t make BRAVO Horn Sectional',
    'Emery Bravo · Reminded · reminded Finley Bravo, Gray Bravo about BRAVO Horn Sectional',
    'Emery Bravo · Reminded · reminded Finley Bravo, Gray Bravo about BRAVO Horn Sectional'
  ]);
  for (const s of [emery, dana, gray]) { await assertNoSharedProposalActivity(s.page, 'RS3'); assert.deepEqual(await forbiddenSeen(s.page), []); }
  for (const s of [emery, dana, gray]) await s.ctx.close();
});

test('RS4 ALPHA automatic reminders on a simulated clock: due at 24 h, someone who answered just before is skipped, no repeat within 10 h', async () => {
  const proposedAt = Date.now() - 24 * H + 3 * 60 * 1000; // due in 3 minutes
  await resetData([[`bands/${ALPHA}/proposals/${SAME_ID}`, seededProposal(ALPHA, 'a1', 'ALPHA Garage Session', 'ALPHA Loft', [{ date: dayKey(3), startTime: '19:00', endTime: '21:00' }], proposedAt)]]);
  const avery = await musician('RS4-avery', ALPHA, USERS.avery, { clock: Date.now() });
  const dana = await musician('RS4-dana', ALPHA, USERS.dana);
  await openProposals(avery.page);
  let c = await waitCard(avery.page, SAME_ID, (x) => x.count === '1 of 3 responded');
  assert.match(c.reminders, /next to Blake Alpha · /);
  // Dana answers a minute before the reminder is due.
  await openProposals(dana.page);
  await vote(dana.page, SAME_ID, { 0: 'maybe' });
  await waitCard(avery.page, SAME_ID, (x) => x.count === '2 of 3 responded');
  assert.deepEqual(await listDocs(testEnv, `bands/${ALPHA}/reminders`), {}, 'nothing sent before 24 h');
  // 30 minutes later on Avery's phone the half-hourly check runs.
  await avery.page.clock.fastForward('30:00');
  let outbox = {};
  for (let i = 0; i < 60 && !Object.keys(outbox).length; i++) { await avery.page.waitForTimeout(200); outbox = await listDocs(testEnv, `bands/${ALPHA}/reminders`); }
  assert.deepEqual(Object.entries(outbox).map(([k, r]) => [k, r.to, r.mode, r.createdBy, r.reminderNumber, r.push]), [[`reh-${SAME_ID}-a2-r1`, 'a2', 'auto', 'a1', 1, 'disabled']]);
  c = await waitCard(avery.page, SAME_ID, (x) => /1 sent so far/.test(x.reminders));
  assert.match(c.reminders, /next to Blake Alpha · .* · 1 sent so far\.$/);
  // Another hour: still one reminder (the next is due 10 h after the first).
  await avery.page.clock.fastForward('01:00:00');
  await avery.page.waitForTimeout(1500);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${ALPHA}/reminders`)).length, 1);
  // Blake receives it in the app.
  const blake = await musician('RS4-blake', ALPHA, USERS.blake);
  await blake.page.waitForFunction(() => /Reminder: Rehearsal proposal waiting for your response/.test(document.getElementById('app-banner-title').innerText), null, { timeout: 10000 });
  const msg = await blake.page.evaluate(() => document.getElementById('app-banner-msg').innerText);
  assert.match(msg, /^ALPHA Garage Session · .* · 7:00 PM–9:00 PM · ALPHA Loft$/);
  // Blake answers: reminders stop.
  await openProposals(blake.page);
  await vote(blake.page, SAME_ID, { 0: 'yes' });
  c = await waitCard(avery.page, SAME_ID, (x) => x.count === '3 of 3 responded');
  assert.equal(c.reminders, 'Reminders stopped — everyone has responded.');
  await avery.page.clock.fastForward('11:00:00');
  await avery.page.waitForTimeout(1500);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${ALPHA}/reminders`)).length, 1, 'no reminder after everyone answered');
  const act = await activityRows(avery.page);
  assert.ok(act.rows.some((r) => r[0] === 'Avery Alpha' && r[1] === 'Automatic reminder' && r[2] === 'automatic reminder to Blake Alpha about ALPHA Garage Session'), JSON.stringify(act.rows));
  for (const s of [avery, dana, blake]) { await assertNoSharedProposalActivity(s.page, 'RS4'); assert.deepEqual(await forbiddenSeen(s.page), []); }
  for (const s of [avery, dana, blake]) await s.ctx.close();
});

test('RS5 Dana switches from ALPHA to BRAVO with a vote sheet open: same record id, nothing from ALPHA remains', async () => {
  await resetData([
    [`bands/${ALPHA}/proposals/${SAME_ID}`, seededProposal(ALPHA, 'a1', 'ALPHA Garage Session', 'ALPHA Loft', [{ date: dayKey(4), startTime: '19:00', endTime: '21:00' }], Date.now() - H)],
    [`bands/${BRAVO}/proposals/${SAME_ID}`, seededProposal(BRAVO, 'b1', 'BRAVO Horn Sectional', 'BRAVO Basement', [{ date: dayKey(5), startTime: '18:00', endTime: '20:00' }, { date: dayKey(6), startTime: '18:00', endTime: '20:00' }], Date.now() - H)]
  ]);
  const s = await startWatchedPage('RS5-dana', [...SHARED, ...OOT_ROSTER], server.origin);
  const { page } = s;
  await openApp(page, q(ALPHA, USERS.dana), server.origin);
  await openProposals(page);
  let c = await waitCard(page, SAME_ID, (x) => x.title === 'ALPHA Garage Session');
  assert.equal(c.owed, 'Still to respond: Blake Alpha, Dana Both');
  await page.waitForFunction(() => { const b = document.querySelector('#tb-cal .proposal-tab-badge'); return b && b.textContent === '1'; }, null, { timeout: 8000 });
  await card(page, SAME_ID).locator('[data-reh-action="vote"]').click();
  await page.waitForSelector('#reh-sheet .reh-vote-row');
  await page.evaluate(() => showMemberActivityModal());
  // Switch bands with both open.
  await page.evaluate((b) => ootSwitchBand(b), BRAVO);
  await page.waitForSelector('#reh-sheet', { state: 'detached', timeout: 5000 });
  assert.equal(await page.evaluate(() => document.getElementById('member-activity-modal').classList.contains('on')), false, 'activity dialog closed');
  c = await waitCard(page, SAME_ID, (x) => x.title === 'BRAVO Horn Sectional', 15000);
  assert.deepEqual(await onlyCardId(page), [SAME_ID]);
  assert.equal(c.owed, 'Still to respond: Finley Bravo, Gray Bravo, Dana Both');
  assert.equal(c.options.length, 2);
  const body = await page.evaluate(() => document.body.innerText);
  for (const m of A_MARKS) assert.ok(!body.includes(m), 'ALPHA text left on screen after switching: ' + m);
  assert.equal(await page.evaluate(() => String(ME)), 'b4');
  await page.waitForFunction(() => { const b = document.querySelector('#tb-cal .proposal-tab-badge'); return b && b.textContent === '1'; }, null, { timeout: 8000 }); // BRAVO's proposal waiting for Dana
  // Vote in BRAVO: only BRAVO's record changes.
  await vote(page, SAME_ID, { 0: 'yes', 1: 'no' });
  await waitCard(page, SAME_ID, (x) => x.count === '2 of 4 responded');
  await page.waitForFunction(() => !document.querySelector('#tb-cal .proposal-tab-badge'), null, { timeout: 5000 });
  assert.deepEqual((await readDoc(testEnv, `bands/${BRAVO}/proposals/${SAME_ID}`)).votes.b4, { o1: 'yes', o2: 'no' });
  assert.ok(!('a3' in (await readDoc(testEnv, `bands/${ALPHA}/proposals/${SAME_ID}`)).votes), 'ALPHA record untouched');
  const act = await activityRows(page);
  assert.deepEqual(act.rows.map((r) => r[0] + ' · ' + r[1]), ['Dana Both · Voted']);
  // And back.
  await page.evaluate((b) => ootSwitchBand(b), ALPHA);
  c = await waitCard(page, SAME_ID, (x) => x.title === 'ALPHA Garage Session', 15000);
  assert.equal(c.count, '1 of 3 responded');
  const body2 = await page.evaluate(() => document.body.innerText);
  for (const m of B_MARKS) assert.ok(!body2.includes(m), 'BRAVO text left on screen: ' + m);
  await assertNoSharedProposalActivity(page, 'RS5');
  assert.deepEqual(await forbiddenSeen(page), []);
  await sharedUnchanged();
  await s.ctx.close();
});

test('RS6 a confirmed rehearsal deleted from Calendar: owner can, member is refused, the proposal then shows Canceled', async () => {
  await resetData([[`bands/${ALPHA}/proposals/${SAME_ID}`, seededProposal(ALPHA, 'a1', 'ALPHA Garage Session', 'ALPHA Loft', [{ date: dayKey(4), startTime: '19:00', endTime: '21:00' }], Date.now() - H, { a2: 'cant', a3: { o1: 'yes' } })]]);
  const avery = await musician('RS6-avery', ALPHA, USERS.avery);
  const dana = await musician('RS6-dana', ALPHA, USERS.dana);
  await openProposals(avery.page);
  await waitCard(avery.page, SAME_ID, (x) => x.count === '3 of 3 responded');
  await avery.page.evaluate((id) => _ootRehStore().confirm(id, 'o1'), SAME_ID);
  // Dana (member) opens the rehearsal from Home; Calendar offers Delete, but the database refuses it.
  const openDrawer = async (page) => {
    await page.click('#tb-home');
    await page.waitForFunction(() => /ALPHA Garage Session/.test(document.getElementById('sc-home').innerText), null, { timeout: 10000 });
    await page.evaluate((eid) => _r535OpenHomeRehearsal(eid), 'reh-' + SAME_ID);
    await page.waitForSelector('#cal-drawer button[aria-label="Delete event"]', { timeout: 8000 });
  };
  await openDrawer(dana.page);
  await dana.page.click('#cal-drawer button[aria-label="Delete event"]');
  await confirmDialog(dana.page, /Delete event\?/);
  await waitForToast(dana.page, (t) => /Not saved — You don't have permission to change this event\./.test(t.text) && isError(t));
  assert.ok(await readDoc(testEnv, `bands/${ALPHA}/events/reh-${SAME_ID}`), 'event still there');
  // Avery (owner) deletes it.
  await openDrawer(avery.page);
  await avery.page.click('#cal-drawer button[aria-label="Delete event"]');
  await confirmDialog(avery.page, /Delete event\?/);
  await waitForToast(avery.page, (t) => t.text === 'Event deleted' && isSuccess(t));
  assert.equal(await readDoc(testEnv, `bands/${ALPHA}/events/reh-${SAME_ID}`), null);
  await openProposals(dana.page);
  const c = await waitCard(dana.page, SAME_ID, (x) => x.status === 'canceled');
  assert.match(c.closed, /^✕ Canceled by Avery Alpha · .* \(removed from Calendar after it was confirmed\)\. Voting is closed and reminders have stopped\.$/);
  const act = await activityRows(dana.page);
  assert.match(act.rows[0].join(' · '), /^Avery Alpha · Canceled rehearsal · canceled the confirmed rehearsal ALPHA Garage Session \(.*\) from Calendar$/);
  for (const s of [avery, dana]) { await assertNoSharedProposalActivity(s.page, 'RS6'); assert.deepEqual(await forbiddenSeen(s.page), []); }
  for (const s of [avery, dana]) await s.ctx.close();
});

test('RL1 legacy (r968): shared single-date proposals and Yes/Maybe/No voting are unchanged; no band paths', async () => {
  await resetData();
  const s = await newMusicianPage('RL1-legacy', server.origin);
  await openApp(s.page, '', server.origin);
  await openProposals(s.page);
  await s.page.waitForSelector('#proposals-list .proposal-card-premium[data-proposal-id="' + SAME_ID + '"]', { timeout: 10000 });
  const text = await s.page.evaluate((id) => document.querySelector('#proposals-list [data-proposal-id="' + id + '"]').innerText, SAME_ID);
  assert.match(text, /SHARED-DECOY room/);
  assert.ok(!(await s.page.$('#proposals-list .reh-card')), 'r968 cards, not band cards');
  await s.page.locator('#proposals-list [data-proposal-id="' + SAME_ID + '"] button', { hasText: 'YES' }).first().click();
  for (let i = 0; i < 40; i++) { const d = await readDoc(testEnv, `proposals/${SAME_ID}`); if (d.responses && d.responses['2'] === 'yes') break; await s.page.waitForTimeout(150); }
  assert.equal((await readDoc(testEnv, `proposals/${SAME_ID}`)).responses['2'], 'yes');
  const top = await s.page.evaluate(() => Object.assign({}, window.__fsTop));
  assert.ok(top.proposals, 'legacy reads the shared proposals');
  assert.ok(!top.bands, 'legacy never touches bands/: ' + JSON.stringify(top));
  await s.ctx.close();
});

test('RS7 whole run: no production traffic, no unexpected hosts, no page errors', () => {
  assertCleanRun({ allowLegacyPush: ['RL1'] });
});
