// Browser story TUT-L (VID-4c, Share part): the lesson "Share your setlist", on two phones.
// Pat: Setlists → the gig's setlist → ⋮ → Publish for the gig → what's in it and who's told → Publish revision 1.
// Sam: Home → New setlist → open the gig → Got it. Pat: Reorder songs → the closer to the opener → Save →
// Publish for the gig → "… moved to the opener" → Publish revision 2. Sam: Home → what moved → Got it → the setlist's ⋮ →
// Printable setlist, marked Published revision 2.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/share-setlist/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person would text it), off camera;
//   - the songs, the gig and the setlist are made off camera through the app's own screens (the lessons "Build a
//     timed setlist" and "Book or change a gig" show that);
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - the reorder uses Playwright's drag on the grip (a finger drag on a phone);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast, dragSong, isSuccess } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('share-setlist');
const BAND = 'Harbor Street Band';
const GIG = 'Pier Street Social';
const SET = 'Pier Street Set';
const SONGS = [['Harbor Lights', 'G'], ['Midnight Ferry', 'E'], ['Salt Road', 'C'], ['Last Call', 'D']];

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
const item = (page, label) => page.locator('button.songs-sheet-btn', { hasText: label }).first();
/** Setlists → the setlist → ⋮, one line a tap: `ids` are the lines said before each (the card's is skipped when the
 *  setlist is already open). */
async function openSet(R, s, ids) {
  const page = s.page;
  R.say(s, ids[0]);
  await R.until(1, 0);
  await J.closeOverlays(page);   // whatever sheet was open closes as the line ends, then the ring is on Setlists
  await R.quick(s, page.locator('#tb-sets'));
  const card = page.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  await R.settle();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) {
    R.say(s, ids[1]);
    await R.quick(s, card);
    await page.locator('.setlist-expanded-kebab').first().waitFor({ state: 'visible', timeout: 10000 });
    await R.settle();
  }
  R.say(s, ids[2]);
  await R.quick(s, page.locator('.setlist-expanded-kebab').first());
  await page.locator('button.songs-sheet-btn').first().waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
}
/** Home → the notice → Open the gig → Got it, one line a tap. */
async function gotIt(R, s, rev, lines, ids) {
  const page = s.page;
  R.say(s, ids[0]);
  await R.quick(s, page.locator('#tb-home'));
  await page.waitForFunction((r) => new RegExp((r === 1 ? 'New setlist' : 'Setlist updated') + ': Pier Street Set \\(revision ' + r + '\\)').test((document.getElementById('oot-home-notices') || {}).innerText || ''), rev, { timeout: 20000 });
  await R.settle();
  R.say(s, ids[1]);
  await R.quick(s, page.locator('#oot-home-notices'));
  const it = page.locator('#oot-notice-sheet .ns-item', { hasText: '(revision ' + rev + ')' }).first();
  await it.waitFor({ state: 'visible' });
  const t = flat(await it.innerText());
  for (const l of lines) assert.ok(t.includes(l), 'the notice says: ' + l + ' — got: ' + t);
  await R.settle();
  R.say(s, ids[2]);
  await R.quick(s, it.locator('.ns-open'));
  await page.waitForSelector('#oot-gc-box .gc-ack', { timeout: 20000 });
  await R.settle();
  R.say(s, ids[3]);
  await R.quick(s, page.locator('#oot-gc-box .gc-ack'));
  await page.waitForSelector('#oot-gc-box .gc-acked');
}

test('TUT-L Share your setlist: Pat publishes rev 1, Sam says Got it; Pat moves a song and publishes rev 2 with what changed; Sam says Got it and opens the stage setlist marked rev 2', { timeout: 400000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const d = new Date(Date.now() + 10 * 864e5), now = new Date();
  const months = (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth();
  // Off camera: Pat's band, Sam's invitation, four songs, the gig and its setlist, through the app's own screens.
  const pat = await J.phone('TUTL-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);   // off camera: the band's logo and Home photo, through the app's pickers
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const link = await J.inviteLink(p);
  const sam = await J.phone('TUTL-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.openTab(p, 'songs', '#library-list');
  for (const [t, k] of SONGS) await addSong(p, t, k);
  await J.addGig(p, { months, day: d.getDate(), name: GIG, venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', SET);
  const opt = await p.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Pier Street Social/.test(x[1])));
  await p.selectOption('#r636-setlist-gig', opt[0]);
  await p.click('#r636-create-save');
  await waitForToast(p, (t) => t.text === 'Linked setlist created');
  await p.click('#r639-empty-add-songs');
  await p.waitForSelector('#song-picker', { state: 'visible' });
  for (const [t] of SONGS) await p.locator('#picker-list > div', { hasText: new RegExp('^\\s*' + t + '\\b') }).first().click();
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 4, null, { timeout: 15000 });
  if (await p.locator('.setlist-edit-x-r886').isVisible()) await p.click('.setlist-edit-x-r886');   // edit mode, if it stayed open (was a silent 30-second wait)
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  // Off camera: the 6-second welcome toast from starting the band has finished.
  if (RECORD) await p.waitForTimeout(6500);

  // ── Pat publishes rev 1. ──
  let g = R.seg.start(pat, 'pat');
  await openSet(R, pat, ['publish', 'publish2', 'publish3']);
  R.say(pat, 'publish4');
  await R.tap(pat, item(p, 'Publish for the gig'), 'Publish for the gig', 0.95, item(p, 'Publish for the gig').locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-pub .pub-summary');
  await R.settle();
  R.say(pat, 'rev1');
  assert.match(flat(await p.innerText('#oot-pub .pub-summary')), /First published version: 4 songs/);
  assert.match(flat(await p.innerText('#oot-pub')), /Sam Okafor/);
  await R.show(pat, p.locator('#oot-pub .pub-summary'), 0.45);
  await R.tap(pat, '#oot-pub .pub-save', 'Publish revision 1', 0.95);
  await waitForToast(p, (t) => t.text === 'Published revision 1 — sent to 1');
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam: Got it. ──
  g = R.seg.start(sam, 'sam');
  await gotIt(R, sam, 1, ['New setlist: Pier Street Set (revision 1)'], ['gotit', 'gotit2', 'gotit3', 'gotit4']);
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat moves the closer to the opener and publishes rev 2. ──
  await J.closeOverlays(p);   // off camera
  g = R.seg.start(pat, 'pat');
  await openSet(R, pat, ['change', 'change2', 'change3']);
  R.say(pat, 'change4');
  await R.quick(pat, p.locator('button.songs-sheet-btn', { hasText: /Reorder songs|Rename \/ Reorder/ }).first());
  await p.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  await R.settle();
  R.say(pat, 'change5');
  await R.until(1, 0);
  await dragSong(p, 3, 0);
  await R.settle();
  R.say(pat, 'change6');
  await R.quick(pat, p.locator('#sl-save-order-icon'));
  await waitForToast(p, (t) => isSuccess(t) && t.text === 'Setlist order saved');
  if (await p.locator('.setlist-edit-x-r886').isVisible()) await p.click('.setlist-edit-x-r886');   // edit mode, if it stayed open (was a silent 30-second wait)
  await R.settle();
  await openSet(R, pat, ['pub2a', 'pub2b', 'pub2c']);
  R.say(pat, 'pub2d');
  await R.tap(pat, item(p, 'Publish for the gig'), 'Publish for the gig', 0.95, item(p, 'Publish for the gig').locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-pub .pub-summary');
  assert.match(flat(await p.innerText('#oot-pub .pub-summary')), /Last Call moved to the opener/);
  await R.settle();
  R.say(pat, 'pub2e');
  await R.show(pat, p.locator('#oot-pub .pub-summary'), 0.75);
  await R.tap(pat, '#oot-pub .pub-save', 'Publish revision 2', 0.95);
  await waitForToast(p, (t) => t.text === 'Published revision 2 — sent to 1');
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam: what moved, Got it, the stage setlist. ──
  await J.closeOverlays(sp);   // off camera
  g = R.seg.start(sam, 'sam');
  await gotIt(R, sam, 2, ['Setlist updated: Pier Street Set (revision 2)', 'Last Call moved to the opener'], ['rev2', 'rev2b', 'rev2c', 'rev2d']);
  await R.settle();
  // The gig Sam just acknowledged is still open: he closes it himself, on its own line.
  R.say(sam, 'stg0');
  await R.quick(sam, sp.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first());
  await sp.waitForSelector('#gig-detail-modal.on', { state: 'detached' }).catch(() => {});
  await sp.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 });
  await R.settle();
  await openSet(R, sam, ['stg1', 'stg2', 'stg3']);
  R.say(sam, 'stage');
  const stage = item(sp, 'Printable setlist');
  await R.tap(sam, stage, 'Printable setlist', 0.4, stage.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-stage .stg-canvas');
  assert.match(flat(await sp.innerText('#oot-stage .stg-count')), /^1 page · Published revision 2 · /);
  await R.settle();
  R.say(sam, 'stage2');
  await R.show(sam, sp.locator('#oot-stage .stg-count'), 0.98);
  await R.settle();
  // The closing tip, over the setlist's own menu: Share setlist is in it.
  R.say(sam, 'mo0');
  await R.quick(sam, sp.locator('#oot-stage .stg-close').first());
  await sp.waitForSelector('#oot-stage', { state: 'detached' });
  await R.settle();
  R.say(sam, 'mo1');
  await R.quick(sam, sp.locator('#tb-sets'));
  await R.settle();
  const scard = sp.locator('#sll .slc', { hasText: SET }).first();
  if (!(await scard.evaluate((el) => el.classList.contains('expanded-setlist-header')))) { R.say(sam, 'mo2'); await R.quick(sam, scard); await R.settle(); }
  R.say(sam, 'mo3');
  await R.quick(sam, sp.locator('.setlist-expanded-kebab').first());
  await R.closing(sam, 'more', item(sp, 'Share setlist'));
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: two published versions, Last Call first in rev 2; both notices acknowledged.
  const pubs = Object.values(await listDocs(testEnv, `bands/${B}/setlistPubs`)).sort((a, b) => a.rev - b.rev);
  assert.deepEqual(pubs.map((x) => [x.rev, x.songs.map((s) => s.t)]), [[1, SONGS.map((s) => s[0])], [2, ['Last Call', 'Harbor Lights', 'Midnight Ferry', 'Salt Road']]]);
  const notes = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`)).filter((n) => n.kind === 'setlist');
  assert.equal(notes.length, 2);
  assert.ok(notes.every((n) => n.ackAt), 'Sam said Got it to both');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { pat: vp, sam: vs }, R.cues, R.segs);
});
