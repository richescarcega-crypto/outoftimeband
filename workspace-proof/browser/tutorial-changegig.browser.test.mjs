// Browser story TUT-CHG (TUT-RECUT 19, from book-gig 5–15): the lesson "Change or cancel a gig", on two phones, in
// template 2. Harbor Street Band has its five people, its art and profile photos, and a gig on Saturday Dec 19 (booked
// off camera: the lesson "Book a gig" shows that).
// Pat: Calendar → the key → Next gig (or the date) → the gig card ⋮ (each option ringed) → Send a gig change… → load-in 6:00 → 5:30 PM → Save and notify 4. Sam: Home →
// NEEDS MY ATTENTION → Open the gig in Harbor Street Band → Got it. Pat: the gig shows Acknowledged (1) · Sam Okafor, and
// the three still waiting. Cancel gig is ringed in the card ⋮, not tapped.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/change-gig/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after (harborStreet); the art and profile photos go to the app's pickers with setInputFiles;
//   - the gig is added off camera through Calendar;
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut;
//     the "Change saved" toast, which in the test build says phone alerts aren't set up, is hidden with page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, BAND } from './tutorial-kit.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { calendarKey, bothWays } from './tutorial-calfind.mjs';
import { artShows } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('change-gig', { v2: true });
const GIG = 'Pier Street Social', DAY = 19;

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

test('TUT-CHG Change or cancel a gig: Pat sends a load-in change, Sam taps Got it, Pat sees who has it; Cancel gig is in the gig\'s menu', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const pat = await J.phone('TUTCHG-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const sam = await J.phone('TUTCHG-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init: clockScript(CLOCK) });
  await J.addGig(p, { months: 0, day: DAY, name: GIG, venue: 'Pier Street Hall', loadin: '6:00', settime: '8:00' });
  await J.closeOverlays(p);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 10: every lesson starts on Home, with the band's logo and photo
  const dateCell = () => p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first();
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat sends a change. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'hook');
  await R.quick(pat, p.locator('#tb-cal'));   // rule 18: the button the opening line names
  await p.waitForSelector('#sc-cal.on .dc');
  await R.settle();
  await calendarKey(R, pat);   // Rich, Dec 13: the Calendar key, briefly, then both ways to a gig
  await bothWays(R, pat, DAY, 'Next gig Dec ' + DAY);
  // The shorter route (Rich, Dec 13): the gig card's own ⋮, no Gig details first.
  R.say(pat, 'change3');
  const card = p.locator('#cal-drawer .cal-event-detail-card', { has: p.locator('.cal-event-title', { hasText: GIG }) }).first();
  await R.quick(pat, card.locator('.cal-ev-kebab'));
  await p.waitForSelector('.cal-ev-menu .cal-ev-item');
  const items = p.locator('.cal-ev-menu .cal-ev-item');
  const labels = await items.evaluateAll((els) => els.map((e) => (e.querySelector('.songs-sheet-btn-label') || e).innerText.trim()));
  assert.deepEqual(labels, ['Edit gig', 'Share gig', 'Send a gig change…', 'Cancel gig…', 'Delete gig…']);
  await R.settle();
  // Every option, top to bottom, about a second each (Delete is ringed, not said).
  R.say(pat, 'menu');
  await R.showEach(pat, [0, 1, 2, 3, 4].map((k) => items.nth(k)), 1000);
  R.say(pat, 'menu2');
  await R.showEach(pat, [items.nth(3)]);
  await R.settle();
  const send = items.nth(2);
  R.say(pat, 'change4');
  await R.quick(pat, send);
  await p.waitForSelector('#oot-gc .gc-save');
  await R.settle();
  R.say(pat, 'type');
  const lf = p.locator('#oot-gc .gc-f[data-k="loadin"]');
  await lf.fill('');
  await R.type(pat, lf, '5:30'); await lf.blur();
  // Rich, Dec 13: hold on the finished entry, ringed, before moving on.
  await R.showEach(pat, [lf]);
  await R.settle();
  // Before Save: ring and say what the preview shows, then who gets it (Rich, Dec 13).
  R.say(pat, 'preview');
  assert.match(flat(await p.innerText('#oot-gc .gc-preview')), new RegExp('^' + BAND + ' Load-in changed: 6:00 PM → 5:30 PM Load-in: 6:00 PM → 5:30 PM Goes to 4: '));
  assert.equal(flat(await p.innerText('#oot-gc .gc-preview .gc-pv > b')), 'Load-in changed: 6:00 PM → 5:30 PM');
  await R.showEach(pat, [p.locator('#oot-gc .gc-preview .gc-pv > b')]);
  await R.settle();
  R.say(pat, 'who');
  assert.equal(await p.locator('#oot-gc .gc-who-box input:checked').count(), 4, 'all four bandmates ticked');
  await R.showEach(pat, [p.locator('#oot-gc .gc-who-box')]);
  await R.settle();
  R.say(pat, 'send');
  assert.equal(await p.innerText('#oot-gc .gc-save'), 'Save and notify 4', 'the button says how many get it');
  await R.quick(pat, p.locator('#oot-gc .gc-save'));
  await waitForToast(p, (t) => t.text.startsWith('Change saved — notice sent to 4'));
  // Footage only: the test build has no phone alerts, so this toast adds "(phone alerts aren't set up in this
  // version)", which a band on the real app doesn't see; it is hidden in the lesson (page.evaluate).
  if (RECORD) await p.evaluate(() => { const t = document.getElementById('app-toast'); if (t) { t.style.opacity = '0'; t.style.display = 'none'; } });
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam acknowledges. ──
  await sp.waitForFunction(() => /Load-in changed/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  assert.match(flat(await sp.innerText('#oot-home-notices')), new RegExp('^NEEDS MY ATTENTION 1 ' + BAND + ': Load-in changed: 6:00 PM → 5:30 PM ' + GIG));
  await artShows(sp);
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'notice');
  await R.quick(sam, sp.locator('#oot-home-notices'));
  await sp.waitForSelector('#oot-notice-sheet .ns-open', { state: 'visible' });
  await R.settle();
  R.say(sam, 'notice2');
  assert.equal(flat(await sp.innerText('#oot-notice-sheet .ns-open')), 'Open the gig in Harbor Street Band');
  await R.quick(sam, sp.locator('#oot-notice-sheet .ns-open'));
  await sp.waitForSelector('#oot-gc-box .gc-ack');
  await R.settle();
  R.say(sam, 'ack');
  assert.equal(flat(await sp.innerText('#oot-gc-box')), 'GIG CHANGED · FROM PAT RIVERA Load-in: 6:00 PM → 5:30 PM Got it');
  await R.tap(sam, '#oot-gc-box .gc-ack', 'Got it');
  await waitForToast(sp, (t) => /^Acknowledged/.test(t.text));
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat sees who has it. ──
  // Off camera, while Sam's phone was on screen: Pat opened the gig (a tap on its card), so its "who's seen it" box has
  // loaded before Pat's phone is back on screen (on camera it showed (0) in every group for a second while loading).
  await R.settle();
  await card.locator('.cal-event-title').click();
  await p.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-group[data-group="acknowledged"]');
  await p.waitForFunction(() => /Acknowledged \(1\)/.test((document.getElementById('oot-gc-box') || {}).innerText || ''), null, { timeout: 20000 });
  const box = flat(await p.innerText('#oot-gc-box'));
  assert.match(box, /Acknowledged \(1\) Sam Okafor/);
  assert.match(box, /Follow up with 3 still waiting$/);
  if (RECORD) await p.waitForTimeout(1200);
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'acked');
  await R.showEach(pat, [p.locator('#oot-gc-box .gc-group[data-group="acknowledged"]'), p.locator('#oot-gc-box .gc-group[data-group="waiting"]')]);
  await R.settle();
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();

  // What it left behind: the gig with its new load-in, one change, acknowledged by Sam.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const gd = Object.values(await listDocs(testEnv, `bands/${B}/gigdetails`));
  assert.deepEqual(gd.map((x) => x.loadin), ['5:30 PM']);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${B}/gigChanges`)).length, 1);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-CHG cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
