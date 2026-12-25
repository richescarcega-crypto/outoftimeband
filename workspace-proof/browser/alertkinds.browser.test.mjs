// Browser story AL2 (ALERTS-PLAN.md step 1c, NOTIF-RULES): the new phone alerts, each from the app's own screens.
// Pat (bandleader) adds a gig and a rehearsal, posts an announcement, writes in band chat, sends Sam a direct message and publishes the
// gig's setlist. Each one reaches Sam's phone (never Pat's own), with words built from the record, and tapping it opens
// that thing in the band: the gig on the Calendar, Home, the band chat, Pat's conversation, the setlist's Got it.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; two phones emulated with Playwright;
//   - the phone-alert sender is the real staging/push-worker code on localhost (push-sender.mjs), reading the local
//     emulator as the sender; OneSignal is stood in (the test reads the alerts it would send), and the app is pointed
//     at it by an injected window.OOT_BAND_PUSH (a staging build with staging/push.json sets the same);
//     "tapping the alert" is opening the exact link the alert carries;
//   - the test reads account ids from the emulator (listDocs) to check who each alert was addressed to.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { startPushSender } from './push-sender.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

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

function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7);
  return { months: 1, day: d.getDate() };
}
async function tapAlert(page, alert) {
  const link = new URL(alert.url); const u = new URL(J.appUrl());
  for (const [k, v] of link.searchParams) u.searchParams.set(k, v);
  await page.goto(u.href);
}
async function waitAlert(sender, re) {
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) { const a = sender.alerts.find((x) => re.test(x.title)); if (a) return a; await new Promise((r) => setTimeout(r, 200)); }
  throw new Error('no alert ' + re + ' — got: ' + sender.alerts.map((a) => a.title).join(' | ') + ' / requests: ' + JSON.stringify(sender.got.map((g) => g.body.kind)));
}
async function addSong(page, title) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}

test('AL2 a new gig, an announcement, band chat, a direct message and a published setlist each alert the bandmate\'s phone (not the sender\'s) and open the right thing', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const sender = await startPushSender({ origin: server.origin });
  try {
    const pat = await J.phone('AL2-pat', [], null, CTX), sam = await J.phone('AL2-sam', [], null, CTX);
    for (const p of [pat, sam]) await p.ctx.addInitScript((url) => { window.OOT_BAND_PUSH = { url }; }, sender.url);
    await J.startBand(pat, 'Pat', 'pat@example.test', 'Fictional Fridays');
    await J.join(sam, await J.inviteLink(pat.page), 'Sam', 'sam@example.test', 'Fictional Fridays').catch(async (e) => {
      await sam.page.screenshot({ path: process.env.AL2_DEBUG || '/dev/null' }).catch(() => {});
      throw new Error('join: ' + await sam.page.evaluate(() => { const o = document.getElementById('oot-onboard'); return (o && o.getAttribute('data-onb')) + ' | ' + (o ? o.innerText.slice(0, 600) : ''); }) + ' / ' + e.message);
    });
    const pp = pat.page, sp = sam.page;
    pp.on('dialog', (x) => x.dismiss().catch(() => {}));
    const bands = Object.entries(await listDocs(testEnv, 'bands'));
    const B = bands.find(([, b]) => b.name === 'Fictional Fridays')[0];
    const roster = Object.entries(await listDocs(testEnv, 'bands/' + B + '/members'));
    const patM = roster.find(([, m]) => m.name === 'Pat'), samM = roster.find(([, m]) => m.name === 'Sam');
    const toSam = (a) => assert.deepEqual(a.to, [samM[1].uid], a.title + ': only Sam\'s phone');

    // 1. A new gig.
    const F = friday();
    await J.addGig(pp, { months: F.months, day: F.day, name: 'Harbor Night', venue: 'Harbor Lights Supper Club', settime: '8' });
    const gig = await waitAlert(sender, /new gig/);
    toSam(gig);
    assert.equal(gig.title, 'Fictional Fridays: new gig · Harbor Night');
    assert.match(gig.message, /Harbor Lights Supper Club\nTap to see it on the Calendar\.$/);
    await tapAlert(sp, gig);
    await sp.waitForFunction(() => document.getElementById('tb-cal').classList.contains('on'), null, { timeout: 20000 });
    await sp.waitForFunction(() => /Harbor Night/.test(document.body.innerText), null, { timeout: 10000 });
    await J.closeOverlays(sp);

    // 1b. A new rehearsal straight on the Calendar (REHEARSAL-ADDED-NO-ALERT): the same "new" alert as a gig.
    await J.addRehearsal(pp, { months: F.months, day: F.day === 1 ? 2 : F.day - 1, title: 'Harbor Run-through', loc: 'Pat\'s garage', start: '19:00' });
    const reh = await waitAlert(sender, /new rehearsal/);
    toSam(reh);
    assert.equal(reh.title, 'Fictional Fridays: new rehearsal · Harbor Run-through');
    assert.match(reh.message, /Pat's garage\nTap to see it on the Calendar\.$/);
    await tapAlert(sp, reh);
    await sp.waitForFunction(() => document.getElementById('tb-cal').classList.contains('on'), null, { timeout: 20000 });
    await sp.waitForFunction(() => /Harbor Run-through/.test(document.body.innerText), null, { timeout: 10000 });
    await J.closeOverlays(sp);

    // 2. An announcement.
    await J.openTab(pp, 'home', '#home-social-row');
    await pp.click('#home-menu-btn');
    await pp.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first().click();
    await pp.waitForSelector('#oot-ann');
    await pp.click('#oot-ann .ann-composer summary');
    await pp.fill('#oot-ann .ann-new', 'Black shirts on Friday, please.');
    await pp.click('#oot-ann .ann-post');
    await waitForToast(pp, (t) => /Posted to the band/.test(t.text));
    await pp.click('#oot-ann .ann-close');
    const ann = await waitAlert(sender, /announcement from Pat/);
    toSam(ann);
    assert.equal(ann.message, 'Black shirts on Friday, please.');
    await tapAlert(sp, ann);
    await sp.waitForFunction(() => document.getElementById('tb-home').classList.contains('on'), null, { timeout: 20000 });
    await sp.locator('#announce-card', { hasText: 'Black shirts on Friday' }).waitFor({ timeout: 15000 });

    // 3. Band chat.
    await J.openBandChat(pp);
    await pp.fill('#cin', 'Sound check moved to 6.');
    await pp.click('#send-btn');
    const chat = await waitAlert(sender, /^Fictional Fridays · Pat$/);
    toSam(chat);
    assert.equal(chat.message, 'Sound check moved to 6.');
    assert.equal(chat.topic, 'chat-' + B, 'a newer band chat alert replaces the older one');
    await tapAlert(sp, chat);
    await sp.waitForSelector('#chat-thread-screen', { state: 'visible', timeout: 20000 });
    await sp.locator('#msg-' + chat.data.messageId).waitFor({ timeout: 15000 });
    // The band chat it opens counts the band, never "0 members" (seen on a real Galaxy, Dec 17).
    await sp.waitForFunction(() => document.getElementById('thread-sub').textContent === 'Everyone in the band · 2 members', null, { timeout: 15000 });

    // 4. A direct message to Sam.
    await pp.goto(J.appUrl());
    await J.homeShows(pp, 'Fictional Fridays');
    await J.openDm(pp, 'Sam');
    await pp.fill('#cin', 'Can you bring the DI box?');
    await pp.click('#send-btn');
    const dm = await waitAlert(sender, /^Pat \(Fictional Fridays\)$/);
    toSam(dm);
    assert.equal(dm.message, 'Can you bring the DI box?');
    assert.equal(dm.data.thread, patM[0], 'opens the conversation with Pat');
    await tapAlert(sp, dm);
    await sp.waitForSelector('#chat-thread-screen', { state: 'visible', timeout: 20000 });
    await sp.locator('#msg-' + dm.data.messageId).waitFor({ timeout: 15000 });

    // 5. The gig's setlist, published.
    await pp.goto(J.appUrl());
    await J.homeShows(pp, 'Fictional Fridays');
    await J.openTab(pp, 'songs', '#library-list');
    for (const t of ['Valerie', 'Midnight Ferry']) await addSong(pp, t);
    await J.openTab(pp, 'sets', '#setlists-menu-btn');
    await pp.click('#setlists-menu-btn');
    await pp.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
    await pp.fill('#r636-setlist-name', 'Harbor Night Set');
    const opt = await pp.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Harbor Night/.test(x[1])));
    await pp.selectOption('#r636-setlist-gig', opt[0]);
    await pp.click('#r636-create-save');
    await waitForToast(pp, (t) => t.text === 'Linked setlist created');
    await pp.click('#r639-empty-add-songs');
    await pp.waitForSelector('#song-picker', { state: 'visible' });
    for (const t of ['Valerie', 'Midnight Ferry']) await pp.locator('#picker-list > div', { hasText: new RegExp('^\\s*' + t + '\\b') }).first().click();
    await pp.click('#song-picker button[onclick="addPickedSongs()"]');
    await pp.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 2, null, { timeout: 15000 });
    await pp.click('.setlist-edit-x-r886');
    await J.openTab(pp, 'sets', '#sll .slc');
    const card = pp.locator('#sll .slc', { hasText: 'Harbor Night Set' }).first();
    if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
    await pp.locator('.setlist-expanded-kebab').first().click();
    await pp.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first().click();
    await pp.click('#oot-pub .pub-save');
    await waitForToast(pp, (t) => t.text === 'Published revision 1 — sent to 1');
    const set = await waitAlert(sender, /new setlist for Harbor Night/);
    toSam(set);
    await tapAlert(sp, set);
    await sp.locator('.gc-mine', { hasText: 'NEW SETLIST' }).first().waitFor({ timeout: 20000 });

    // Every request was answered, and nothing ever went to Pat's own phone.
    assert.deepEqual(sender.got.map((g) => g.body.kind).filter((k) => /added|announcement|chat|dm|setlist/.test(k)).sort(),
      ['announcement-posted', 'chat-posted', 'dm-posted', 'event-added', 'event-added', 'setlist-published']);
    assert.ok(sender.alerts.every((a) => !a.to.includes(patM[1].uid)), 'never the sender');
  } finally {
    await sender.close();
  }
});
