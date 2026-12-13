// Browser tests: a gig change made once, sent to the people who need it, read and
// acknowledged — across two bands and two Friday gigs (local emulators, fictional people).
// Everything is made through the screens: accounts, bands, invitations, roles, gigs,
// chat messages, changes, notices, acknowledgments, follow-ups, flyers, cancellation.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - Calendar months change with a mouse drag (a swipe on phones);
//   - "offline" is Playwright's context.setOffline (the phone losing signal);
//   - the flyer image fixture is handed to the file picker with setInputFiles (not used here:
//     the flyer starts from the plain design).
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess, shot, forbiddenSeen, gigMenu } from './app-page.mjs';
import { journeys, flyerText } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const ALPHA_MARKS = ['ALPHA Crew', 'Avery Alpha', 'Harbor Lights', 'side entrance', 'Pier Road'];

/** Second Friday of next month (always in the future, always a Friday). */
function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7);
  return { months: 1, day: d.getDate(), iso: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
}
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
async function rows(path) { return Object.entries(await listDocs(testEnv, path)).map(([id, d]) => Object.assign({ id }, d)); }
const status = (page) => page.evaluate(() => { const g = {}; document.querySelectorAll('#oot-gc-box .gc-group').forEach((el) => { g[el.getAttribute('data-group')] = Array.from(el.querySelectorAll('.gc-name')).map((n) => n.firstChild.textContent); }); return g; });
/** A toast shown after `since` (page clock), matching pred. */
async function toastSince(page, since, pred, timeout = 15000) { return waitForToast(page, (t) => t.at >= since && pred(t), timeout); }
const now = (page) => page.evaluate(() => Date.now());
const bell = (page) => page.evaluate(() => { const b = document.querySelector('#oot-band-bar .bb-bell b'); return b ? Number(b.textContent) : 0; });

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

test('GC1 Dana, in BRAVO with an ALPHA draft open, gets ALPHA\'s load-in change, opens the right gig, acknowledges once; the leader follows up only with those still waiting', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const avery = await J.phone('GC1-avery');
  await J.startBand(avery, 'Avery Alpha', 'avery@alpha.example.test', 'ALPHA Crew');
  const emery = await J.phone('GC1-emery', ALPHA_MARKS);
  await J.startBand(emery, 'Emery Bravo', 'emery@bravo.example.test', 'BRAVO Unit');
  const dana = await J.phone('GC1-dana');
  await J.join(dana, await J.inviteLink(avery.page), 'Dana Both', 'dana@example.test', 'ALPHA Crew');
  await J.join(dana, await J.inviteLink(emery.page), 'Dana Both', 'dana@example.test', 'BRAVO Unit');
  const casey = await J.phone('GC1-casey', ['BRAVO Unit', 'Emery Bravo']);
  await J.join(casey, await J.inviteLink(avery.page), 'Casey Alpha', 'casey@alpha.example.test', 'ALPHA Crew');
  const blake = await J.phone('GC1-blake', ['BRAVO Unit', 'Emery Bravo']);
  await J.join(blake, await J.inviteLink(avery.page), 'Blake Alpha', 'blake@alpha.example.test', 'ALPHA Crew');

  // Two Friday gigs, one per band.
  await J.addGig(avery.page, { months: F.months, day: F.day, name: 'Winter Supper Show', venue: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30', settime: '8' });
  await J.addGig(emery.page, { months: F.months, day: F.day, name: 'Bravo Friday', venue: 'Bravo Hall', loadin: '6', settime: '9' });
  const A = await bandId('ALPHA Crew'), B = await bandId('BRAVO Unit');

  // Dana starts a message in ALPHA's band chat, then goes to BRAVO.
  await J.switchBand(dana.page, 'ALPHA Crew');
  await J.openBandChat(dana.page);
  await dana.page.fill('#cin', 'ALPHA: should we open with Last Call?');
  await J.switchBand(dana.page, 'BRAVO Unit');

  // Avery posts the change in ALPHA's chat and turns it into a gig change (Update gig).
  await J.openBandChat(avery.page);
  await avery.page.fill('#cin', 'Harbor moved load-in from 5:30 to 5:00. Use the side entrance.');
  await avery.page.click('#send-btn');
  const upd = avery.page.locator('#cmsgs .gc-chat-update', { hasText: 'Update gig' }).last();
  await upd.waitFor({ timeout: 15000 });
  await upd.click();
  await avery.page.waitForSelector('#oot-gc .gc-f[data-k="loadin"]');
  assert.equal(await avery.page.inputValue('#oot-gc .gc-f[data-k="loadin"]'), '5:00 PM', 'new time from the message');
  assert.equal(await avery.page.inputValue('#oot-gc .gc-note'), 'Use the side entrance.');
  // No lineup exists: Avery chooses who needs to know (Blake isn't playing this one).
  await avery.page.locator('#oot-gc .gc-who', { hasText: 'Blake Alpha' }).locator('input').uncheck();
  const preview = await avery.page.innerText('#oot-gc .gc-preview');
  assert.match(preview, /ALPHA Crew\s+Load-in changed: 5:30 PM → 5:00 PM\s+Load-in: 5:30 PM → 5:00 PM\s+“Use the side entrance\.”\s+Goes to 2: (Dana Both, Casey Alpha|Casey Alpha, Dana Both)/);
  assert.equal(await avery.page.innerText('#oot-gc .gc-save'), 'Save and notify 2');
  await shot(avery.page, 'gc1-leader-change-sheet');
  await avery.page.click('#oot-gc .gc-save');
  await waitForToast(avery.page, (t) => t.text.startsWith('Change saved — notice sent to 2') && isSuccess(t));
  await avery.page.waitForFunction(() => /📌 Gig updated — Winter Supper Show/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });

  // The gig itself and its Home summary changed once.
  const changes = await rows(`bands/${A}/gigChanges`);
  assert.equal(changes.length, 1);
  const gigId = changes[0].gigId;
  assert.equal((await listDocs(testEnv, `bands/${A}/gigdetails`))[gigId].loadin, '5:00 PM');
  assert.equal((await listDocs(testEnv, `bands/${A}/gigdetails`))[gigId].settime, '8:00 PM', 'the public show time is separate');
  let notices = await rows(`bands/${A}/gigNotices`);
  const blakeId = (await listDocs(testEnv, `bands/${A}/members`)) && Object.entries(await listDocs(testEnv, `bands/${A}/members`)).find(([, m]) => m.name === 'Blake Alpha')[0];
  assert.equal(notices.length, 2);
  assert.ok(!notices.some((n) => n.to === blakeId), 'a bandmate outside the chosen recipients gets no notice');

  // Dana, still in BRAVO: the band bar and Home show ALPHA's notice, labelled ALPHA. Home doesn't mark it read.
  await J.openTab(dana.page, 'home', '#oot-home-notices');
  assert.match(await dana.page.innerText('#oot-home-notices'), /NEEDS MY ATTENTION 1\s+ALPHA Crew: Load-in changed: 5:30 PM → 5:00 PM\s+Winter Supper Show · Fri/);
  assert.equal(await bell(dana.page), 1);
  assert.equal((await dana.page.innerText('#oot-band-bar .bb-name')), 'BRAVO Unit', 'still in BRAVO');
  await dana.page.click('#oot-home-notices');
  await dana.page.waitForSelector('#oot-notice-sheet .ns-item');
  await dana.page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = 'none'; }); // screenshot only: clear the arrival toast
  await shot(dana.page, 'gc1-dana-notification');
  notices = await rows(`bands/${A}/gigNotices`);
  assert.equal(notices.find((n) => n.to !== blakeId && /Dana/.test(JSON.stringify(n)) || true) && notices.every((n) => n.readAt === null), true, 'seeing the list is not reading the notice');
  // Opening it lands in ALPHA on the exact gig; Got it acknowledges once.
  await dana.page.click('#oot-notice-sheet .ns-open');
  await dana.page.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-mine', { timeout: 20000 });
  assert.equal(await dana.page.innerText('#oot-band-bar .bb-name'), 'ALPHA Crew');
  assert.match(await dana.page.innerText('#gd-body .r366-gig-title'), /Winter Supper Show/);
  assert.match(await dana.page.innerText('#oot-gc-box .gc-mine'), /GIG CHANGED · FROM AVERY ALPHA\s+Load-in: 5:30 PM → 5:00 PM\s+“Use the side entrance\.”/);
  assert.match(await dana.page.innerText('#gd-body'), /Load-In\s+5:00 PM/i);
  await avery.page.click('#tb-home'); // leader's view is checked below
  await dana.page.click('#oot-gc-box .gc-ack');
  await waitForToast(dana.page, (t) => /^Acknowledged/.test(t.text));
  await dana.page.waitForSelector('#oot-gc-box .gc-acked');
  assert.equal(await bell(dana.page), 0);
  // Back to ALPHA chat: her unfinished message is still there.
  await J.openBandChat(dana.page);
  assert.equal(await dana.page.inputValue('#cin'), 'ALPHA: should we open with Last Call?');

  // Leader: Acknowledged / Opened / Not opened, then a follow-up that skips a last-second Got it.
  // SEEN-LOADING: while who's seen it is still loading, the box says so; it never shows "(0)" in every group at once.
  // Test-only shortcut (page.evaluate): a MutationObserver records every state the box passes through.
  await avery.page.evaluate(() => {
    window.__seen = { zero: 0, wait: 0 };
    const look = () => {
      const st = document.querySelector('#oot-gc-box .gc-status'); if (!st) return;
      if (st.querySelector('.gc-seen-wait')) window.__seen.wait++;
      const g = [...st.querySelectorAll('.gc-group b')].map((b) => b.textContent);
      if (g.length === 3 && g.every((x) => /\(0\)$/.test(x))) window.__seen.zero++;
    };
    window.__seenObs = new MutationObserver(look); window.__seenObs.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await J.openGig(avery.page, F);
  await avery.page.waitForSelector('#oot-gc-box .gc-status');
  await avery.page.waitForFunction(() => /Acknowledged \(1\)/.test(document.querySelector('#oot-gc-box .gc-status').innerText), null, { timeout: 15000 });
  const seen = await avery.page.evaluate(() => { window.__seenObs.disconnect(); return window.__seen; });
  assert.equal(seen.zero, 0, 'SEEN-LOADING: never "(0)" in every group while loading');
  console.log('[SEEN-LOADING]', JSON.stringify(seen));
  assert.deepEqual(await status(avery.page), { acknowledged: ['Dana Both'], read: [], waiting: ['Casey Alpha'] });
  await avery.page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = 'none'; }); // screenshot only
  await shot(avery.page, 'gc1-leader-ack-list');
  await avery.page.click('#oot-gc-box .gc-follow');
  await avery.page.waitForSelector('#app-confirm-ok');
  assert.match(await avery.page.innerText('#app-confirm-card, #app-confirm').catch(() => ''), /Casey Alpha/);
  // While the follow-up is waiting for Avery's confirmation, Casey acknowledges.
  await J.openTab(casey.page, 'home', '#oot-home-notices');
  await casey.page.click('#oot-home-notices');
  await casey.page.click('#oot-notice-sheet .ns-open');
  await casey.page.waitForSelector('#oot-gc-box .gc-ack', { timeout: 20000 });
  await casey.page.click('#oot-gc-box .gc-ack');
  await casey.page.waitForSelector('#oot-gc-box .gc-acked');
  await avery.page.click('#app-confirm-ok');
  await waitForToast(avery.page, (t) => /Nobody reminded\. Casey Alpha acknowledged just now — not reminded\./.test(t.text));
  notices = await rows(`bands/${A}/gigNotices`);
  assert.ok(notices.every((n) => n.ackAt && !n.reminders), 'no reminder to someone who already answered');
  await avery.page.waitForFunction(() => /Everyone acknowledged/.test(document.getElementById('oot-gc-box').innerText), null, { timeout: 15000 });

  // Blake (not in the list) has nothing to answer.
  await J.openTab(blake.page, 'home', '#home-menu-btn');
  assert.equal(await bell(blake.page), 0);
  assert.equal(await blake.page.locator('#oot-home-notices').count(), 0);
  // BRAVO sees nothing of ALPHA's.
  assert.deepEqual(await rows(`bands/${B}/gigChanges`), []);
  assert.deepEqual(await rows(`bands/${B}/gigNotices`), []);
  assert.deepEqual(await forbiddenSeen(emery.page), [], 'BRAVO\'s leader never sees ALPHA\'s details');
  for (const s of [avery, emery, dana, casey, blake]) await s.ctx.close();
});

test('GC2 a second change replaces the first (old Got it doesn\'t count); a retry after losing signal makes one change; an offline musician sees the latest on reconnecting; public changes flag the flyer, private ones don\'t; cancel once', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const avery = await J.phone('GC2-avery');
  await J.startBand(avery, 'Avery Alpha', 'avery@alpha.example.test', 'ALPHA Crew');
  const dana = await J.phone('GC2-dana');
  await J.join(dana, await J.inviteLink(avery.page), 'Dana Both', 'dana@example.test', 'ALPHA Crew');
  const casey = await J.phone('GC2-casey');
  await J.join(casey, await J.inviteLink(avery.page), 'Casey Alpha', 'casey@alpha.example.test', 'ALPHA Crew');
  await J.addGig(avery.page, { months: F.months, day: F.day, name: 'Winter Supper Show', venue: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30', settime: '8' });
  const A = await bandId('ALPHA Crew');
  // A saved flyer for the gig.
  await J.openGig(avery.page, F);
  await avery.page.click('#r366-gig-flyer');
  await avery.page.waitForSelector('#oot-flyer .fly-canvas');
  await avery.page.click('#oot-flyer .fly-save');
  await waitForToast(avery.page, (t) => t.text === 'Flyer saved');
  await avery.page.click('#oot-flyer .fly-close');
  const approved = (await listDocs(testEnv, `bands/${A}/flyers`));
  const flyerId = Object.keys(approved)[0];

  const change = async (field, value, label) => {
    await J.openGig(avery.page, F);
    await gigMenu(avery.page, 'Send a gig change');
    await avery.page.fill(`#oot-gc .gc-f[data-k="${field}"]`, value);
    await avery.page.locator(`#oot-gc .gc-f[data-k="${field}"]`).blur();
    return avery.page.locator('#oot-gc .gc-save');
  };
  // 1) Load-in 5:30 → 5:00 (private): Dana acknowledges. The flyer is left alone.
  let t0 = await now(avery.page);
  await (await change('loadin', '5:00')).click();
  await toastSince(avery.page, t0, (t) => t.text.startsWith('Change saved — notice sent to 2'));
  await J.openTab(dana.page, 'home', '#oot-home-notices');
  await dana.page.click('#oot-home-notices'); await dana.page.click('#oot-notice-sheet .ns-open');
  await dana.page.waitForSelector('#oot-gc-box .gc-ack', { timeout: 20000 }); await dana.page.click('#oot-gc-box .gc-ack');
  await dana.page.waitForSelector('#oot-gc-box .gc-acked');
  await avery.page.waitForSelector('#oot-gc-box .gc-status');
  assert.equal(await avery.page.locator('#oot-gc-box .gc-flyer').count(), 0, 'a private load-in change leaves the flyer alone');

  // 2) Casey loses signal. Avery's first attempt at the next change fails offline; the retry makes one change.
  await casey.ctx.setOffline(true);
  const btn = await change('loadin', '4:45');
  await avery.ctx.setOffline(true);
  t0 = await now(avery.page);
  await btn.click();
  await toastSince(avery.page, t0, (t) => /^Not saved/.test(t.text), 40000);
  assert.equal((await rows(`bands/${A}/gigChanges`)).length, 1, 'nothing saved while offline');
  await avery.ctx.setOffline(false);
  await avery.page.waitForTimeout(1500);
  t0 = await now(avery.page);
  await avery.page.click('#oot-gc .gc-save');
  await toastSince(avery.page, t0, (t) => t.text.startsWith('Change saved — notice sent to 2'), 40000);
  let changes = await rows(`bands/${A}/gigChanges`);
  assert.equal(changes.length, 2, 'two changes in all: no duplicate from the retry');
  const latest = changes.sort((a, b) => b.at - a.at)[0];
  let notices = await rows(`bands/${A}/gigNotices`);
  assert.equal(notices.filter((n) => n.changeId === latest.changeId).length, 2, 'one notice per person for the new change');
  assert.ok(notices.filter((n) => n.changeId !== latest.changeId).every((n) => n.supersededBy === latest.changeId), 'old notices replaced');
  // Dana's earlier Got it doesn't count for 4:45.
  await avery.page.waitForFunction(() => /Acknowledged \(0\)/.test(document.querySelector('#oot-gc-box .gc-status').innerText), null, { timeout: 15000 });
  assert.match(await avery.page.innerText('#oot-gc-box .gc-status'), /Load-in: 5:00 PM → 4:45 PM/);
  await dana.page.waitForFunction(() => document.querySelector('#oot-gc-box .gc-ack'), null, { timeout: 15000 });
  assert.match(await dana.page.innerText('#oot-gc-box .gc-mine'), /Load-in: 5:00 PM → 4:45 PM/);
  // Casey reconnects: only the latest change is waiting.
  await casey.ctx.setOffline(false);
  await J.openTab(casey.page, 'home', '#home-menu-btn');
  await casey.page.waitForFunction(() => /Load-in changed: 5:00 PM → 4:45 PM/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 30000 });
  assert.equal(await bell(casey.page), 1, 'the replaced notice isn\'t shown as another thing to answer');

  // 3) Show time 8:00 → 8:30 (public): the flyer is flagged; a revised copy keeps the approved one.
  t0 = await now(avery.page);
  await (await change('settime', '8:30')).click();
  await toastSince(avery.page, t0, (t) => t.text.startsWith('Change saved — notice sent to 2'));
  await avery.page.waitForSelector('#oot-gc-box .gc-flyer', { timeout: 15000 });
  assert.match(await avery.page.innerText('#oot-gc-box .gc-flyer'), /Flyer needs review\s+Show time changed from 8:00 PM to 8:30 PM/);
  await avery.page.click('#oot-gc-box .gc-flyer-open');
  await avery.page.waitForSelector('#oot-flyer .fly-review');
  await avery.page.click('#oot-flyer .fly-revise');
  assert.equal((await flyerText(avery.page)).time, 'Show 8:30 PM');
  await avery.page.click('#oot-flyer .fly-save');
  await waitForToast(avery.page, (t) => /^Revised flyer saved — version 2 \(version 1 is kept\)/.test(t.text));
  const flyers = await listDocs(testEnv, `bands/${A}/flyers`);
  assert.equal(flyers[flyerId].version, 2);
  assert.equal(flyers[flyerId + '__v1'].export, approved[flyerId].export, 'the approved export is preserved');
  assert.equal(flyers[flyerId + '__v1'].text.time, 'Show 8:00 PM');
  await avery.page.click('#oot-flyer .fly-close');

  // 4) Cancel: two of Avery's screens confirm at once → one cancellation; the gig leaves Home.
  const second = await avery.ctx.newPage();
  await second.goto(J.appUrl()); await J.homeShows(second, 'ALPHA Crew');
  await J.openGig(avery.page, F); await J.openGig(second, F);
  await gigMenu(avery.page, 'Cancel gig'); await gigMenu(second, 'Cancel gig');
  assert.match(await avery.page.innerText('#oot-gc .gc-gig'), /Winter Supper Show · Fri, .* · Harbor Lights Supper Club/);
  await Promise.all([avery.page.click('#oot-gc .gc-save'), second.click('#oot-gc .gc-save')]);
  await avery.page.waitForTimeout(2500);
  changes = await rows(`bands/${A}/gigChanges`);
  assert.equal(changes.filter((c) => c.kind === 'cancel').length, 1, 'one cancellation');
  const det = (await listDocs(testEnv, `bands/${A}/gigdetails`))[latest.gigId];
  assert.equal(det.canceled, true);
  assert.equal((await listDocs(testEnv, `bands/${A}/events`))[latest.gigId].canceled, true, 'kept on the calendar, marked canceled');
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.waitForFunction(() => /Winter Supper Show is canceled/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  // Home's next-gig pill no longer offers the show: it says it's canceled until its date (no other upcoming gig).
  await dana.page.waitForFunction(() => { const p = document.querySelector('#oot-twin .oot-pill-gig'); return !!p && p.getAttribute('data-state') === 'canceled' && /^CANCELED\s+Winter Supper Show/.test(p.innerText); }, null, { timeout: 15000 });
  // Calendar keeps it, marked CANCELED.
  await J.openTab(dana.page, 'cal', '#sc-cal .dc');
  await J.toMonth(dana.page, F.months);
  await dana.page.locator('#sc-cal .dc', { has: dana.page.locator('.dn', { hasText: new RegExp('^' + F.day + '$') }) }).first().click();
  await dana.page.waitForSelector('#cal-drawer .cal-event-detail-card');
  assert.match(await dana.page.innerText('#cal-drawer .cal-event-title'), /CANCELED\s+Winter Supper Show/);
  await shot(dana.page, 'gc2-canceled-on-calendar');
  for (const s of [avery, dana, casey]) await s.ctx.close();
});

/** The phone's clock reads `iso` and runs from there (init script; the same as tutorial-kit.mjs clockScript). */
function clockScript(iso) {
  return `(function () { var R = Date, off = R.parse(${JSON.stringify(iso)}) - R.now();
  function D() { if (!(this instanceof D)) return new R(R.now() + off).toString(); var a = Array.prototype.slice.call(arguments); return a.length ? new (Function.prototype.bind.apply(R, [null].concat(a)))() : new R(R.now() + off); }
  D.prototype = R.prototype; D.now = function () { return R.now() + off; }; D.UTC = R.UTC; D.parse = R.parse; window.Date = D; })();`;
}
// ACK-READAT (Dec 13): opening a notice marks it opened (readAt) in Firestore; the phone didn't remember that, so a Got it
// right after sent readAt again, the rules (readAt once) refused the whole acknowledgment, and Sam saw "Not saved — You
// don't have permission to change this acknowledgment." while Pat was never told. The phones' clock is set to 2:30 PM
// today (init script) so the gig is tonight; the toasts are read with a MutationObserver (page.evaluate, test only).
test('GC3 ACK-READAT Sam opens Tonight and taps Got it at once: the acknowledgment lands, Pat sees it, no "Not saved"', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const d = new Date(), TODAY = d.getDate();
  const clock = clockScript(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(TODAY).padStart(2, '0') + 'T14:30:00');
  const pat = await J.phone('GC3-pat', [], clock);
  await J.startBand(pat, 'Pat Lead', 'pat@gc3.example.test', 'GC3 Band');
  const sam = await J.phone('GC3-sam', [], clock);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Player', 'sam@gc3.example.test', 'GC3 Band');
  await J.addGig(pat.page, { months: 0, day: TODAY, name: 'Late Supper Set', venue: 'Pier Hall', loadin: '5:30', settime: '8' });
  await J.closeOverlays(pat.page);
  await J.openGig(pat.page, { months: 0, day: TODAY });
  await gigMenu(pat.page, 'Send a gig change');
  await pat.page.fill('#oot-gc .gc-f[data-k="loadin"]', '5:00');
  await pat.page.locator('#oot-gc .gc-f[data-k="loadin"]').blur();
  await pat.page.click('#oot-gc .gc-save');
  await waitForToast(pat.page, (t) => /^Change saved — notice sent to 1/.test(t.text));
  await J.closeOverlays(pat.page);

  await J.openTab(sam.page, 'home', '#home-menu-btn');
  await sam.page.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || '') && /5:00 PM/.test(document.querySelector('#oot-twin .oot-pill-gig').innerText), null, { timeout: 20000 });
  await sam.page.evaluate(() => { window.__toasts = []; const t = document.getElementById('app-toast'); new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
  await sam.page.click('#oot-twin .oot-pill-gig');   // opening Tonight marks the notice opened
  await sam.page.click('#oot-show .sv-ack');          // and Got it straight away
  await waitForToast(sam.page, (t) => t.text === 'Acknowledged — Pat Lead can see you got it', 10000);
  await sam.page.waitForSelector('#oot-show .gc-acked');
  const B = await bandId('GC3 Band');
  let notes = [];
  for (let k = 0; k < 20; k++) { notes = await rows(`bands/${B}/gigNotices`); if (notes.length && notes[0].ackAt) break; await new Promise((r) => setTimeout(r, 300)); }
  assert.equal(notes.length, 1);
  assert.ok(notes[0].ackAt && notes[0].readAt, 'opened and acknowledged, both recorded');
  assert.deepEqual((await sam.page.evaluate(() => window.__toasts)).filter((x) => /^Not saved/.test(x)), [], 'no "Not saved" on Sam\'s phone');

  await J.openGig(pat.page, { months: 0, day: TODAY });
  await pat.page.waitForSelector('#oot-gc-box .gc-status');
  await pat.page.waitForFunction(() => /Acknowledged \(1\)/.test(document.querySelector('#oot-gc-box .gc-status').innerText), null, { timeout: 15000 });
  assert.match(await pat.page.innerText('#oot-gc-box .gc-status'), /Acknowledged \(1\)\s+Sam Player/);
  for (const s of [pat, sam]) await s.ctx.close();
});
