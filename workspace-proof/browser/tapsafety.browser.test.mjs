// TAP-SAFETY (the bandleader, Dec 29: a tap has to show it was registered). Local emulators, fictional band.
//   TAP1 no signal: Mark paid says Saving…, then Not sent yet; more taps record nothing more; one payment when it's back.
//   TAP2 no signal: Edit gig's Save and tell says so and × still closes it; the bandmate is told when the signal is back.
//   TAP3 Got it on the newest change leaves the earlier one to answer (gig page), and the leader sees who still owes it; a
//        gig deleted with a notice open clears when it is tapped.
//   TAP4 Cancel gig ticks everyone, a bandmate who joined after the last change too.
//   TAP5 a new gig says it was added; an announcement with no signal says it isn't sent yet, then that it was posted.
// Shortcuts a customer can't take: accounts and invitation links made by journeys.mjs on the emulator; "no signal" is
// Playwright's setOffline; TAP3's setlist notice is written by the test (a real one comes from Publish for the gig,
// setlist-publish.browser.test.mjs), as are the counts read straight from the database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, shot, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band', PHONE = { viewport: { width: 390, height: 844 } };
const rows = async (path) => Object.entries(await listDocs(testEnv, path)).map(([id, d]) => Object.assign({ id }, d));
const bell = (page) => page.evaluate(() => { const b = document.querySelector('#oot-band-bar .bb-bell b'); return b ? Number(b.textContent) : 0; });
const flat = (t) => String(t).replace(/\s+/g, ' ').trim();
async function theBandId() {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (c) => { const q = await c.firestore().collection('bands').where('name', '==', BAND).get(); id = q.docs[0].id; });
  return id;
}

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

test('TAP1-4 slow signal, one payment; Edit gig can be closed; every notice can be answered; a cancellation tells everyone', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('TAP-pat', [], null, PHONE), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const sam = await J.phone('TAP-sam', [], null, PHONE), sp = sam.page;
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', BAND);
  const B = await theBandId();

  // ── TAP1 ──
  const past = new Date(Date.now() - 3 * 864e5), t0 = new Date();
  await J.addGig(p, { months: (past.getFullYear() - t0.getFullYear()) * 12 + past.getMonth() - t0.getMonth(), day: past.getDate(), name: 'Pier Night', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  await p.fill('#pg', '400'); await p.click('#pf button.sb');
  await waitForToast(p, (t) => /Pier Street Hall logged/.test(t.text));
  await p.click('#pay-menu-btn'); await p.click('#pay-action-sheet .pay-menu-log');
  await p.locator('#oot-pay-log #pl .pay-log-row', { hasText: 'Pier Street Hall' }).click();
  await p.locator('#oot-pay-split .ps-row, #oot-pay-split .ps-rows > *').filter({ hasText: 'Sam Okafor' }).first().locator('.ps-mark').click();
  await p.waitForSelector('#oot-pay-mark .pm-go');
  await pat.ctx.setOffline(true);
  await p.click('#oot-pay-mark .pm-go');
  assert.equal(await p.innerText('#oot-pay-mark .pm-go'), 'Saving…');
  await p.waitForSelector('#oot-pay-mark .ps-slow', { timeout: 9000 });
  assert.match(await p.innerText('#oot-pay-mark .ps-slow'), /Not sent yet\. It goes by itself when your signal is back/);
  assert.equal(await p.isDisabled('#oot-pay-mark .pm-go'), true, 'a second tap can do nothing');
  await p.locator('#oot-pay-mark .pm-go').click({ force: true, timeout: 1500 }).catch(() => {});
  await shot(p, 'tap1-mark-paid-no-signal');
  await pat.ctx.setOffline(false);
  await waitForToast(p, (t) => /Paid: Sam Okafor \$200\.00/.test(t.text), 30000);
  assert.equal((await rows(`bands/${B}/pay`)).filter((d) => d.kind === 'payment').length, 1, 'one payment');
  await J.closeOverlays(p);

  // ── TAP2 ──
  const next = { months: 1, day: 12 };
  await J.addGig(p, { ...next, name: 'Winter Supper', venue: 'Harbor Hall', loadin: '5:30', settime: '8' });
  await J.openGig(p, next);
  await gigMenu(p, 'Edit gig');
  await p.waitForSelector('#gig-detail-modal.on #gd-loadin');
  await p.fill('#gd-loadin', '5:00'); await p.locator('#gd-loadin').blur();
  await p.click('#r366-gig-save');
  await p.waitForFunction(() => { const e = document.querySelector('#oot-edit-review .er-attn-list'); return e && !/Checking the flyer/.test(e.innerText); });
  await pat.ctx.setOffline(true);
  await p.click('#oot-edit-review .er-save');
  assert.equal(await p.innerText('#oot-edit-review .er-save'), 'Saving…');
  await p.waitForSelector('#oot-edit-review .er-slow', { timeout: 9000 });
  await shot(p, 'tap2-edit-gig-no-signal');
  await p.click('#oot-edit-review .er-close');
  await p.waitForSelector('#oot-edit-review', { state: 'detached', timeout: 3000 });
  await pat.ctx.setOffline(false);
  await waitForToast(p, (t) => /^Saved — 1 bandmate told/.test(t.text), 40000);

  // ── TAP3 ──
  const change = (await rows(`bands/${B}/gigChanges`))[0], samId = change.recipients[0], patId = change.by, gigId = change.gigId;
  const seed = async (id, gig) => testEnv.withSecurityRulesDisabled(async (c) => {
    const f = c.firestore(), at = Date.now();
    await f.doc(`bands/${B}/gigChanges/${id}`).set({ changeId: id, gigId: gig, kind: 'setlist', changes: [], recipients: [samId], note: '', by: patId, at, supersedes: null, sourceMessageId: null, gigTitle: 'Winter Supper', gigDate: change.gigDate });
    await f.doc(`bands/${B}/gigNotices/${id}__${samId}`).set({ changeId: id, gigId: gig, to: samId, by: patId, at, kind: 'setlist', title: 'New setlist: Winter Set', lines: ['12 songs'], note: '', byName: 'Pat Rivera', gigTitle: 'Winter Supper', gigDate: change.gigDate, readAt: null, ackAt: null, remindedAt: null, reminders: 0, supersededBy: null });
    if (gig === gigId) await f.doc(`bands/${B}/gigdetails/${gig}`).set({ lastChange: { id, at, by: patId, kind: 'setlist' } }, { merge: true });
  });
  await seed('gcsetlist1', gigId);
  await J.openTab(sp, 'home', '#oot-home-notices');
  await sp.waitForFunction(() => { const b = document.querySelector('#oot-band-bar .bb-bell b'); return b && b.textContent === '2'; }, null, { timeout: 20000 });
  await sp.click('#oot-home-notices'); await sp.locator('#oot-notice-sheet .ns-open').first().click();
  await sp.waitForFunction(() => document.querySelectorAll('#oot-gc-box .gc-ack').length === 2, null, { timeout: 20000 });
  await shot(sp, 'tap3-two-got-its');
  await sp.locator('#oot-gc-box .gc-ack').first().click();
  await sp.waitForFunction(() => document.querySelectorAll('#oot-gc-box .gc-ack').length === 1, null, { timeout: 15000 });
  await J.openGig(p, next);
  await p.waitForSelector('#oot-gc-box .gc-earlier', { timeout: 20000 });
  assert.match(flat(await p.innerText('#oot-gc-box .gc-earlier')), /EARLIER CHANGE .* Load-in changed: 5:30 PM → 5:00 PM No Got it yet \(1\) ?Sam Okafor.* Follow up with 1 still waiting/i);
  await p.click('#oot-gc-box .gc-earlier .gc-follow'); await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => /^Reminded Sam Okafor/.test(t.text));
  await p.waitForFunction(() => /Reminded \w+ \d+ by you/.test(document.querySelector('#oot-gc-box .gc-earlier').innerText), null, { timeout: 15000 });
  await shot(p, 'tap3-leader-earlier-change');
  await sp.locator('#oot-gc-box .gc-ack').first().click();
  await sp.waitForFunction(() => !document.querySelector('#oot-gc-box .gc-ack'), null, { timeout: 15000 });
  assert.equal(await bell(sp), 0, 'nothing left under the bell');
  await p.waitForSelector('#oot-gc-box .gc-earlier', { state: 'detached', timeout: 15000 });
  // A notice whose gig is gone.
  await seed('gcgone1', 'deleted-gig');
  await J.closeOverlays(sp);
  await J.openTab(sp, 'home', '#oot-home-notices');
  await sp.click('#oot-home-notices'); await sp.click('#oot-notice-sheet .ns-open');
  await waitForToast(sp, (t) => /^That gig was deleted, so there’s nothing left to answer\.$/.test(t.text));
  await sp.waitForFunction(() => !document.querySelector('#oot-band-bar .bb-bell b'), null, { timeout: 15000 });

  // ── TAP4 ──
  const ana = await J.phone('TAP-ana', [], null, PHONE);
  await J.closeOverlays(p);
  await J.join(ana, await J.inviteLink(p), 'Ana Cruz', 'ana@example.test', BAND);
  await J.openGig(p, next);
  await gigMenu(p, 'Cancel gig');
  await p.waitForFunction(() => document.querySelectorAll('#oot-gc .gc-r').length === 2, null, { timeout: 15000 });
  await p.waitForTimeout(1500);   // long enough for the last change's people to load, as they used to overwrite the ticks
  assert.equal(await p.locator('#oot-gc .gc-r:checked').count(), 2, 'Ana, who joined after the last change, is ticked too');
  assert.equal(await p.innerText('#oot-gc .gc-save'), 'Cancel gig and notify 2');
  for (const s of [pat, sam, ana]) await s.ctx.close();
});

test('TAP5 Add gig says it was added; an announcement posted with no signal says so, once, and says Posted when it is back', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('TAP5-pat', [], null, PHONE), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat5@example.test', BAND);
  const t0 = Date.now(), d = new Date(t0 + 20 * 864e5), n = new Date();
  await J.addGig(p, { months: (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(), day: d.getDate(), name: 'Dock Party', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await waitForToast(p, (t) => /^Gig added: /.test(t.text) && t.at > t0);
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn'); await p.locator('#home-menu-popup button', { hasText: 'Announcements' }).first().click();
  await p.waitForSelector('.ann-composer');
  if (!(await p.locator('.ann-new').isVisible())) await p.click('.ann-composer summary');
  await p.fill('.ann-new', 'Bring black shirts');
  await pat.ctx.setOffline(true);
  const t1 = Date.now(); await p.click('.ann-post');
  await waitForToast(p, (t) => /^Not sent yet\./.test(t.text) && t.at > t1);
  await shot(p, 'tap5-not-sent-yet');
  await pat.ctx.setOffline(false);
  await waitForToast(p, (t) => /^Posted to the band/.test(t.text) && t.at > t1);
  const B = await theBandId();
  assert.equal((await rows(`bands/${B}/announcements`)).length, 1, 'posted once');
  await pat.ctx.close();
});
