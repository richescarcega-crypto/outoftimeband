// Browser story AP1 (local emulators, a fictional band): a rehearsal proposed through the Assistant alerts bandmates'
// phones exactly as one proposed from Calendar → Rehearsal proposals does. Rich (bandleader) opens Home ⋮ → Assistant,
// says when and where, types it in the Assistant's bar, taps Open Rehearsal proposal and then the form's own Post proposal. The app POSTs 'proposal-posted' to the
// alert sender; Sam and Eli (who owe a vote) each get "<band>: Rich proposed a rehearsal", Rich's own phone gets nothing.
// Then Rich nudges the two from the proposal: the Nudge sheet says a phone alert goes with it, and each gets
// "<band>: please answer · <title>".
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; the band and both joins are made through the screens;
//   - the staging flag, the assistant worker's address and the alert sender's address are injected (addInitScript:
//     window.OOT_STAGING, OOT_ASSIST_URL, OOT_BAND_PUSH), standing in for staging/build-staging.mjs;
//   - the assistant worker runs locally in stub mode (browser/assist-sender.mjs); the alert sender is the real
//     staging/push-worker code on localhost (browser/push-sender.mjs) with OneSignal stood in (the test reads the
//     alerts it would send);
//   - Firestore and the emulator's account ids are read (listDocs, rules off) to check who each alert was addressed to.
//
// Run with: firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node --test browser/assistpush.browser.test.mjs"
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { startAssistSender } from './assist-sender.mjs';
import { startPushSender } from './push-sender.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, homeMenuItem } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const PHONE = { viewport: { width: 412, height: 915 } };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let testEnv, server, browser, worker;
const J = journeys(() => server);

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  worker = await startAssistSender({ origin: server.origin });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (worker) await worker.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

/** A Tuesday and Wednesday next month (always ahead), as words and as days. */
function nights() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 2) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7);
  const w = new Date(d); w.setDate(d.getDate() + 1);
  const iso = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  return { tue: iso(d), wed: iso(w), sayTue: MON[d.getMonth()] + ' ' + d.getDate(), sayWed: MON[w.getMonth()] + ' ' + w.getDate() };
}
async function waitAlerts(sender, re, n) {
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) { const a = sender.alerts.filter((x) => re.test(x.title)); if (a.length >= n) return a; await new Promise((r) => setTimeout(r, 200)); }
  throw new Error('no alert ' + re + ' — got: ' + sender.alerts.map((a) => a.title).join(' | ') + ' / requests: ' + JSON.stringify(sender.got.map((g) => g.body.kind)));
}

test('AP1 a rehearsal proposed through the Assistant alerts each bandmate who owes a vote (not the proposer), and Nudge alerts them again', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const sender = await startPushSender({ origin: server.origin });
  try {
    const inject = `window.OOT_STAGING = true; window.OOT_ASSIST_URL = ${JSON.stringify(worker.url)}; window.OOT_BAND_PUSH = { url: ${JSON.stringify(sender.url)} };`;
    const rich = await J.phone('AP1-rich', [], inject, PHONE);
    await J.startBand(rich, 'Rich Rivers', 'rich@ff.example.test', 'Fictional Fridays');
    const sam = await J.phone('AP1-sam', [], inject, PHONE); await J.join(sam, await J.inviteLink(rich.page), 'Sam Okafor', 'sam@ff.example.test', 'Fictional Fridays');
    const eli = await J.phone('AP1-eli', [], inject, PHONE); await J.join(eli, await J.inviteLink(rich.page), 'Eli Park', 'eli@ff.example.test', 'Fictional Fridays');
    const p = rich.page;
    await p.reload(); await J.homeShows(p, 'Fictional Fridays');
    const B = Object.entries(await listDocs(testEnv, 'bands')).find(([, b]) => b.name === 'Fictional Fridays')[0];
    const roster = Object.values(await listDocs(testEnv, 'bands/' + B + '/members'));
    const uid = (name) => roster.find((m) => m.name === name).uid;
    const others = [uid('Sam Okafor'), uid('Eli Park')].sort();

    // Home ⋮ → Assistant → the words in the bar → Open Rehearsal proposal → the proposal form, filled → Post proposal.
    const N = nights();
    await p.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 });
    await J.closeOverlays(p);
    await J.openTab(p, 'home', '#home-menu-btn');
    await p.click('#home-menu-btn');
    await (await homeMenuItem(p, 'Ask Riffley')).click();
    // ASSIST-SEARCH-BAR: the words in the bar → Best match, Rehearsal proposal → Open → the form, filled from the same words.
    await p.waitForSelector('#oot-assist .as-find');
    await p.fill('#oot-assist .as-find', `can we rehearse ${N.sayTue} or ${N.sayWed} 7 to 10 at Rich's garage`);
    await p.press('#oot-assist .as-find', 'Enter');
    await p.waitForSelector('#oot-assist .as-best[data-a="rehearsal"]');
    await p.click('#oot-assist .as-open');
    await p.waitForSelector('#reh-sheet .reh-save-proposal', { timeout: 20000 });
    await p.waitForFunction((d) => document.querySelector('#reh-sheet .reh-date-row .reh-date').value === d, N.tue, { timeout: 15000 });
    assert.equal(sender.got.length, 0, 'nothing is announced before Post proposal');
    await p.click('#reh-sheet .reh-save-proposal');
    await waitForToast(p, (t) => t.text === 'Proposal posted');

    // The app's POST: kind proposal-posted with the new proposal's id, as Rich (his own token).
    const prop = Object.entries(await listDocs(testEnv, 'bands/' + B + '/proposals'))[0];
    const posted = sender.got.find((g) => g.body.kind === 'proposal-posted');
    assert.ok(posted, 'the app POSTed proposal-posted — requests: ' + JSON.stringify(sender.got.map((g) => g.body.kind)));
    assert.deepEqual(posted.body, { kind: 'proposal-posted', bandId: B, proposalId: prop[0] });
    assert.match(posted.auth, /^Bearer \S+/);
    const [alert] = await waitAlerts(sender, /proposed a rehearsal$/, 1);
    assert.deepEqual(alert.to.slice().sort(), others, 'Sam and Eli, never Rich');
    assert.equal(alert.title, 'Fictional Fridays: Rich proposed a rehearsal');
    // AUTO-CAPS: the Assistant puts a place in Title Case ("Rich's garage" said → "Rich's Garage").
    assert.match(alert.message, /^Rehearsal · 2 dates · Rich.s Garage\nTap to vote\.$/);
    assert.match(alert.url, new RegExp('open=proposal&band=' + B + '&proposal=' + prop[0]));

    // Nudge: the sheet tells Rich a phone alert goes with it; each of the two gets "please answer".
    await J.openTab(p, 'cal', '#calendar-hero');
    await p.click('#cal-viewbar .cal-more');
    await p.click('#cal-more-menu [data-k="proposals"]');
    await p.locator('#proposals-list .reh-open-status').first().click();
    await p.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-nudge');
    await p.click('#reh-sheet .reh-nudge');
    await p.waitForSelector('#reh-sheet .reh-send-reminders');
    const info = await p.innerText('#reh-sheet .reh-remind-preview');
    assert.match(info, /and a phone alert if they.ve turned alerts on/);
    assert.doesNotMatch(info, /aren.t set up/);
    await p.click('#reh-sheet .reh-send-reminders');
    const nt = await waitForToast(p, (t) => t.text.startsWith('Nudge sent'));
    assert.equal(nt.text, 'Nudge sent to Eli Park, Sam Okafor · phone alert sent to Eli Park, Sam Okafor');
    const nudges = await waitAlerts(sender, /please answer/, 2);
    assert.deepEqual(nudges.map((a) => a.to[0]).sort(), others);
    for (const a of nudges) assert.equal(a.title, 'Fictional Fridays: please answer · Rehearsal');

    // REH-DELETE-PUSH: Rich deletes the vote: the same two phones hear it, his doesn't.
    if (!(await p.locator('#reh-sheet .reh-delete').isVisible().catch(() => false))) {
      if (await p.locator('#reh-sheet [aria-label="Close"]').isVisible().catch(() => false)) await p.click('#reh-sheet [aria-label="Close"]');
      await p.locator('#proposals-list .reh-open-status').first().click();
    }
    await p.click('#reh-sheet .reh-delete');
    await p.click('#app-confirm-ok');
    await waitForToast(p, (t) => t.text.startsWith('Proposal deleted'));
    const [gone] = await waitAlerts(sender, /deleted a rehearsal vote$/, 1);
    assert.equal(gone.title, 'Fictional Fridays: Rich deleted a rehearsal vote');
    assert.deepEqual(gone.to.slice().sort(), others, 'Sam and Eli, never Rich');
    assert.match(gone.message, /^Rehearsal\nThere.s nothing to answer now\.$/);
    for (const s of [rich, sam, eli]) await s.ctx.close();
  } finally {
    await sender.close();
  }
});
