// Browser story TUT-D (VID-5): the lesson "It's gig day — what do I open?", on Sam's phone.
// Sam: Home → Tonight → the show screen: load-in and show time, where with Directions, the latest change → Got it,
// Pat's note for tonight, and the published setlist with keys.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/gig-day/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the gig is on today's date (the test runs against the real clock);
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person would text it), off camera;
//   - off camera, through the app's own screens: Pat's songs, the gig, its setlist (published), and a load-in change;
//     Sam's Got it for the setlist (the lesson "Share your setlist" shows that);
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - footage only: tap rings, the gold outline and the name label (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('gig-day');
const BAND = 'Harbor Street Band';
const GIG = 'Pier Street Social';
const SONGS = [['Harbor Lights', 'G'], ['Midnight Ferry', 'E'], ['Last Call', 'D']];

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

async function addSong(page, title, key) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-key', key);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}

test('TUT-D It\'s gig day: Sam opens Tonight from Home and finds the times, the place, the latest change (Got it), tonight\'s note and the published setlist on one screen', { timeout: 400000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const TODAY = new Date().getDate();
  // Off camera, through the app's own screens.
  const pat = await J.phone('TUTD-pat');
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);   // off camera: the band's logo and Home photo, through the app's pickers
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const link = await J.inviteLink(p);
  const sam = await J.phone('TUTD-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();   // its recording starts with its page
  const sp = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(p, 'songs', '#library-list');
  for (const [t, k] of SONGS) await addSong(p, t, k);
  await J.addGig(p, { months: 0, day: TODAY, name: GIG, venue: 'Pier Street Hall', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30', settime: '8', notes: 'Use the side door on Pier Road' });
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', 'Pier Street Set');
  const opt = await p.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Pier Street Social/.test(x[1])));
  await p.selectOption('#r636-setlist-gig', opt[0]);
  await p.click('#r636-create-save');
  await waitForToast(p, (t) => t.text === 'Linked setlist created');
  await p.click('#r639-empty-add-songs');
  await p.waitForSelector('#song-picker', { state: 'visible' });
  for (const [t] of SONGS) await p.locator('#picker-list > div', { hasText: new RegExp('^\\s*' + t + '\\b') }).first().click();
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 3, null, { timeout: 15000 });
  if (await p.locator('.setlist-edit-x-r886').isVisible()) await p.click('.setlist-edit-x-r886');
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#sll .slc');
  const card = p.locator('#sll .slc', { hasText: 'Pier Street Set' }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first().click();
  await p.click('#oot-pub .pub-save');
  await waitForToast(p, (t) => t.text === 'Published revision 1 — sent to 1');
  await J.closeOverlays(p);
  // Sam has the setlist (Got it), off camera.
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction(() => /Pier Street Set \(revision 1\)/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await sp.click('#oot-home-notices');
  await sp.locator('#oot-notice-sheet .ns-item', { hasText: '(revision 1)' }).locator('.ns-open').click();
  await sp.waitForSelector('#oot-gc-box .gc-ack', { timeout: 20000 }); await sp.click('#oot-gc-box .gc-ack');
  await sp.waitForSelector('#oot-gc-box .gc-acked');
  await J.closeOverlays(sp);
  // Load-in moves to 5:00.
  await J.openGig(p, { months: 0, day: TODAY });
  await gigMenu(p, 'Send a gig change');
  await p.fill('#oot-gc .gc-f[data-k="loadin"]', '5:00');
  await p.locator('#oot-gc .gc-f[data-k="loadin"]').blur();
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Change saved — notice sent to 1/.test(t.text));
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || '') && /5:00 PM/.test(document.querySelector('#oot-twin .oot-pill-gig').innerText), null, { timeout: 20000 });

  // ── Sam: Home → Tonight. ──
  const g = R.seg.start(sam, 'sam');
  R.say(sam, 'home');
  const pill = sp.locator('#oot-twin .oot-pill-gig');
  assert.equal(flat(await pill.innerText()), 'TONIGHT ' + GIG + ' Load-in 5:00 PM');
  await R.tap(sam, pill, null, 0.95);
  await sp.waitForSelector('#oot-show .sv-card .sv-songs', { timeout: 20000 });
  await R.settle();
  R.say(sam, 'where');
  const sv = flat(await sp.innerText('#oot-show'));
  assert.match(sv, new RegExp(BAND + ' ' + GIG + ' .* · TONIGHT'));
  assert.match(sv, /Load-in 5:00 PM Show 8:00 PM/i);
  assert.match(sv, /Where Pier Street Hall 200 Pier Road, Port Fiction Directions/i);
  await R.show(sam, sp.locator('#oot-show .sv-grid').first(), 0.45);
  await R.show(sam, sp.locator('#oot-show .sv-maps'), 0.95);
  await R.settle();
  R.say(sam, 'change');
  assert.match(sv, /Latest change · from Pat Rivera Load-in: 5:30 PM → 5:00 PM/);
  await R.tap(sam, '#oot-show .sv-ack', 'Got it', 0.85);
  await sp.waitForFunction(() => /You acknowledged this/.test(document.getElementById('oot-show').innerText), null, { timeout: 15000 });
  await R.settle();
  R.say(sam, 'set');
  const sv2 = flat(await sp.innerText('#oot-show'));
  assert.match(sv2, /For this show Use the side door on Pier Road/i);
  assert.match(sv2, /Setlist Pier Street Set Published revision 1 .*1\. Harbor Lights G 2\. Midnight Ferry E 3\. Last Call D/i);
  // The note sits under the latest change and the setlist near the top, so each is pointed at in turn.
  await R.spot(sam, sp.locator('#oot-show .sv-note'));
  await R.until(0.45, 0);
  await R.unspot(sam);
  await R.show(sam, sp.locator('#oot-show .sv-songs'), 0.98);
  await R.settle();
  await R.closing(sam, 'more');
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: both of Sam's notices acknowledged.
  const notes = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`));
  assert.equal(notes.length, 2);
  assert.ok(notes.every((n) => n.ackAt), 'Sam has both');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { sam: vs }, R.cues, R.segs);
});
