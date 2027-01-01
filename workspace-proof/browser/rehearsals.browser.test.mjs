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
import { openProposalsMenu, closeProposals } from './journeys.mjs';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, createUser,
  seed, readDoc, waitForDoc, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, newMusicianPage, waitForToast, isSuccess, isError, shot, assertCleanRun,
  startWatchedPage, forbiddenSeen, openApp, toasts
} from './app-page.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const REH = require('../../js/oot-rehearsal.js');
// REMINDER-AWAKE (Dec 24): automatic reminders never go out overnight (9 PM to 9 AM moves to 9 AM), so the simulated
// times below are where a reminder really falls, whatever hour the suite runs at.
const AWAKE = require('../../js/oot-asks.js').awake;

let testEnv, server, browser;

const ALPHA = 'alpha-crew';
const BRAVO = 'bravo-unit';
const SAME_ID = '1700000000001';
const H = 3600 * 1000;
const ROSTER = {
  [ALPHA]: [['a1', 'Avery Alpha'], ['a2', 'Blake Alpha'], ['a3', 'Dana Both']],
  [BRAVO]: [['b1', 'Emery Bravo'], ['b2', 'Finley Bravo'], ['b3', 'Gray Bravo'], ['b4', 'Dana Both'], ['b5', 'Harper Guest']]
};
const USERS = {
  avery: { email: 'a1@alpha.example.test', m: [[ALPHA, 'a1', 'owner']] },
  blake: { email: 'a2@alpha.example.test', m: [[ALPHA, 'a2', 'member']] },
  emery: { email: 'b1@bravo.example.test', m: [[BRAVO, 'b1', 'owner']] },
  finley: { email: 'b2@bravo.example.test', m: [[BRAVO, 'b2', 'admin']] },
  gray: { email: 'b3@bravo.example.test', m: [[BRAVO, 'b3', 'member']] },
  dana: { email: 'dana@example.test', m: [[ALPHA, 'a3', 'member'], [BRAVO, 'b4', 'member']] },
  harper: { email: 'b5@bravo.example.test', m: [[BRAVO, 'b5', 'guest']] }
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
  // Roster profiles carry the membership's role and uid (bandmates read roles from here).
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
    list.forEach(([id, name], i) => w.push([`bands/${band}/members/${id}`, Object.assign({ name, inst: '', color: '#4a9eff', status: 'active', order: i }, prof[band + '/' + id] || {})]));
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
  if (!open) { if (await page.locator('#cal-viewbar .cal-more').count()) await openProposalsMenu(page); else await page.click('.proposals-head'); }
  await page.waitForFunction(() => {
    const el = document.getElementById('proposals-list');
    return el && el.style.display === 'block' && !el.querySelector('[data-reh-state="loading"]') && el.querySelector('.r828-proposal-workspace-head');
  }, null, { timeout: 15000 });
}
const card = (page, id) => page.locator(`#proposals-list .reh-card[data-proposal-id="${id}"]`);
/** The proposal's own ⋮ → Edit proposal / Delete proposal. */
async function cardMenu(page, id, kind) {
  await card(page, id).locator('.reh-more').click();
  await page.locator(`.oot-action-backdrop > .reh-more-menu [data-reh-action="${kind}"]`).click();   // the standard ⋮ sheet (POP-MENUS-NAVY)
}
/** The proposal's ⋮ as a person opens it: its rows, then × closes it. */
async function proposalMenu(page, id) {
  await card(page, id).locator('.reh-more').click();
  const rows = await page.$$eval('.oot-action-backdrop > .reh-more-menu .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim()));
  await page.click('.reh-more-menu .songs-sheet-x');
  return rows;
}
async function cardInfo(page, id) {
  return page.evaluate((pid) => {
    const c = document.querySelector(`#proposals-list .reh-card[data-proposal-id="${pid}"]`);
    if (!c) return null;
    const txt = (sel) => { const e = c.querySelector(sel); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
    return {
      status: c.getAttribute('data-status'), badge: (c.querySelector('.reh-badge') || { getAttribute: () => '' }).getAttribute('data-badge'), title: txt('.reh-title'), count: txt('.reh-count'), owed: txt('.reh-owed'),
      edited: txt('.reh-edited'), closed: txt('.reh-closed'), mine: txt('.reh-mine'), received: txt('.reh-received'), reminders: txt('.reh-reminders'),
      // Vote / Confirm on the card, the proposal's ⋮ (Edit / Cancel, read by proposalMenu), Nudge beside the outstanding names.
      actions: [...['.reh-actions', '.reh-more-wrap', '.reh-nudge-slot'].flatMap((g) => Array.from(c.querySelectorAll(g + ' [data-reh-action], ' + g + ' .reh-more'))).map((b) => b.matches('.reh-more') ? '⋮' : Array.from(b.children).map((x) => x.textContent.trim()).join(' ').replace(/^🔔 Nudge \d+ members?$/, '🔔 Nudge'))],
      nudge: txt('.reh-nudge-slot'), cantAll: txt('.reh-cant-all'), nudges: txt('.reh-nudges'),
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
  // REH-CLOSE-ASKS: nothing typed, × just closes; something typed, it asks, and Keep editing keeps it.
  await page.click('#reh-sheet [aria-label="Close"]'); await page.waitForSelector('#reh-sheet', { state: 'detached' });
  await page.click('#proposals-list .r828-proposal-add-btn'); await page.waitForSelector('#reh-sheet .reh-field-title');
  await page.fill('#reh-sheet .reh-field-title', 'ALPHA Garage Session');
  await page.click('#reh-sheet [aria-label="Close"]'); await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /You haven’t posted this rehearsal proposal yet\./);
  await page.click('#app-confirm-cancel'); await page.waitForSelector('#app-confirm', { state: 'hidden' });
  assert.equal(await page.inputValue('#reh-sheet .reh-field-title'), 'ALPHA Garage Session');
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
  assert.deepEqual(c.actions, ['🗳 Change vote', '✓ Confirm rehearsal', '⋮', '🔔 Nudge']);
  assert.deepEqual(await proposalMenu(page, id), ['Edit proposal', 'Re-propose to 2 people', 'Delete proposal'], 'the proposal ⋮: Edit, Re-propose (to the two who owe) and Delete (REH-DELETE)');
  assert.match(c.reminders, /^Automatic reminders \(24 h after proposing, then every 10 h, never overnight\): next one goes to Blake Alpha/);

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
  assert.ok(!c.actions.includes('🔔 Nudge'));
  await shot(page, 'rs1-all-responded');

  // Confirm the first date; tapping twice still makes one rehearsal.
  await card(page, id).locator('[data-reh-action="confirm"]').click();
  await page.waitForSelector('#reh-sheet .reh-confirm-option');
  await page.locator('#reh-sheet .reh-confirm-option').first().click();
  const msg = await confirmDialog(page, /Confirm rehearsal\?/);
  assert.match(msg, /Conflicts on this date:\nBlake Alpha — Can't make any of the dates\n\nYou can still confirm it\./);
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
  await closeProposals(blake.page);
  await blake.page.click('#tb-home');
  await blake.page.waitForFunction(() => /ALPHA Garage Session/.test(document.getElementById('sc-home').innerText), null, { timeout: 10000 });
  await shot(blake.page, 'rs1-home');
  await blake.page.evaluate((eid) => _r535OpenHomeRehearsal(eid), 'reh-' + id);
  await blake.page.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return d && /ALPHA Garage Session/.test(d.innerText); }, null, { timeout: 8000 });
  await shot(blake.page, 'rs1-calendar-drawer');

  // Band activity: the right musician and action for each step.
  const act = await activityRows(page);
  assert.equal(act.title, 'Band activity');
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

test('RS2 BRAVO: admin edits a member\'s proposal (answers kept for the unchanged date), owner deletes it; a member\'s override is refused', async () => {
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
  assert.deepEqual(c.actions, ['🗳 Vote', '✓ Confirm rehearsal', '⋮']);
  assert.deepEqual(await proposalMenu(finley.page, SAME_ID), ['Edit proposal', 'Delete proposal'], 'an admin\'s proposal ⋮: Edit and Delete');
  await cardMenu(finley.page, SAME_ID, 'edit');
  await finley.page.waitForSelector('#reh-sheet .reh-date-row');
  await finley.page.fill('#reh-sheet .reh-field-location', 'BRAVO Basement B');
  await finley.page.fill('#reh-sheet .reh-date-row >> nth=1 >> .reh-startTime', '19:00');
  await finley.page.fill('#reh-sheet .reh-date-row >> nth=1 >> .reh-endTime', '21:00');
  await finley.page.click('#reh-sheet .reh-save-proposal');
  const dlg = await confirmDialog(finley.page, /Save changes\?/);
  assert.match(dlg, /Changed .* 6:00 PM–8:00 PM → .* 7:00 PM–9:00 PM/);
  assert.match(dlg, /Location: BRAVO Basement → BRAVO Basement B/);
  assert.match(dlg, /These bandmates will need to respond again: Dana Both, Emery Bravo, Gray Bravo\. Answers for unchanged dates are kept\./);
  await waitForToast(finley.page, (t) => /Proposal updated — 3 need to respond again/.test(t.text) && isSuccess(t));
  c = await waitCard(dana.page, SAME_ID, (x) => x.edited.includes('Finley'));
  assert.equal(c.count, '0 of 4 responded');
  assert.match(c.edited, /^✎ Edited by Finley Bravo · .*: Changed .* → .*; Location: BRAVO Basement → BRAVO Basement B Needs a new response from: Dana Both, Emery Bravo, Gray Bravo$/);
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

  // Emery (owner) deletes Gray's proposal (REH-DELETE: Cancel proposal is retired; Delete removes it, votes and all).
  await openProposals(emery.page);
  await waitCard(emery.page, SAME_ID, (x) => x.count === '1 of 4 responded');
  await cardMenu(emery.page, SAME_ID, 'delete');
  await confirmDialog(emery.page, /Delete BRAVO Horn Sectional\?\nDana has already voted\.[\s\S]*It disappears for the whole band, votes and all\. This can’t be undone\./);
  await waitForToast(emery.page, (t) => t.text === 'Proposal deleted · it’s gone for the whole band' && isSuccess(t));
  await dana.page.waitForFunction((id) => !document.querySelector(`#proposals-list .reh-card[data-proposal-id="${id}"]`), SAME_ID, { timeout: 15000 });
  await shot(dana.page, 'rs2-deleted');
  const late = await dana.page.evaluate(async (id) => { try { await _ootRehStore().vote(id, 'cant'); return 'ok'; } catch (e) { return e.code; } }, SAME_ID);
  assert.equal(late, 'missing', 'a late vote finds it gone');
  assert.equal(await readDoc(testEnv, `bands/${BRAVO}/proposals/${SAME_ID}`), null, 'gone from the database, votes and all');
  assert.deepEqual(await listDocs(testEnv, `bands/${BRAVO}/reminders`), {}, 'no reminders after delete');

  const act = await activityRows(emery.page);
  assert.deepEqual(act.rows.map((r) => r[0] + ' · ' + r[1]).reverse(), ['Finley Bravo · Edited proposal', 'Dana Both · Voted', 'Emery Bravo · Deleted proposal']);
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
  assert.deepEqual(preview, { count: '3 people haven\'t responded', names: 'Dana Both, Finley Bravo, Gray Bravo', btn: '🔔 Send nudge to 3' });
  await shot(emery.page, 'rs3-remind-preview');
  // Dana answers while the preview is open.
  await openProposals(dana.page);
  await vote(dana.page, SAME_ID, 'cant');
  await waitCard(emery.page, SAME_ID, (x) => x.count === '2 of 4 responded');
  // Double tap Send.
  await emery.page.locator('#reh-sheet .reh-send-reminders').dblclick();
  const t = await waitForToast(emery.page, (x) => x.text.startsWith('Nudge sent'));
  assert.equal(t.text, 'Nudge sent to Finley Bravo, Gray Bravo · Skipped Dana Both (already responded) (in the app; phone alerts aren\'t set up in this version)');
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
  // Avery's phone reads 9:30 AM today (waking hours, so the 24 h and 10 h marks aren't moved to the morning).
  const N = new Date(); N.setHours(9, 30, 0, 0);
  const proposedAt = +N - 24 * H + 3 * 60 * 1000; // due in 3 minutes
  await resetData([[`bands/${ALPHA}/proposals/${SAME_ID}`, seededProposal(ALPHA, 'a1', 'ALPHA Garage Session', 'ALPHA Loft', [{ date: dayKey(3), startTime: '19:00', endTime: '21:00' }], proposedAt)]]);
  const avery = await musician('RS4-avery', ALPHA, USERS.avery, { clock: +N });
  // Every phone in this story reads the same morning: any bandmate's open app sends due reminders, so a phone on the
  // real clock (after 9:33 AM) would send Blake's reminder before Avery's 24 h mark (it failed by time of day).
  const dana = await musician('RS4-dana', ALPHA, USERS.dana, { clock: +N });
  await openProposals(avery.page);
  let c = await waitCard(avery.page, SAME_ID, (x) => x.count === '1 of 3 responded');
  assert.match(c.reminders, /next one goes to Blake Alpha · /);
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
  assert.match(c.reminders, /next one goes to Blake Alpha · .* · 1 sent so far\.$/);
  // Another hour: still one reminder (the next is due 10 h after the first).
  await avery.page.clock.fastForward('01:00:00');
  await avery.page.waitForTimeout(1500);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${ALPHA}/reminders`)).length, 1);
  // Blake receives it in the app.
  const blake = await musician('RS4-blake', ALPHA, USERS.blake, { clock: +N + 90 * 60 * 1000 });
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
  c = await waitCard(page, SAME_ID, (x) => x.title === 'BRAVO Horn Sectional' && x.owed === 'Still to respond: Dana Both, Finley Bravo, Gray Bravo', 15000);   // the roster arrives after the card: wait for both
  assert.deepEqual(await onlyCardId(page), [SAME_ID]);
  assert.equal(c.owed, 'Still to respond: Dana Both, Finley Bravo, Gray Bravo');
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
  c = await waitCard(page, SAME_ID, (x) => x.title === 'ALPHA Garage Session' && x.count === '1 of 3 responded', 15000);   // the roster arrives after the card: wait for both
  assert.equal(c.count, '1 of 3 responded');
  const body2 = await page.evaluate(() => document.body.innerText);
  for (const m of B_MARKS) assert.ok(!body2.includes(m), 'BRAVO text left on screen: ' + m);
  await assertNoSharedProposalActivity(page, 'RS5');
  assert.deepEqual(await forbiddenSeen(page), []);
  await sharedUnchanged();
  await s.ctx.close();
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

/** Opens a confirmed rehearsal from Home into the Calendar drawer. */
async function openRehearsalDrawer(page, eventId, title) {
  await closeProposals(page);
  await page.click('#tb-home');
  await page.waitForFunction((t) => new RegExp(t).test(document.getElementById('sc-home').innerText), title, { timeout: 10000 });
  await page.evaluate((eid) => _r535OpenHomeRehearsal(eid), eventId);
  await page.waitForFunction((t) => { const d = document.getElementById('cal-drawer'); return d && new RegExp(t).test(d.innerText); }, title, { timeout: 8000 });
}
const noticeIds = async (page) => page.evaluate(() => { const o = document.getElementById('reh-notice'); return o ? Array.from(o.querySelectorAll('.reh-notice-item')).map((x) => x.innerText.replace(/\s+/g, ' ').trim()) : []; });

test('RS6 Cancel rehearsal on Calendar: details first, from two devices at once, one notice per bandmate (offline too), labelled with its band; the event stays marked canceled (Dec 9)', async () => {
  await resetData([
    [`bands/${ALPHA}/proposals/${SAME_ID}`, seededProposal(ALPHA, 'a1', 'ALPHA Garage Session', 'ALPHA Loft', [{ date: dayKey(4), startTime: '19:00', endTime: '21:00' }], Date.now() - H, { a2: { o1: 'yes' }, a3: { o1: 'yes' } })],
    [`bands/${BRAVO}/proposals/${SAME_ID}`, seededProposal(BRAVO, 'b1', 'BRAVO Horn Sectional', 'BRAVO Basement', [{ date: dayKey(5), startTime: '18:00', endTime: '20:00' }], Date.now() - H)]
  ]);
  const phone = await musician('RS6-avery-phone', ALPHA, USERS.avery);
  await phone.page.waitForFunction(() => _ootRehStore().status() === 'ready', null, { timeout: 15000 });
  await phone.page.evaluate((id) => _ootRehStore().confirm(id, 'o1'), SAME_ID);
  const EV = 'reh-' + SAME_ID;
  const tablet = await musician('RS6-avery-tablet', ALPHA, USERS.avery);
  const blake = await musician('RS6-blake', ALPHA, USERS.blake);
  // Blake (member): the rehearsal is on Home and Calendar, with no Cancel or Delete for him.
  await openRehearsalDrawer(blake.page, EV, 'ALPHA Garage Session');
  // The event's own ⋮ holds Cancel rehearsal (owners/admins); a member's ⋮ only shares.
  await blake.page.click('#cal-drawer .cal-ev-kebab');
  assert.deepEqual(await blake.page.$$eval('.cal-ev-menu .cal-ev-item .songs-sheet-btn-label', (els) => els.map((e) => e.innerText.trim())), ['Share rehearsal'], 'members: Share only (no Cancel, no Delete)');
  await blake.page.click('#cal-ev-sheet .songs-sheet-x');
  assert.equal(await blake.page.$('#cal-drawer .cal-ev-edit'), null, 'nor Edit');
  assert.equal(await blake.page.$('#cal-drawer button[aria-label="Delete event"]'), null);
  // Avery opens it on two devices; both show the labeled action and the details before confirming.
  for (const d of [phone, tablet]) {
    await openRehearsalDrawer(d.page, EV, 'ALPHA Garage Session');
    assert.equal(await d.page.$('#cal-drawer button[aria-label="Delete event"]'), null);
    await d.page.click('#cal-drawer .cal-ev-kebab');
    await d.page.waitForSelector('.cal-ev-menu .reh-cal-cancel');
    assert.equal(await d.page.$('.cal-ev-menu .cal-ev-delete'), null, 'confirmed from a proposal: canceled, not deleted');
    assert.match((await d.page.locator('.cal-ev-menu .reh-cal-cancel').innerText()).replace(/\s+/g, ' ').trim(), /^Cancel rehearsal… Stays on the calendar as canceled; tells the band$/);
    await d.page.click('.cal-ev-menu .reh-cal-cancel');
    await d.page.waitForSelector('#oot-rc .rc-save', { state: 'visible' });
    const txt = (await d.page.innerText('#oot-rc')).replace(/\s+/g, ' ');
    assert.match(txt, /^Cancel rehearsal (× )?ALPHA Garage Session · \w{3}, \w{3} \d+ · 7:00 PM–9:00 PM · ALPHA Loft ALPHA Crew It stays on the calendar marked Canceled\. .* (Who needs to know|WHO NEEDS TO KNOW) All 2 bandmates Select all Select none Blake Alpha Dana Both Cancel rehearsal and notify 2$/);
  }
  await shot(phone.page, 'rs6-cancel-rehearsal-sheet');
  // Both tap Cancel rehearsal at the same moment.
  await Promise.all([phone.page.click('#oot-rc .rc-save'), tablet.page.click('#oot-rc .rc-save')]);
  const said = (t) => /^(Rehearsal canceled|This rehearsal was already canceled)/.test(t.text);
  const t1 = await waitForToast(phone.page, said, 15000);
  const t2 = await waitForToast(tablet.page, said, 15000);
  assert.deepEqual([t1.text, t2.text].map((x) => x.replace(/ in the app.*$/, '')).sort(), ['Rehearsal canceled — notice sent to 2', 'This rehearsal was already canceled — nothing more to do.']);
  const notices = await listDocs(testEnv, `bands/${ALPHA}/gigNotices`);
  assert.deepEqual(Object.values(notices).map((n) => [n.to, n.eventType, n.title, n.gigId]).sort(), [['a2', 'rehearsal', 'ALPHA Garage Session is canceled', EV], ['a3', 'rehearsal', 'ALPHA Garage Session is canceled', EV]], 'exactly one notice per bandmate');
  assert.deepEqual(await listDocs(testEnv, `bands/${ALPHA}/notices`), {}, 'no second (old-style) notice');
  assert.equal((await readDoc(testEnv, `bands/${ALPHA}/events/${EV}`)).canceled, true, 'kept on the Calendar, marked canceled');
  // Blake (online): the notice on Home right away; the day card says CANCELED; Home's pill says so too.
  await closeProposals(blake.page);
  await blake.page.click('#tb-home');
  await blake.page.waitForFunction(() => /ALPHA Garage Session is canceled/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 10000 });
  await blake.page.waitForFunction(() => { const p = document.querySelector('#oot-twin .oot-pill-reh'); return p && p.getAttribute('data-state') === 'canceled'; }, null, { timeout: 10000 });
  await shot(blake.page, 'rs6-cancel-notice');
  await openRehearsalDrawer(blake.page, EV, 'ALPHA Garage Session');
  assert.match(await blake.page.innerText('#cal-drawer .cal-event-title'), /CANCELED/);
  // The proposal keeps its canceled status and history.
  await openProposals(blake.page);
  const c = await waitCard(blake.page, SAME_ID, (x) => x.status === 'canceled');
  assert.match(c.closed, /^✕ Canceled by Avery Alpha · .* \(after it was confirmed; it stays on the Calendar marked canceled\)\./);
  assert.deepEqual(c.actions, []);
  const p = await readDoc(testEnv, `bands/${ALPHA}/proposals/${SAME_ID}`);
  assert.deepEqual([p.status, p.confirmedOptionId, p.canceledRehearsal.location, p.votes.a2], ['canceled', 'o1', 'ALPHA Loft', { o1: 'yes' }]);
  // Dana was offline. She opens ALPHA later: the notice is on Home. (Shortcut: this file signs in through the test
  // link, which has no account band list, so notices follow the band on screen; a notice from another band, labelled
  // with that band, is walked with a real sign-in in gigchange GC1.)
  const dana = await musician('RS6-dana', ALPHA, USERS.dana);
  await dana.page.waitForFunction(() => /ALPHA Garage Session is canceled/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  // Opening it opens the rehearsal, where Got it acknowledges it once.
  await dana.page.click('#oot-home-notices');
  await dana.page.click('#oot-notice-sheet .ns-open');
  await dana.page.waitForSelector('#gig-detail-modal.on #oot-rc-box .rc-ack', { timeout: 20000 });
  await dana.page.click('#oot-rc-box .rc-ack');
  await waitForDoc(testEnv, `bands/${ALPHA}/gigNotices/${Object.keys(notices).find((k) => k.endsWith('__a3'))}`, (d) => d && typeof d.ackAt === 'number');
  // Next time she opens the app (another device too) it is not shown again.
  const dana2 = await musician('RS6-dana-again', ALPHA, USERS.dana);
  await dana2.page.waitForFunction(() => _ootRehStore().status() === 'ready', null, { timeout: 15000 });
  await dana2.page.waitForTimeout(1500);
  assert.equal(await dana2.page.locator('#oot-home-notices').count(), 0);
  const act = await activityRows(blake.page);
  assert.match(act.rows[0].join(' · '), /^Avery Alpha · Canceled rehearsal · canceled the confirmed rehearsal ALPHA Garage Session \(.* · 7:00 PM–9:00 PM\) · notified 2$/);
  assert.equal(act.rows.filter((r) => r[1] === 'Canceled rehearsal').length, 1);
  for (const s of [phone, tablet, blake, dana, dana2]) { await assertNoSharedProposalActivity(s.page, 'RS6'); }
  for (const s of [phone, tablet, blake, dana, dana2]) await s.ctx.close();
});

test('RS8 "Still to respond" follows the membership while a proposal is open (guest, promotion, removal), everywhere', async () => {
  const OPTS = [{ date: dayKey(6), startTime: '18:00', endTime: '20:00' }];
  await resetData([[`bands/${BRAVO}/proposals/${SAME_ID}`, seededProposal(BRAVO, 'b1', 'BRAVO Horn Sectional', 'BRAVO Basement', OPTS, Date.now() - H, { b4: 'cant' })]]);
  const emery = await musician('RS8-emery', BRAVO, USERS.emery);
  const harper = await musician('RS8-harper', BRAVO, USERS.harper);
  await openProposals(emery.page);
  let c = await waitCard(emery.page, SAME_ID, (x) => x.count === '2 of 4 responded');
  assert.equal(c.owed, 'Still to respond: Finley Bravo, Gray Bravo', 'the guest is not listed; Dana answered "can\'t"');
  assert.deepEqual(Object.keys(c.options[0].people).sort(), ['b1', 'b2', 'b3', 'b4']);
  const preview = async () => {
    await card(emery.page, SAME_ID).locator('[data-reh-action="remind"]').click();
    await emery.page.waitForSelector('#reh-sheet .reh-remind-preview');
    const v = await emery.page.evaluate(() => [document.querySelector('#reh-sheet .reh-remind-count').innerText, document.querySelector('#reh-sheet .reh-remind-names').innerText]);
    await emery.page.click('#reh-sheet button[aria-label="Close"]');
    return v;
  };
  assert.deepEqual(await preview(), ['2 people haven\'t responded', 'Finley Bravo, Gray Bravo']);
  // Harper (guest): no proposals, no badge, no "response needed".
  await closeProposals(harper.page);
  await harper.page.click('#tb-cal');
  await harper.page.waitForTimeout(800);
  assert.equal(await harper.page.$('#tb-cal .proposal-tab-badge'), null);
  // Emery promotes Harper to member while the proposal is open.
  await emery.page.evaluate((uid) => _ootSetlistStore().session().setMemberRole(uid, 'member'), USERS.harper.uid);
  c = await waitCard(emery.page, SAME_ID, (x) => x.count === '2 of 5 responded');
  assert.equal(c.owed, 'Still to respond: Finley Bravo, Gray Bravo, Harper Guest');
  assert.deepEqual(await preview(), ['3 people haven\'t responded', 'Finley Bravo, Gray Bravo, Harper Guest']);
  // Harper reopens the app: now she can vote and sees the badge.
  await harper.ctx.close();
  const harper2 = await musician('RS8-harper-member', BRAVO, USERS.harper);
  await harper2.page.waitForFunction(() => { const b = document.querySelector('#tb-cal .proposal-tab-badge'); return b && b.textContent === '1'; }, null, { timeout: 10000 });
  await openProposals(harper2.page);
  assert.deepEqual((await waitCard(harper2.page, SAME_ID, (x) => x.count === '2 of 5 responded')).actions, ['🗳 Vote']);
  // Emery removes Gray from the band.
  await emery.page.evaluate((uid) => _ootSetlistStore().session().setMemberRole(uid, null, 'removed'), USERS.gray.uid);
  c = await waitCard(emery.page, SAME_ID, (x) => x.count === '2 of 4 responded');
  assert.equal(c.owed, 'Still to respond: Finley Bravo, Harper Guest');
  assert.deepEqual(Object.keys(c.options[0].people).sort(), ['b1', 'b2', 'b4', 'b5']);
  assert.deepEqual(await preview(), ['2 people haven\'t responded', 'Finley Bravo, Harper Guest']);
  // Automatic reminders (backend, 25 h later) use the same list: Finley and Harper only.
  const tick = await schedulerTick(AWAKE(Date.now() - H + 24 * H) + H);
  assert.deepEqual(tick.sent.filter((x) => x.bandId === BRAVO).map((x) => x.memberId).sort(), ['b2', 'b5']);
  // Harper answers; the badge clears and the count updates everywhere.
  await vote(harper2.page, SAME_ID, { 0: 'yes' });
  await harper2.page.waitForFunction(() => !document.querySelector('#tb-cal .proposal-tab-badge'), null, { timeout: 8000 });
  c = await waitCard(emery.page, SAME_ID, (x) => x.count === '3 of 4 responded');
  assert.equal(c.owed, 'Still to respond: Finley Bravo');
  for (const s of [emery, harper2]) { await assertNoSharedProposalActivity(s.page, 'RS8'); assert.deepEqual(await forbiddenSeen(s.page), []); }
  for (const s of [emery, harper2]) await s.ctx.close();
});

/** The backend scheduler entry point, invoked as Cloud Scheduler would, at `nowMs`. */
async function schedulerTick(nowMs) {
  const env = { OOT_BAND_REMINDER_SCHEDULE: '1', OOT_BAND_REMINDER_EMULATOR: '1', OOT_EMULATOR_PROJECT: PROJECT_ID };
  const saved = {};
  for (const [k, v] of Object.entries(env)) { saved[k] = process.env[k]; process.env[k] = v; }
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || `${FIRESTORE.host}:${FIRESTORE.port}`;
  try {
    const indexPath = require.resolve('../../functions/index.js');
    delete require.cache[indexPath];
    const fns = require(indexPath);
    assert.equal(typeof fns.bandRehearsalReminderSweepScheduled, 'function', 'scheduled export present when the flag is set');
    return await fns.bandRehearsalReminderSweepScheduled.run({ scheduleTime: new Date(nowMs).toISOString() });
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

test('RS9 automatic reminders with every browser closed: the scheduler sends, the musician finds it on reopening; no duplicates; none for canceled or confirmed', async () => {
  const T = Date.now() - 2 * H;
  const OPTS = [{ date: dayKey(5), startTime: '19:00', endTime: '21:00' }];
  const canceled = Object.assign(seededProposal(BRAVO, 'b1', 'BRAVO Horn Sectional', 'BRAVO Basement', OPTS, T), { id: '1700000000002', status: 'canceled', canceledBy: 'b1', canceledAt: T + 1 });
  const confirmed = Object.assign(seededProposal(BRAVO, 'b1', 'BRAVO Horn Sectional', 'BRAVO Basement', OPTS, T), { id: '1700000000003', status: 'confirmed', confirmedBy: 'b1', confirmedAt: T + 1, confirmedOptionId: 'o1', confirmedEventId: 'reh-1700000000003' });
  await resetData([
    [`bands/${ALPHA}/proposals/${SAME_ID}`, seededProposal(ALPHA, 'a1', 'ALPHA Garage Session', 'ALPHA Loft', OPTS, T, { a3: { o1: 'maybe' } })],
    [`bands/${BRAVO}/proposals/${SAME_ID}`, seededProposal(BRAVO, 'b1', 'BRAVO Horn Sectional', 'BRAVO Basement', OPTS, T, { b2: 'cant' })],
    [`bands/${BRAVO}/proposals/1700000000002`, canceled],
    [`bands/${BRAVO}/proposals/1700000000003`, confirmed]
  ]);
  // No browser is open. Default deploy: the band reminder job is not exported.
  const prodPath = require.resolve('../../functions/index.js');
  delete require.cache[prodPath];
  const saved = process.env.OOT_BAND_REMINDER_SCHEDULE; delete process.env.OOT_BAND_REMINDER_SCHEDULE;
  assert.equal(require(prodPath).bandRehearsalReminderSweepScheduled, undefined, 'not scheduled in a default deploy');
  if (saved !== undefined) process.env.OOT_BAND_REMINDER_SCHEDULE = saved;
  // 23 h later: nothing due.
  let r = await schedulerTick(T + 23 * H);
  assert.deepEqual([r.ran, r.via, r.push, r.scanned, r.sent.length], [true, 'emulator', 'disabled', 2, 0], 'scans only the two open proposals');
  // 24 h + 1 min later (simulated): ALPHA Blake, BRAVO Gray and Dana. Not Dana in ALPHA (answered), not Finley (can't), not the guest.
  const D1 = AWAKE(T + 24 * H) + 60 * 1000;
  r = await schedulerTick(D1);
  assert.deepEqual(r.sent.map((x) => [x.bandId, x.memberId, x.notificationId, x.push]).sort(), [
    [ALPHA, 'a2', `reh-${SAME_ID}-a2-r1`, 'disabled'], [BRAVO, 'b3', `reh-${SAME_ID}-b3-r1`, 'disabled'], [BRAVO, 'b4', `reh-${SAME_ID}-b4-r1`, 'disabled']
  ]);
  // The scheduler retries the same tick: no duplicates.
  r = await schedulerTick(D1);
  assert.equal(r.sent.length, 0);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${ALPHA}/reminders`)).length, 1);
  assert.deepEqual(Object.keys(await listDocs(testEnv, `bands/${BRAVO}/reminders`)).sort(), [`reh-${SAME_ID}-b3-r1`, `reh-${SAME_ID}-b4-r1`], 'nothing for the canceled or confirmed proposals');
  const out = await readDoc(testEnv, `bands/${ALPHA}/reminders/reh-${SAME_ID}-a2-r1`);
  assert.deepEqual([out.to, out.mode, out.createdBy, out.push], ['a2', 'auto', 'backend-scheduler', 'disabled']);
  // Blake opens the app: the reminder is waiting.
  const blake = await musician('RS9-blake', ALPHA, USERS.blake);
  await blake.page.waitForFunction(() => /Reminder: Rehearsal proposal waiting for your response/.test(document.getElementById('app-banner-title').innerText), null, { timeout: 15000 });
  await shot(blake.page, 'rs9-reminder-on-reopen');
  await openProposals(blake.page);
  const c = await waitCard(blake.page, SAME_ID, (x) => !!x.received);
  assert.match(c.received, /^🔔 Reminder received /);
  // Dana opens ALPHA (she answered there): no reminder. In BRAVO she has one.
  const dana = await musician('RS9-dana', ALPHA, USERS.dana);
  await dana.page.waitForFunction(() => _ootRehStore().status() === 'ready', null, { timeout: 15000 });
  await dana.page.waitForTimeout(1500);
  assert.ok(!/Reminder:/.test(await dana.page.evaluate(() => document.getElementById('app-banner-title').innerText)), 'no reminder in ALPHA');
  await dana.page.evaluate((b) => ootSwitchBand(b), BRAVO);
  await dana.page.waitForFunction(() => /Reminder: Rehearsal proposal waiting for your response/.test(document.getElementById('app-banner-title').innerText), null, { timeout: 15000 });
  // Finley ("can't") gets none.
  const finley = await musician('RS9-finley', BRAVO, USERS.finley);
  await finley.page.waitForFunction(() => _ootRehStore().status() === 'ready', null, { timeout: 15000 });
  await finley.page.waitForTimeout(1500);
  assert.deepEqual(await finley.page.evaluate(() => _ootRehStore().reminders()), []);
  for (const s of [blake, dana, finley]) { await assertNoSharedProposalActivity(s.page, 'RS9'); }
  for (const s of [blake, dana, finley]) await s.ctx.close();
  // 10 h after the first reminder, a second one; still none for the others.
  r = await schedulerTick(AWAKE(D1 + 10 * H) + 60 * 1000);
  assert.deepEqual(r.sent.map((x) => x.notificationId).sort(), [`reh-${SAME_ID}-a2-r2`, `reh-${SAME_ID}-b3-r2`, `reh-${SAME_ID}-b4-r2`]);
});

test('RS10 conflicts are shown before confirming (can\'t, maybe, no answer, marked unavailable); a vote never cancels', async () => {
  const OPTS = [{ date: dayKey(4), startTime: '19:00', endTime: '21:00' }, { date: dayKey(5), startTime: '19:00', endTime: '21:00' }];
  await resetData([
    [`bands/${ALPHA}/proposals/${SAME_ID}`, seededProposal(ALPHA, 'a1', 'ALPHA Garage Session', 'ALPHA Loft', OPTS, Date.now() - H)],
    [`bands/${ALPHA}/events/1700000000555`, { id: 1700000000555, type: 'blackout', date: dayKey(4), title: 'Dana — family visit', memberId: 'a3', memberName: 'Dana Both' }]
  ]);
  const blake = await musician('RS10-blake', ALPHA, USERS.blake);
  const avery = await musician('RS10-avery', ALPHA, USERS.avery);
  await openProposals(blake.page);
  // Blake: Maybe / Yes, then changes to "can't make any" and back — the proposal stays open each time.
  await vote(blake.page, SAME_ID, { 0: 'maybe', 1: 'yes' });
  await vote(blake.page, SAME_ID, 'cant');
  assert.equal((await waitCard(blake.page, SAME_ID, (x) => x.options[0].people.a2 === 'no')).status, 'open');
  await vote(blake.page, SAME_ID, { 0: 'maybe', 1: 'no' });
  assert.equal((await readDoc(testEnv, `bands/${ALPHA}/proposals/${SAME_ID}`)).status, 'open', 'votes never cancel the proposal');
  await openProposals(avery.page);
  await waitCard(avery.page, SAME_ID, (x) => x.options[0].people.a2 === 'maybe' && x.options[1].people.a2 === 'no');
  await card(avery.page, SAME_ID).locator('[data-reh-action="confirm"]').click();
  await avery.page.waitForSelector('#reh-sheet .reh-confirm-option');
  const sheet = await avery.page.$$eval('#reh-sheet .reh-confirm-option', (els) => els.map((e) => Array.from(e.querySelectorAll('.reh-conflict')).map((x) => x.innerText)));
  assert.deepEqual(sheet, [
    ['Blake Alpha — Voted Maybe', 'Dana Both — Unavailable all day · No answer yet'],
    ['Blake Alpha — Voted Can\'t', 'Dana Both — No answer yet']
  ]);
  await shot(avery.page, 'rs10-confirm-conflicts');
  // Choosing the first date anyway: the dialog repeats the names and reasons; it can still be confirmed.
  await avery.page.locator('#reh-sheet .reh-confirm-option').first().click();
  const msg = await confirmDialog(avery.page, /Confirm rehearsal\?/);
  assert.match(msg, /Conflicts on this date:\nBlake Alpha — Voted Maybe\nDana Both — Unavailable all day · No answer yet\n\nYou can still confirm it\./);
  await waitForToast(avery.page, (t) => t.text.startsWith('Rehearsal confirmed') && isSuccess(t));
  assert.ok(await readDoc(testEnv, `bands/${ALPHA}/events/reh-${SAME_ID}`));
  for (const s of [blake, avery]) await s.ctx.close();
});

/** Display mode on Home ⋮, switched the way a musician does it. */
async function setTheme(page, want) {
  if ((await page.evaluate(() => document.body.classList.contains('light'))) === (want === 'light')) return;   // read-only probe
  await closeProposals(page);
  await page.click('#tb-home');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((l) => document.body.classList.contains('light') === l, want === 'light');
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
  // MENU-RETURN-FLASH: Home ⋮ comes back as Display mode closes; its ×, as a person would.
  const back = page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x');
  await back.first().waitFor({ state: 'visible', timeout: 2000 }).catch(() => {});
  if (await back.count()) await back.last().click().catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.oot-action-backdrop[data-oot-returned]'), null, { timeout: 3000 }).catch(() => {});
}

// PROPOSAL-NEVER-CLOSES. Shortcut a customer can't take: the proposal is seeded with dates that
// have already passed (a real band reaches this state by waiting); everything after is tapped.
test('RS11 every date passed with none confirmed: "Expired: no date confirmed" in history; no vote, nudge, dot, Vote needed or reminder (dark and light)', async () => {
  const proposedAt = Date.now() - 6 * 24 * H;
  const opts = [{ date: dayKey(-2), startTime: '19:00', endTime: '21:00' }, { date: dayKey(-1), startTime: '19:00', endTime: '21:00' }];
  await resetData([[`bands/${ALPHA}/proposals/${SAME_ID}`, seededProposal(ALPHA, 'a1', 'ALPHA Garage Session', 'ALPHA Loft', opts, proposedAt, { a3: { o1: 'yes', o2: 'maybe' } })]]);
  const noon = new Date(); noon.setHours(12, 0, 0, 0);   // waking hours, so "sends nothing" is because it expired, not the night
  const avery = await musician('RS11-avery', ALPHA, USERS.avery, { clock: +noon });
  await openProposals(avery.page);
  let c = await waitCard(avery.page, SAME_ID, (x) => x.status === 'expired');
  assert.equal(c.badge, 'EXPIRED');
  assert.equal(c.count, '2 of 3 responded');
  assert.match(c.closed, /^\S* ?Expired: no date confirmed\. Every date passed before one was confirmed\. Voting is closed and reminders have stopped\. To try again, tap \+ New proposal\.$/);
  assert.deepEqual(c.actions, ['⋮'], 'no Vote, Confirm or Nudge on an expired proposal; the leader\'s ⋮ holds Delete proposal (RS13)');
  assert.equal(c.owed, '', 'no "Still to respond" line once it has expired');
  assert.equal(c.reminders, 'Reminders stopped — every date has passed.');
  // It is listed under history, after "No open proposals".
  const layout = await avery.page.evaluate((pid) => {   // read-only probe of the list order
    const list = document.getElementById('proposals-list');
    return Array.from(list.querySelectorAll('.r828-proposals-empty, .reh-history-head, .reh-card')).map((e) => e.classList.contains('reh-card') ? 'card:' + e.getAttribute('data-proposal-id') : e.textContent.trim());
  }, SAME_ID);
  assert.deepEqual(layout, ['No open proposals. Tap + New proposal to suggest rehearsal dates.', 'History · confirmed, canceled and expired', 'card:' + SAME_ID]);
  await shot(avery.page, 'RS11-expired-dark');
  // No red dot on Calendar ⋮ and no "Vote needed" or ready-to-confirm button.
  await closeProposals(avery.page);
  await avery.page.click('#tb-cal'); await avery.page.waitForSelector('#sc-cal.on');
  assert.equal(await avery.page.locator('#cal-viewbar .cal-more').getAttribute('data-due'), null);
  assert.equal(await avery.page.locator('#cal-viewbar .cal-propbtn, #cal-viewbar .cal-propcircle').count(), 0);
  // The half-hourly reminder check runs and sends nothing.
  await avery.page.clock.fastForward('30:00');
  await avery.page.waitForTimeout(2000);
  assert.deepEqual(await listDocs(testEnv, `bands/${ALPHA}/reminders`), {}, 'no reminder for an expired proposal');
  // Light: same card, readable.
  await setTheme(avery.page, 'light');
  await openProposals(avery.page);
  c = await waitCard(avery.page, SAME_ID, (x) => x.status === 'expired');
  assert.ok(await avery.page.evaluate(() => document.body.classList.contains('light')));   // read-only probe
  await shot(avery.page, 'RS11-expired-light');
  await setTheme(avery.page, 'dark');

  // Blake still owed a vote: nothing asks him to vote now.
  const blake = await musician('RS11-blake', ALPHA, USERS.blake);
  await blake.page.waitForTimeout(3500);   // past the first reminder check after loading
  assert.ok(!/proposed a rehearsal|Reminder:/.test(await blake.page.evaluate(() => (document.getElementById('app-banner-title') || {}).innerText || '')), 'no banner');
  await closeProposals(blake.page);
  await blake.page.click('#tb-cal'); await blake.page.waitForSelector('#sc-cal.on');
  assert.equal(await blake.page.locator('#cal-viewbar .cal-propbtn, #cal-viewbar .cal-propcircle').count(), 0, 'no Vote needed');
  await openProposals(blake.page);
  c = await waitCard(blake.page, SAME_ID, (x) => x.status === 'expired');
  assert.deepEqual(c.actions, []);
  assert.equal(await card(blake.page, SAME_ID).locator('.reh-needs-vote').count(), 0, 'no NEEDS YOUR VOTE');
  assert.match(c.closed, /Expired: no date confirmed\. Every date passed before one was confirmed\. Voting is closed and reminders have stopped\.$/, 'a member is not told to post a new proposal');
  assert.deepEqual(await listDocs(testEnv, `bands/${ALPHA}/reminders`), {});
  for (const s of [avery, blake]) { await assertNoSharedProposalActivity(s.page, 'RS11'); assert.deepEqual(await forbiddenSeen(s.page), []); }
  for (const s of [avery, blake]) await s.ctx.close();
});

// Request 149. Shortcut a customer can't take: the suggestion is seeded as posted 8 days ago (a band reaches this by
// waiting a week). Everything after is tapped: the leader's Home notice, Your call, Re-propose; the bandmate's pop-up and vote.
test('RS12 song suggestion: a week on, the leader sees "to decide" and Your call; Re-propose asks the bandmate again (pop-up), who votes; then everyone has voted', async () => {
  const D = 24 * H, posted = Date.now() - 8 * D;
  await resetData([[`bands/${ALPHA}/suggestions/sg1`, { title: 'Harbor Moon', artist: 'Juno Vale', note: 'Good closer?', ref: '', by: 'a3', byName: 'Dana Both', createdAt: posted, yes: ['a3'], no: [], status: 'open' }]]);
  const avery = await musician('RS12-avery', ALPHA, USERS.avery);
  await avery.page.waitForSelector('#home-suggestion-notice:not([hidden])', { timeout: 15000 });
  assert.equal((await avery.page.locator('#home-suggestion-notice-text').innerText()).replace(/\s+/g, ' ').trim(), '1 song suggestion to decide');
  await avery.page.click('#home-suggestion-notice');
  const row = avery.page.locator('#oot-sugg .sg-row[data-id="sg1"]');
  await row.waitFor();
  assert.equal((await row.locator('.sg-owed').innerText()).trim(), 'Still to vote: Avery Alpha, Blake Alpha');
  assert.match(await row.locator('.sg-decide').innerText(), /^Your call\s+A week has passed and not everyone has voted\. Accept it, decline it, or re-propose it to ask again\.$/);
  assert.deepEqual(await row.locator('.sg-acts button').allInnerTexts(), ['👍 1', '👎 0', 'Accept into Songs', 'Decline', '🔔 Nudge 1', '↻ Re-propose']);
  const reopen = async () => { await avery.page.click('#tb-home'); await avery.page.click('#home-suggestion-notice'); await row.waitFor(); };
  await shot(avery.page, 'RS12-yourcall-dark');
  await avery.page.click('#oot-sugg .sg-close'); await setTheme(avery.page, 'light'); await reopen();
  await shot(avery.page, 'RS12-yourcall-light');
  await avery.page.click('#oot-sugg .sg-close'); await setTheme(avery.page, 'dark'); await reopen();
  // Re-propose: Blake is asked again now; the decision moves a week out.
  await row.locator('.sg-repropose').click();
  assert.match(await confirmDialog(avery.page, /Re-propose Harbor Moon\?/), /Blake Alpha will be asked to vote again now, with reminders after 1 and 2 days\. You'll be asked to decide again in a week\./);
  await waitForToast(avery.page, (t) => /^Re-proposed\. Asked Blake Alpha again\.$/.test(t.text) && isSuccess(t));
  await row.locator('.sg-rem:not(.sg-nudged)').waitFor();
  assert.equal(await row.locator('.sg-decide').count(), 0, 'not the leader\'s call again until a week passes');
  assert.match(await row.locator('.sg-rem:not(.sg-nudged)').innerText(), /^Next automatic reminder goes to .* · Your call /);
  const out = Object.entries(await listDocs(testEnv, `bands/${ALPHA}/reminders`)).map(([k, r]) => [k.replace(/\d{13}$/, 'T'), r.to, r.mode, r.note, r.suggestionId]);
  assert.deepEqual(out, [['sug-sg1-a2-r1-mrpT', 'a2', 'manual', 'Re-proposed: please vote', 'sg1']]);
  // Blake opens the app: the pop-up, tap it, the suggestion opens; he votes.
  const blake = await musician('RS12-blake', ALPHA, USERS.blake);
  await blake.page.waitForFunction(() => /Song suggestion: please vote/.test(document.getElementById('app-banner-title').innerText), null, { timeout: 15000 });
  assert.match(await blake.page.evaluate(() => document.getElementById('app-banner-msg').innerText), /^“Re-proposed: please vote” — Avery Alpha · “Harbor Moon” by Juno Vale · suggested by Dana Both$/);
  await blake.page.click('#app-banner');
  const brow = blake.page.locator('#oot-sugg .sg-row[data-id="sg1"]');
  await brow.waitFor();
  assert.equal(await brow.locator('.sg-nudge, .sg-repropose, .sg-decide').count(), 0, 'a musician has no leader controls');
  await brow.locator('.sg-yes').click();
  await row.locator('.sg-owed', { hasText: 'Still to vote: Avery Alpha' }).waitFor();
  // Avery votes: everyone has voted, so it's the leader's call at once.
  await row.locator('.sg-yes').click();
  await row.locator('.sg-owed', { hasText: 'Everyone has voted' }).waitFor();
  assert.match(await row.locator('.sg-decide').innerText(), /^Your call\s+Everyone has voted\. Accept it into Songs or decline it\.$/);
  assert.equal(await row.locator('.sg-nudge, .sg-repropose').count(), 0);
  for (const s of [avery, blake]) assert.deepEqual(await forbiddenSeen(s.page), []);
  for (const s of [avery, blake]) await s.ctx.close();
});

// Shortcut: both proposals are seeded (one with dates already past, one posted 2 hours ago).
test('RS13 rehearsal ⋮: Re-propose asks the two who owe again (pop-up with the note) and restarts reminders; an expired one is deleted from history', async () => {
  const opts = [{ date: dayKey(-2), startTime: '19:00', endTime: '21:00' }];
  const old = Object.assign(seededProposal(ALPHA, 'a1', 'ALPHA Old Session', 'ALPHA Loft', opts, Date.now() - 6 * 24 * H), { id: 'p-old' });
  await resetData([[`bands/${ALPHA}/proposals/${SAME_ID}`, seededProposal(ALPHA, 'a1', 'ALPHA Garage Session', 'ALPHA Loft', [{ date: dayKey(5), startTime: '19:00', endTime: '21:00' }], Date.now() - 2 * H)],
    [`bands/${ALPHA}/proposals/p-old`, old]]);
  const avery = await musician('RS13-avery', ALPHA, USERS.avery);
  await openProposals(avery.page);
  assert.deepEqual(await proposalMenu(avery.page, SAME_ID), ['Edit proposal', 'Re-propose to 2 people', 'Delete proposal']);
  await cardMenu(avery.page, SAME_ID, 'repropose');
  assert.match(await confirmDialog(avery.page, /Re-propose ALPHA Garage Session\?/), /Blake Alpha, Dana Both will be asked to answer again now\. Automatic reminders start over: 24 hours, then every 10 hours\./);
  await waitForToast(avery.page, (t) => /^Re-proposed\. Asked (Blake Alpha, Dana Both|Dana Both, Blake Alpha) again\.$/.test(t.text) && isSuccess(t));
  const c = await waitCard(avery.page, SAME_ID, (x) => /Re-proposed: asked 2 people again/.test(x.edited));
  assert.match(c.reminders, /next one goes to .* · /);
  const rp = Object.values(await listDocs(testEnv, `bands/${ALPHA}/reminders`)).map((r) => [r.to, r.mode, r.note]).sort();
  assert.deepEqual(rp, [['a2', 'manual', 'Re-proposed: please answer'], ['a3', 'manual', 'Re-proposed: please answer']]);
  const blake = await musician('RS13-blake', ALPHA, USERS.blake);
  await blake.page.waitForFunction(() => /^Reminder: Rehearsal proposal waiting for your response/.test(document.getElementById('app-banner-title').innerText), null, { timeout: 15000 });
  assert.match(await blake.page.evaluate(() => document.getElementById('app-banner-msg').innerText), /^“Re-proposed: please answer” — Avery Alpha$/);
  // Expired: ⋮ has Delete only; deleting removes it for the band.
  assert.deepEqual(await proposalMenu(avery.page, 'p-old'), ['Delete proposal']);
  await cardMenu(avery.page, 'p-old', 'delete');
  await confirmDialog(avery.page, /Delete ALPHA Old Session\?/);
  await waitForToast(avery.page, (t) => t.text === 'Proposal deleted · it’s gone for the whole band' && isSuccess(t));
  await avery.page.waitForFunction(() => !document.querySelector('#proposals-list .reh-card[data-proposal-id="p-old"]'));
  assert.equal(await readDoc(testEnv, `bands/${ALPHA}/proposals/p-old`), null);
  await openProposals(blake.page);
  assert.equal(await card(blake.page, 'p-old').count(), 0);
  for (const s of [avery, blake]) { await assertNoSharedProposalActivity(s.page, 'RS13'); assert.deepEqual(await forbiddenSeen(s.page), []); }
  for (const s of [avery, blake]) await s.ctx.close();
});

test('RS7 whole run: no production traffic, no unexpected hosts, no page errors', () => {
  assertCleanRun({ allowLegacyPush: ['RL1'] });
});
