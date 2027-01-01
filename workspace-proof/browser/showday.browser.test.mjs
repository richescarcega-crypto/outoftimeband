// Browser tests: notes that come back when they're needed, and "Open tonight's show"
// (local emulators, fictional people; everything made through the screens).
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - "offline" is Playwright's context.setOffline (the phone losing signal);
//   - the gigs are on today's date (the test runs against the real clock).
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess, shot, forbiddenSeen, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const TODAY = new Date().getDate();
const ALPHA_MARKS = ['ALPHA Crew', 'Harbor Lights', 'alley entrance', 'second chorus', 'Watch Avery', 'organizer'];

async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
async function songsTab(page) {
  await J.openTab(page, 'songs', '#library-list');
}
async function songsMenu(page, label) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: label }).first().click();
}
const showText = (page) => page.innerText('#oot-show .sv-card');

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

test('SD1 rehearsal notes and a venue note come back on gig night: Dana chooses between two shows, opens ALPHA\'s, sees the right arrival time, entrance, setlist, band notes and her own cues; offline is shown honestly', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const avery = await J.phone('SD1-avery');
  await J.startBand(avery, 'Avery Alpha', 'avery@alpha.example.test', 'ALPHA Crew');
  const emery = await J.phone('SD1-emery', ALPHA_MARKS);
  await J.startBand(emery, 'Emery Bravo', 'emery@bravo.example.test', 'BRAVO Unit');
  const dana = await J.phone('SD1-dana');
  await J.join(dana, await J.inviteLink(avery.page), 'Dana Both', 'dana@example.test', 'ALPHA Crew');
  await J.join(dana, await J.inviteLink(emery.page), 'Dana Both', 'dana@example.test', 'BRAVO Unit');
  const A = await bandId('ALPHA Crew');

  // Rehearsal: Avery records the band's decision on the song (BAND note).
  await songsTab(avery.page);
  await songsMenu(avery.page, 'Add new song');
  await avery.page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await avery.page.fill('#si-title-edit', 'Last Call');
  await avery.page.fill('#si-key', 'G');
  await avery.page.fill('#si-notes', 'End after the second chorus');
  await avery.page.click('#si-save-btn');
  await avery.page.waitForFunction(() => /Last Call/.test(document.getElementById('library-list').innerText), null, { timeout: 15000 });
  // Dana adds her private cue (MINE) on the same song, in ALPHA.
  await J.switchBand(dana.page, 'ALPHA Crew');
  await songsTab(dana.page);
  await dana.page.waitForFunction(() => /Last Call/.test(document.getElementById('library-list').innerText), null, { timeout: 15000 });
  await dana.page.locator('#library-list .song-lib-card', { hasText: 'Last Call' }).first().click();
  // The title opens Song details (the editor) in a private band.
  await dana.page.waitForSelector('#song-info-modal.on #si-key', { state: 'visible' });
  await dana.page.click('#si-notes-tab-mine');
  await dana.page.fill('#si-notes', 'Watch Avery for the cutoff');
  await dana.page.click('#si-save-btn');
  await dana.page.waitForTimeout(800);

  // Tonight's gigs: ALPHA at Harbor Lights (with a note for this show), BRAVO later.
  await J.addGig(avery.page, { months: 0, day: TODAY, name: 'Harbor Night', venue: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30', settime: '8', notes: 'Call the organizer on arrival tonight' });
  await J.addGig(emery.page, { months: 0, day: TODAY, name: 'Bravo Late Set', venue: 'Bravo Hall', loadin: '9:30', settime: '10:30' });
  // A reusable detail saved deliberately to the venue.
  await J.openGig(avery.page, { months: 0, day: TODAY });
  await gigMenu(avery.page, 'Note for next time here');
  assert.match(await avery.page.innerText('#oot-vnote .vn-dest'), /Saved to Harbor Lights Supper Club for every future gig there\.\s+Visible to ALPHA Crew/);
  await avery.page.fill('#oot-vnote .vn-text', 'Load through the alley entrance');
  await avery.page.click('#oot-vnote .vn-save');
  await waitForToast(avery.page, (t) => t.text === 'Saved to Harbor Lights Supper Club for next time');
  const venue = Object.values(await listDocs(testEnv, `bands/${A}/venues`))[0];
  assert.deepEqual(venue.instructions.map((i) => i.text), ['Load through the alley entrance']);
  const gigId = Object.entries(await listDocs(testEnv, `bands/${A}/events`)).find(([, e]) => e.title === 'Harbor Night')[0];
  assert.equal((await listDocs(testEnv, `bands/${A}/gigdetails`))[gigId].notes, 'Call the organizer on arrival tonight', 'the show note stays with this show');
  // Load-in moves to 5:00; Dana is told.
  await gigMenu(avery.page, 'Send a gig change');
  await avery.page.fill('#oot-gc .gc-f[data-k="loadin"]', '5:00');
  await avery.page.locator('#oot-gc .gc-f[data-k="loadin"]').blur();
  await avery.page.click('#oot-gc .gc-save');
  await waitForToast(avery.page, (t) => /^Change saved — notice sent to 1/.test(t.text));
  await J.closeOverlays(avery.page);
  // The setlist for tonight, linked to the gig.
  await J.openTab(avery.page, 'sets', '#setlists-menu-btn');
  await avery.page.click('#setlists-menu-btn');
  await avery.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await avery.page.fill('#r636-setlist-name', 'Harbor Night Set');
  const opt = await avery.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Harbor Night/.test(x[1])));
  await avery.page.selectOption('#r636-setlist-gig', opt[0]);
  await avery.page.click('#r636-create-save');
  await waitForToast(avery.page, (t) => isSuccess(t) && t.text === 'Linked setlist created');
  await avery.page.waitForSelector('#r639-empty-add-songs', { state: 'visible' });
  await avery.page.click('#r639-empty-add-songs');
  await avery.page.waitForSelector('#song-picker', { state: 'visible' });
  await avery.page.locator('#picker-list > div', { hasText: 'Last Call' }).click();
  await avery.page.click('#song-picker button[onclick="addPickedSongs()"]');
  await avery.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 1, null, { timeout: 15000 });

  // Gig night. Dana is in BRAVO: Home's Next gig card is BRAVO's show tonight (Option A), and ALPHA's show
  // tonight is the "Also today" line naming ALPHA — both with their times, each once.
  await J.switchBand(dana.page, 'BRAVO Unit');
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || '') && document.querySelectorAll('#oot-tonight-other .tn-other').length === 1, null, { timeout: 20000 });
  const card = (await dana.page.innerText('#oot-twin .oot-pill-gig')).replace(/\s+/g, ' ').trim();
  assert.equal(card, 'TONIGHT Bravo Late Set Load-in 9:30 PM', 'BRAVO’s show tonight on the gold pill, load-in first');
  assert.equal(await dana.page.innerText('#oot-tonight-other .tn-other').then((t) => t.replace(/\s+/g, ' ').trim()), 'Also today · ALPHA Crew: Harbor Night · Load-in 5:00 PM ›');
  assert.equal(await dana.page.locator('#oot-tonight').count(), 0, 'no separate Tonight list');
  await shot(dana.page, 'sd1-dana-two-shows');
  // The line takes her to ALPHA's Home (Dec 10); ALPHA's show is its own Tonight pill there.
  await dana.page.click('#oot-tonight-other .tn-other');
  await dana.page.waitForFunction(() => (document.querySelector('#oot-band-bar .bb-name') || {}).textContent === 'ALPHA Crew', null, { timeout: 20000 });
  assert.equal(await dana.page.evaluate(() => document.querySelector('.sc.on').id), 'sc-home');
  await dana.page.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || ''), null, { timeout: 20000 });
  await dana.page.click('#oot-twin .oot-pill-gig');
  await dana.page.waitForSelector('#oot-show .sv-card .sv-songs', { timeout: 20000 });
  // SHOW-1: the show can now open from the phone's copy a moment before the band's names arrive; it redraws with them.
  await dana.page.waitForFunction(() => /Latest change · from Avery Alpha/.test(document.querySelector('#oot-show .sv-card').innerText), null, { timeout: 15000 });
  const sv = await showText(dana.page);
  assert.match(sv, /ALPHA Crew\s+Harbor Night\s+.* · TONIGHT/);
  // Online and up to date: no sync box; "On" is a chip by the date (Dec 9).
  assert.equal(await dana.page.locator('#oot-show .sv-sync').count(), 0);
  assert.equal(await dana.page.innerText('#oot-show .sv-status'), 'On');
  assert.match(sv, /Load-in\s+5:00 PM\s+Show\s+8:00 PM/i);
  assert.match(sv, /Where\s+Harbor Lights Supper Club\s+200 Pier Road, Port Fiction\s+Directions/i);
  await dana.page.waitForFunction(() => /Load through the alley entrance/.test(document.querySelector('#oot-show .sv-vnotes').innerText), null, { timeout: 10000 });
  assert.match(sv, /Latest change · from Avery Alpha\s+Load-in: 5:30 PM → 5:00 PM/);
  assert.match(sv, /For this show\s+Call the organizer on arrival tonight/i);
  assert.match(sv, /Setlist\s+Gig mode\s+Harbor Night Set\s+Working draft — not published yet\s+1\. Last Call G\s+End after the second chorus\s+Only you Watch Avery for the cutoff/i);
  await dana.page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = 'none'; }); // screenshot only
  await shot(dana.page, 'sd1-dana-show-view');

  // Weak signal: offline is shown, and her Got it waits to sync.
  await dana.ctx.setOffline(true);
  await dana.page.waitForFunction(() => /Offline — showing what this phone last loaded at/.test(document.querySelector('#oot-show .sv-sync').innerText), null, { timeout: 10000 });
  await dana.page.click('#oot-show .sv-ack');
  await dana.page.waitForFunction(() => /1 change from you waiting to sync/.test(document.querySelector('#oot-show .sv-sync').innerText) && /You acknowledged this/.test(document.getElementById('oot-show').innerText), null, { timeout: 10000 });
  await shot(dana.page, 'sd1-dana-offline');
  let notice = Object.values(await listDocs(testEnv, `bands/${A}/gigNotices`))[0];
  assert.equal(notice.ackAt, null, 'not sent while offline');
  await dana.ctx.setOffline(false);
  // Back online with nothing waiting: the sync box goes away.
  await dana.page.waitForFunction(() => !document.querySelector('#oot-show .sv-sync') && /You acknowledged this/.test(document.getElementById('oot-show').innerText), null, { timeout: 30000 });
  notice = Object.values(await listDocs(testEnv, `bands/${A}/gigNotices`))[0];
  assert.ok(notice.ackAt, 'sent after reconnecting');

  // Avery's show view: the band's notes, but never Dana's private cue.
  await J.openGig(avery.page, { months: 0, day: TODAY });
  await gigMenu(avery.page, 'Open show view');
  await avery.page.waitForSelector('#oot-show .sv-songs');
  const asv = await showText(avery.page);
  assert.match(asv, /End after the second chorus/);
  assert.ok(!/Watch Avery for the cutoff/.test(asv), 'a private cue stays private');
  // Nothing private in chat or on the flyer record; BRAVO saw none of ALPHA's.
  const msgs = JSON.stringify(await listDocs(testEnv, `bands/${A}/messages`));
  assert.ok(!/Watch Avery|alley entrance/.test(msgs));
  assert.deepEqual(await forbiddenSeen(emery.page), [], 'BRAVO never sees ALPHA\'s show, notes or venue');
  for (const s of [avery, emery, dana]) await s.ctx.close();
});
