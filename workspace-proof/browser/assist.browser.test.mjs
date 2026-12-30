// ASSIST-P0 browser test (local emulators, a fictional band): every form the band assistant will fill opens already
// filled in from a prefill, each filled field carries the gold "filled" bar, "From your message · Clear all" puts the
// form back as it was, a field the person edits loses its mark, a required field still empty says "Required" (ASSIST-REDESIGN: no "Needs you"), and
// nothing reaches the band's data until the person's own tap on Save. A musician is refused the leaders' actions.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - OOT_ASSIST.open is called through `page.evaluate`: no customer-facing entry point exists yet (the Assistant box
//     is a later phase), so the test stands in for it. Everything else (the band, the musician, the gig, Save) is
//     done through the screens;
//   - Firestore is read with rules off to prove nothing was written (a read, never a write);
//   - pictures: the light theme is switched with body.classList (OOT_ASSIST_SHOTS=dir to save them, 412 px wide).
//
// Run with: firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node --test browser/assist.browser.test.mjs"

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess, isError, pageErrors } from './app-page.mjs';
import { journeys, closeEditorDiscarding } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SHOTS = process.env.OOT_ASSIST_SHOTS || '';
const PHONE = { viewport: { width: 412, height: 915 } };
let testEnv, server, browser;
const J = journeys(() => server);

/** Second Friday of next month (always in the future). */
function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7);
  const iso = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  const sat = new Date(d); sat.setDate(d.getDate() + 1);
  const sun = new Date(d); sun.setDate(d.getDate() + 2);
  return { months: 1, day: d.getDate(), iso: iso(d), sat: iso(sat), sun: iso(sun) };
}
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
const WATCHED = ['events', 'gigdetails', 'gigPrivate', 'gigTerms', 'gigPay', 'proposals', 'suggestions', 'announcements', 'flyers', 'library', 'gigChanges', 'gigNotices', 'venues'];
/** Everything the forms here could write, as one string (so "nothing changed" is one comparison). */
async function bandData(b) {
  const out = {};
  for (const c of WATCHED) out[c] = await listDocs(testEnv, 'bands/' + b + '/' + c);
  return JSON.stringify(out);
}
/** The filled marks now on the page: key → { value, tag }. */
const marks = (page) => page.evaluate(() => {
  const o = {};
  document.querySelectorAll('.oot-af').forEach((el) => {
    const pressed = el.querySelector && el.querySelector('button[aria-pressed="true"]');
    o[el.getAttribute('data-af')] = el.matches('input,textarea,select') ? el.value : (pressed ? pressed.getAttribute('data-v') : '');
  });
  return o;
});
const note = (page) => page.evaluate(() => { const n = document.querySelector('.oot-af-note'); return n && n.offsetParent !== null ? n.innerText.replace(/\s+/g, ' ').trim() : ''; });
const needs = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.oot-af-need')).map((t) => t.parentElement.innerText.replace(/\s+/g, ' ').trim()));
const open = (page, action, prefill) => page.evaluate(([a, p]) => window.OOT_ASSIST.open(a, p), [action, prefill]);   // the named shortcut
async function waitNote(page) { await page.waitForFunction(() => { const n = document.querySelector('.oot-af-note'); return n && n.offsetParent !== null; }, null, { timeout: 10000 }); }
async function clearFills(page) {
  await page.click('.oot-af-note .oot-af-clear');
  await page.waitForFunction(() => !document.querySelector('.oot-af, .oot-af-note'), null, { timeout: 5000 });
}
async function shoot(page, name, sel) {
  if (!SHOTS) return;
  if (sel) await page.evaluate((s) => { const n = document.querySelector(s); if (n) n.scrollIntoView({ block: 'start' }); }, sel);
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => { document.body.classList.toggle('light', t === 'light'); }, theme);   // pictures only
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + theme + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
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

test('ASSIST-P0 each form opens filled and marked; Clear all restores it; nothing is saved before the person taps Save; a musician is refused the leaders\' forms', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const lee = await J.phone('AS-lee', [], null, PHONE);
  await J.startBand(lee, 'Lee Lantern', 'lee@lantern.example.test', 'Lantern Lane');
  const mo = await J.phone('AS-mo', [], null, PHONE);
  await J.join(mo, await J.inviteLink(lee.page), 'Mo Marigold', 'mo@lantern.example.test', 'Lantern Lane');
  const p = lee.page, B = await bandId('Lantern Lane');
  // A booked gig to change, set terms on and make a flyer for (made through the screens).
  await J.addGig(p, { months: F.months, day: F.day, name: 'Harbor Friday', venue: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30', settime: '8' });
  const gig = Object.entries(await listDocs(testEnv, 'bands/' + B + '/events')).map(([id, d]) => Object.assign({ id }, d)).find((e) => e.type === 'gig');
  assert.ok(gig, 'the gig was booked');
  await J.closeOverlays(p);

  // The leader sees every form; a musician only theirs.
  assert.deepEqual(await p.evaluate(() => window.OOT_ASSIST.list(window.OOT_ASSIST.role())), ['gig', 'payTerms', 'gigChange', 'rehearsal', 'suggestSong', 'addSongs', 'busy', 'announcement', 'flyer', 'gigOffer'], 'GIG-OFFER (Dec 24) registers last');
  // GIG-OFFER-ANY-MEMBER (Dec 25): a musician sends gig offers too.
  assert.deepEqual(await mo.page.evaluate(() => window.OOT_ASSIST.list(window.OOT_ASSIST.role())), ['rehearsal', 'suggestSong', 'addSongs', 'busy', 'gigOffer']);
  // Every form says which of its buttons sends, and what that tap starts (request 430).
  assert.deepEqual(await p.evaluate(() => window.OOT_ASSIST.list('owner').filter((k) => { const g = window.OOT_ASSIST.get(k); return !g.button || !g.sends; })), []);

  let data = await bandData(B);
  const untouched = async (what) => assert.equal(await bandData(B), data, what + ': nothing saved before Save');

  // ── New gig: the venue's details, no name yet ("Required"), times tidied by the form's own handler ──
  assert.deepEqual(await open(p, 'gig', { date: F.sat, venue: 'Maple Hall Social Club', street: '14 Elm Row', city: 'Port Fiction', loadin: '6', settime: '9pm', contact: 'Pat at the hall', notes: 'Dress in black', booking: 'hold' }), { ok: true });
  await waitNote(p);
  assert.match(await note(p), /From your message\s*Clear all/);
  assert.deepEqual(await marks(p), { date: F.sat, booking: 'hold', venue: 'Maple Hall Social Club', street: '14 Elm Row', city: 'Port Fiction', loadin: '6:00 PM', settime: '9:00 PM', contact: 'Pat at the hall', notes: 'Dress in black' });
  assert.deepEqual((await needs(p)).map((t) => t.replace(/\s*Required$/, ' · Required')), ['Gig name · Required'], 'the empty required name says so');
  await shoot(p, 'gig', '#gd-body');
  await untouched('new gig');
  // Editing a field takes its mark off; typing the name clears "Required".
  await p.fill('#gd-venue', 'Maple Hall');
  await p.fill('#gd-name', 'Maple Hall Saturday');
  await p.waitForFunction(() => !document.querySelector('#gd-venue.oot-af') && !document.querySelector('.oot-af-need'));
  assert.equal((await marks(p)).venue, undefined);
  // Clear all: the form as it was (the selected day, blank fields, Confirmed), keeping what the person typed.
  const day0 = await p.evaluate(() => fD(CY, CM, sDay));
  await clearFills(p);
  assert.deepEqual(await p.evaluate(() => ['gd-date', 'gd-name', 'gd-venue', 'gd-street', 'gd-loadin', 'gd-settime', 'gd-notes'].map((id) => document.getElementById(id).value)), [day0, 'Maple Hall Saturday', 'Maple Hall', '', '', '', '']);
  assert.equal(await p.evaluate(() => _ootBookingRead()), 'confirmed');
  await untouched('new gig after Clear all');
  await closeEditorDiscarding(p);
  // Filled again, then the leader's own tap on Add gig saves exactly what the form shows, and Mo's phone hears of it.
  await mo.page.evaluate(() => { window.__banners = []; const t = document.getElementById('app-banner-title'), m = document.getElementById('app-banner-msg');
    new MutationObserver(() => window.__banners.push(t.textContent + ' | ' + m.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
  await open(p, 'gig', { date: F.sat, title: 'Maple Hall Saturday', venue: 'Maple Hall Social Club', settime: '9pm', booking: 'hold' });
  await waitNote(p);
  await untouched('new gig, before Add gig');
  await p.click('#gig-detail-modal #gd-body button.oot-add-gig-save');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await p.waitForTimeout(800);
  const saved = Object.entries(await listDocs(testEnv, 'bands/' + B + '/events')).map(([id, d]) => Object.assign({ id }, d)).find((e) => e.title === 'Maple Hall Saturday');
  assert.ok(saved && saved.date === F.sat, 'Add gig saved the filled gig on its date');
  let det; for (let i = 0; i < 40 && !(det = (await listDocs(testEnv, 'bands/' + B + '/gigdetails'))[saved.id]); i++) await p.waitForTimeout(250);   // its details follow the date
  assert.equal(det.venue, 'Maple Hall Social Club'); assert.equal(det.settime, '9:00 PM'); assert.equal(det.booking, 'hold');
  await mo.page.waitForFunction(() => window.__banners.some((b) => /^New gig \| Maple Hall Saturday/.test(b)), null, { timeout: 15000 });
  assert.ok(await mo.page.evaluate(() => events.some((e) => e.title === 'Maple Hall Saturday')), 'the gig is on Mo\'s calendar');
  await J.closeOverlays(p);
  // ASSIST-GIG-NAME-DUP (found filming the Assistant lesson): a gig named after its venue reads once on Mo's banner,
  // not "Lantern Room — Lantern Room".
  await open(p, 'gig', { date: F.sat, title: 'Lantern Room', venue: 'the Lantern Room', settime: '9pm' });
  await waitNote(p);
  await p.click('#gig-detail-modal #gd-body button.oot-add-gig-save');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await mo.page.waitForFunction(() => window.__banners.some((b) => /^New gig \| Lantern Room/.test(b)), null, { timeout: 15000 });
  const lantern = await mo.page.evaluate(() => window.__banners.filter((b) => /^New gig \| Lantern Room/.test(b)));
  assert.ok(lantern.every((b) => !/—/.test(b)), 'the venue is not repeated after the name: ' + JSON.stringify(lantern));
  await J.closeOverlays(p);
  data = await bandData(B);

  // ── Payment terms on the booked gig (Edit gig → Payment · private) ──
  await open(p, 'payTerms', { gigId: gig.id, terms: { fee: 'flat', cents: 90000, depCents: 20000, depDue: F.iso, bal: 'night', how: 'check', notes: 'Check to the band' } });
  await waitNote(p);
  assert.deepEqual(await marks(p), { 'terms.fee': 'flat', 'terms.cents': '900', 'terms.dep': '200', 'terms.depDue': F.iso, 'terms.bal': 'night', 'terms.how': 'check', 'terms.notes': 'Check to the band' });
  assert.equal(await p.evaluate(() => document.querySelector('#gd-body .oot-pt').getAttribute('data-open')), '1', 'the section opened with its own + Add payment terms');
  await shoot(p, 'pay-terms', '#gd-body .oot-pt');
  await untouched('payment terms');
  await clearFills(p);
  assert.deepEqual(await p.evaluate(() => [document.querySelector('#gd-body .oot-pt').getAttribute('data-open'), document.getElementById('pt-cents').value, document.getElementById('pt-how').value]), ['0', '', '']);
  await closeEditorDiscarding(p);
  await untouched('payment terms after Clear all');

  // ── Change the gig (load-in and a note), from the venue's call ──
  await open(p, 'gigChange', { gigId: gig.id, loadin: '4:45', note: 'Use the side door' });
  await waitNote(p);
  assert.deepEqual(await marks(p), { loadin: '4:45 PM', note: 'Use the side door' });
  assert.match(await p.innerText('#oot-gc .gc-preview'), /4:45 PM/, 'the preview follows the filled field');
  await shoot(p, 'gig-change', '#oot-gc .onb-card');
  await untouched('gig change');
  await clearFills(p);
  assert.deepEqual(await p.evaluate(() => [document.querySelector('#oot-gc .gc-f[data-k="loadin"]').value, document.querySelector('#oot-gc .gc-note').value]), ['5:30 PM', '']);
  await p.click('#oot-gc .gc-close');
  await untouched('gig change after Clear all');
  // The whole job (request 430): filled again, the form's own Save and notify sends the notice, and Mo acknowledges it.
  await open(p, 'gigChange', { gigId: gig.id, loadin: '4:45', note: 'Use the side door' });
  await waitNote(p);
  await untouched('gig change, before Save and notify');
  assert.equal(await p.evaluate(() => window.OOT_ASSIST.get('gigChange').button), 'Save and notify');
  await p.waitForFunction(() => /^Save and notify 1$/.test(document.querySelector('#oot-gc .gc-save').textContent.trim()));
  let since = await p.evaluate(() => Date.now());
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => t.at >= since && isSuccess(t), 15000);
  const m = mo.page;
  await J.openTab(m, 'home', '#oot-home-notices');
  await m.waitForFunction(() => /Load-in changed: 5:30 PM → 4:45 PM/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  await m.click('#oot-home-notices');
  await m.waitForSelector('#oot-notice-sheet .ns-open');
  await m.click('#oot-notice-sheet .ns-open');
  await m.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-ack', { timeout: 20000 });
  since = await m.evaluate(() => Date.now());
  await m.click('#oot-gc-box .gc-ack');
  await waitForToast(m, (t) => t.at >= since && /^Acknowledged/.test(t.text));
  await J.closeOverlays(m);
  data = await bandData(B);

  // ── Propose a rehearsal on two dates ──
  await open(p, 'rehearsal', { title: 'Set two run-through', location: 'Lee\u2019s garage', dates: [{ date: F.sat, start: '7pm', end: '9:30pm' }, { date: F.sun, start: '2pm', end: '4pm' }], notes: 'Bring the new charts' });
  await waitNote(p);
  assert.deepEqual(await marks(p), { title: 'Set two run-through', location: 'Lee\u2019s garage', date0: F.sat, start0: '19:00', end0: '21:30', date1: F.sun, start1: '14:00', end1: '16:00', notes: 'Bring the new charts' });
  await shoot(p, 'rehearsal', '#reh-sheet .reh-sheet-box');
  await untouched('rehearsal');
  await p.fill('#reh-sheet .reh-field-title', 'Run-through');
  await p.waitForFunction(() => !document.querySelector('#reh-sheet .reh-field-title.oot-af'));
  await clearFills(p);
  assert.equal(await p.locator('#reh-sheet .reh-date-row').count(), 1, 'the date the prefill added is gone again');
  assert.deepEqual(await p.evaluate(() => [document.querySelector('#reh-sheet .reh-field-title').value, document.querySelector('#reh-sheet .reh-field-location').value, document.querySelector('#reh-sheet .reh-startTime').value]), ['Run-through', '', '19:00']);
  await p.click('#reh-sheet .reh-sheet-box button[aria-label="Close"]');
  await p.click('#app-confirm-ok'); await p.waitForSelector('#reh-sheet', { state: 'detached' });   // a name was typed: it asks, and they discard
  await untouched('rehearsal after Clear all');
  // The whole job: filled again, Post proposal sends it to the band; Mo is asked to vote, and votes.
  await open(p, 'rehearsal', { title: 'Set two run-through', dates: [{ date: F.sat, start: '7pm', end: '9:30pm' }, { date: F.sun, start: '2pm', end: '4pm' }] });
  await waitNote(p);
  await untouched('rehearsal, before Post proposal');
  assert.equal(await p.evaluate(() => window.OOT_ASSIST.get('rehearsal').button), 'Post proposal');
  since = await p.evaluate(() => Date.now());
  await p.click('#reh-sheet .reh-save-proposal');
  await waitForToast(p, (t) => t.at >= since && t.text === 'Proposal posted');
  await m.reload(); await J.homeShows(m, 'Lantern Lane');
  await J.openTab(m, 'cal', '#calendar-hero');
  await m.waitForSelector('#cal-viewbar .cal-action[data-kind="vote"]', { timeout: 15000 });
  await m.click('#cal-viewbar .cal-action');
  await m.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  assert.match(await m.innerText('#reh-sheet .reh-card'), /Set two run-through/);
  await m.locator('#reh-sheet .reh-card [data-reh-action="vote"]').click();
  await m.waitForSelector('#reh-sheet .reh-vote-row');
  const vrows = m.locator('#reh-sheet .reh-vote-row');
  assert.equal(await vrows.count(), 2, 'both filled dates went out');
  for (let i = 0; i < 2; i++) await vrows.nth(i).locator('.reh-answer[data-answer="yes"]').click();
  await m.click('#reh-sheet .reh-save-vote');
  await m.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
  const moId = await m.evaluate(() => String(ME));
  const prop = Object.values(await listDocs(testEnv, 'bands/' + B + '/proposals')).find((x) => x.title === 'Set two run-through');
  assert.ok(prop && JSON.stringify(prop).includes(moId), 'Mo\'s vote is on the proposal');
  await m.click('#reh-sheet button[aria-label="Close"]');
  data = await bandData(B);

  // ── Suggest a song ──
  await open(p, 'suggestSong', { title: 'Mustang Sally', artist: 'Wilson Pickett', note: 'For the dance set' });
  await waitNote(p);
  assert.deepEqual(await marks(p), { title: 'Mustang Sally', artist: 'Wilson Pickett', note: 'For the dance set' });
  await shoot(p, 'suggest-song', '#oot-sugg .sg-card');
  await untouched('suggest a song');
  await clearFills(p);
  assert.deepEqual(await p.evaluate(() => [document.querySelector('#oot-sugg .sg-title').value, _ootSugg.draft.title]), ['', '']);
  assert.deepEqual(await needs(p), [], '"Required" is part of a fill only');
  await p.click('#oot-sugg .sg-close');
  await untouched('suggest a song after Clear all');

  // ── Add songs (Quick Paste) ──
  await open(p, 'addSongs', { songs: [{ title: 'Brown Eyed Girl', artist: 'Van Morrison' }, { title: 'Proud Mary' }] });
  await waitNote(p);
  assert.deepEqual(await marks(p), { songs: 'Brown Eyed Girl - Van Morrison\nProud Mary' });
  assert.match(await p.innerText('#import-songs-preview-summary'), /2 rows ready to preview/);
  await shoot(p, 'add-songs', '#import-songs-modal .mo');
  await clearFills(p);
  assert.equal(await p.inputValue('#import-songs-textarea'), '');
  await p.click('#import-songs-modal button.cb[onclick^="closeImportSongsModal"]');
  await untouched('add songs');

  // ── Mark unavailable ──
  await open(p, 'busy', { date: F.sun, until: F.sun, from: '1pm', to: '6pm', note: 'Family wedding' });
  await waitNote(p);
  assert.deepEqual(await marks(p), { date: F.sun, until: F.sun, from: '13:00', to: '18:00', note: 'Family wedding' });
  await shoot(p, 'busy', '#gd-body');
  await untouched('busy');
  await clearFills(p);
  assert.deepEqual(await p.evaluate(() => [document.querySelector('#gd-body .av-end').value, document.querySelector('#gd-body .av-note').value, _ootAvEditor.draft.note]), ['', '', '']);
  await closeEditorDiscarding(p);
  await untouched('busy after Clear all');

  // ── Announcement ──
  await open(p, 'announcement', { text: 'Maple Hall is on hold for the 15th. Say if you can\u2019t make it.', until: F.sat });
  await waitNote(p);
  assert.deepEqual(await marks(p), { text: 'Maple Hall is on hold for the 15th. Say if you can\u2019t make it.', untilKind: 'date', until: F.sat });
  await shoot(p, 'announcement', '#oot-ann .ann-sheet');
  await untouched('announcement');
  await clearFills(p);
  assert.equal(await p.inputValue('#oot-ann .ann-new'), '');
  await p.click('#oot-ann .ann-close');
  await untouched('announcement after Clear all');

  // ── Flyer wording (date, time and place stay the gig's own) ──
  await open(p, 'flyer', { gigId: gig.id, message: 'Dance floor opens at 9', cover: '$10 cover', doors: '7 PM' });
  await waitNote(p);
  assert.deepEqual(await marks(p), { doors: '7 PM', cover: '$10 cover', message: 'Dance floor opens at 9' });
  await shoot(p, 'flyer', '#oot-flyer-panel .flp-card');
  await untouched('flyer');
  await clearFills(p);
  assert.deepEqual(await p.evaluate(() => [_ootFly.text.message || '', _ootFly.extras.cover || '']), ['', '']);
  await p.click('#oot-flyer-panel .flp-done');
  await J.closeOverlays(p);
  await untouched('flyer after Clear all');

  // ── The musician: the leaders' forms are refused with the app's own words, and none of them opens ──
  for (const [action, words] of [['gig', 'Only the bandleader (owner or admin) can book gigs.'], ['payTerms', 'Only the bandleader (owner or admin) can set payment terms.'],
    ['gigChange', 'Only the bandleader (owner or admin) can change a gig.'], ['announcement', 'Only the bandleader (owner or admin) can post announcements.'],
    ['flyer', 'Only the bandleader (owner or admin) can make the gig\u2019s flyer.']]) {
    const since = await m.evaluate(() => Date.now());
    assert.deepEqual(await open(m, action, { gigId: gig.id, venue: 'Maple Hall Social Club', text: 'x' }), { ok: false, reason: 'role', suggest: '' }, action);
    const t = await waitForToast(m, (x) => x.at >= since && x.text === words);
    assert.ok(isError(t), action + ' refusal reads as a refusal');
    assert.equal(await m.evaluate(() => !!document.querySelector('#gig-detail-modal.on, #oot-gc, #oot-ann, #oot-flyer, .oot-af-note')), false, action + ' opened nothing');
  }
  // …and their own forms open filled in: their own unavailability.
  await open(m, 'busy', { date: F.sun, note: 'Out of town', who: 'band' });
  await waitNote(m);
  assert.deepEqual(await marks(m), { date: F.sun, note: 'Out of town' }, 'a musician\'s entry is always their own (no "who")');
  await clearFills(m);
  await closeEditorDiscarding(m);
  await untouched('the musician');
  assert.deepEqual(pageErrors, []);
});
