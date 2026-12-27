// Browser story TUT-ASSIST (Dec 26, ASSIST-LESSON-SCRIPT; the bandleader asked for a standalone "Ask the Assistant"
// lesson, filmed with the overview's Assistant section), in template 2, paced by tutorial-paced.mjs. Pat (the
// bandleader): Home ⋮ → Assistant → types a gig the band just booked → Best match "New gig · Lantern Room · Sat Dec 26"
// (Or did you mean below it) → Open New gig → "Here's what I understood" (Not quite: change type) → Open the form →
// New gig, filled in ("Tap any field to edit.", the gold "+ Add …" fields) → Gig name changed to Winter Ball → Add gig.
// Sam: Calendar → Saturday, December 26 has the Winter Ball. Wording from js/oot-assist-ui.js; the live build's confirm
// card is on (OOT_ASSIST_CONFIRM), as production/build-live.mjs writes it.
//
// Shortcuts a bandleader can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the band's history is written straight to the emulator database with admin access
//     (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - INJECTED CONFIG: the live build's Assistant switch (OOT_ASSIST_LIVE, OOT_ASSIST_URL, OOT_ASSIST_CONFIRM) is set
//     by an init script, and the worker's address is routed to the real worker code in stub mode on localhost
//     (assist-sender.mjs: the rules quick-fill, no AI model);
//   - the words are typed into the bar (a phone's speech recognition can't be filmed here);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { startAssistSender } from './assist-sender.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, homeMenuItem } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clearTapRing } from './tutorial-kit.mjs';
import { lessonBand, D , BOOKED_IN_LESSONS } from './lesson-band.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { inView, glide } from './tutorial-holddim.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, worker;
const J = journeys(() => server);
const L = lesson('assistant', { v2: true });
const N = BOOKED_IN_LESSONS['assistant'], DAY = D(N).day, YMD = D(N).ymd;   // a Saturday with nothing on the band's calendar (lesson-band BOOKED_IN_LESSONS)
const LIVE_ASSIST = 'https://oot-assist-live.lessons.workers.dev';
const ASSIST_CFG = `window.OOT_ASSIST_LIVE = true; window.OOT_ASSIST_URL = ${JSON.stringify(LIVE_ASSIST)}; window.OOT_ASSIST_CONFIRM = true;`;
const WORDS = 'Gig at the Lantern Room, Saturday December 26, load-in 6, start at 8';
const NAME = 'Winter Ball';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  worker = await startAssistSender({ origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (worker) await worker.close();
  if (testEnv) await testEnv.cleanup();
});
// SHORTCUT (named above): the live worker's address answered by the stub worker on localhost.
async function assistRoute(ctx) {
  await ctx.route(LIVE_ASSIST + '/**', async (r) => {
    const resp = await r.fetch({ url: r.request().url().replace(LIVE_ASSIST, worker.url) });
    await r.fulfill({ response: resp });
  });
}

test('TUT-ASSIST Ask the Assistant: Pat types a booked gig, the New gig form fills itself, Pat names it and adds it; Sam sees it on the Calendar', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTAS-pat', [], L.INIT + '\n' + ASSIST_CFG, L.VCTX);
  await assistRoute(pat.ctx);
  await rollCamera(pat);
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTAS-sam', [], L.INIT + '\n' + ASSIST_CFG, L.VCTX);
  await assistRoute(sam.ctx);
  await rollCamera(sam);
  const sp = sam.page;
  const { bands } = await lessonBand(J, testEnv, { pat, sam });
  const B = bands.harbor;
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // every lesson starts on Home, with the band's logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone
  const onDay = async () => Object.values(await listDocs(testEnv, `bands/${B}/events`)).filter((e) => e && e.date === YMD);
  assert.equal((await onDay()).length, 0, 'nothing on Dec 26 before the lesson');

  // ── Pat asks the Assistant. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // the opening line: no ring
  await P.settle(pat);
  R.say(pat, 'dots');
  const asItem = await homeMenuItem(p, 'Assistant');
  if (RECORD) R.afterNextTap(async () => { await asItem.waitFor({ state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(300); });
  await P.quick(pat, p.locator('#home-menu-btn'));
  await asItem.waitFor({ state: 'visible' });
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  R.say(pat, 'open');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find'); await clearTapRing(p); await p.waitForTimeout(500); });
  await P.tap(pat, asItem, 'Assistant', asItem.getByText('Assistant', { exact: true }).first());
  await p.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find');
  const bar = p.locator('#oot-assist .as-find'), mic = p.locator('#oot-assist .as-mic');
  assert.equal(await bar.getAttribute('placeholder'), 'What do you want to do?');
  assert.equal(flat(await p.innerText('#oot-assist .as-mic-hint')), 'Tap the mic and say it, or type it.');
  R.say(pat, 'bar');   // the screen's own words: the mic, then the bar, each ringed as it's named
  // Request 480 (T3): the mic is ringed from the line's first word until "or type it", then the bar.
  await RR.along(pat, 'bar', [[mic, 'Tap'], [bar, 'or type it']]);
  // No ring while typing (overview take-2 review: a ring on the bar stayed behind when the sheet shrank).
  R.say(pat, 'type');
  // Timing review (request 480, 15.7 s): the bar's ring stayed lit where the bar was once the sheet shrank. It's taken
  // away before the typing starts.
  await R.unspot(pat);
  await R.type(pat, bar, WORDS, 28);   // SHORTCUT: typed, not spoken
  await p.waitForSelector('#oot-assist .as-results .as-best', { timeout: 10000 });
  await R.untilWords(0.2);
  const best = p.locator('#oot-assist .as-best');
  // TRUTH: the best match is a New gig at the Lantern Room on Sat Dec 26, with the times it heard.
  assert.match(flat(await best.innerText()), new RegExp('^New gig · Lantern Room · Sat Dec ' + DAY + ' Puts it on the Calendar and alerts the band\\.'));
  assert.match(flat(await best.innerText()), /Load-in 6:00 PM/);
  assert.match(flat(await best.innerText()), /Start 8:00 PM/);
  R.say(pat, 'best');
  await R.show(pat, best);
  await R.settle();
  const others = p.locator('#oot-assist .as-results button.as-rcard');
  assert.ok(await others.count() >= 1, 'Or did you mean lists another form');
  // Request 480 (T3): "pick one of these" rings every other form listed, together, not only the first.
  const otherList = await others.all();
  R.say(pat, 'others');
  await RR.along(pat, 'others', [[otherList, 'one of these']]);
  await R.settle();
  R.say(pat, 'opengig');
  const conf = p.locator('#oot-assist .as-confirm');
  if (RECORD) R.afterNextTap(async () => { await conf.waitFor({ state: 'visible', timeout: 15000 }); await clearTapRing(p); await p.waitForTimeout(400); });
  await P.tap(pat, p.locator('#oot-assist .as-open'), 'Open New gig');
  await conf.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await conf.innerText()), new RegExp('^Here’s what I understood New gig Sat Dec ' + DAY + ' Lantern Room Load-in 6:00 PM Start 8:00 PM'));
  R.say(pat, 'check');
  await R.show(pat, conf.locator('.as-card-items'));
  await R.settle();
  const notQuite = conf.locator('.as-notquite');
  assert.equal(flat(await notQuite.innerText()), 'Not quite: change type');
  R.say(pat, 'notquite');
  await RR.along(pat, 'notquite', [[notQuite, 'Not quite']]);
  R.say(pat, 'openform');
  const note = p.locator('#gig-detail-modal.on #gd-body .oot-af-note').first();
  if (RECORD) R.afterNextTap(async () => { await note.waitFor({ state: 'visible', timeout: 15000 }); await clearTapRing(p); await p.waitForTimeout(400); });
  await P.tap(pat, conf.locator('.as-open-form'), 'Open the form');
  await note.waitFor({ state: 'visible', timeout: 15000 });
  // ASSIST-FIELDS-C/C2: one line, no links, and the empty fields gold.
  assert.equal(flat(await note.innerText()), 'Tap any field to edit.');
  assert.equal(await p.inputValue('#gd-venue'), 'Lantern Room');
  R.say(pat, 'form');
  // Timing review polish (42.1 s): the filled-in fields are ringed first ("is filled in"), then the note ("Tap any").
  const filled = [];
  for (const id of ['gd-date', 'gd-venue', 'gd-loadin', 'gd-settime']) { const f = p.locator('#gig-detail-modal.on #' + id); if (await f.isVisible().catch(() => false) && await f.inputValue().catch(() => '')) filled.push(f); }
  assert.ok(filled.length >= 2, 'the Assistant filled in fields on screen');
  const shownFilled = [];
  for (const f of filled) if (await inView(f)) shownFilled.push(f);
  await RR.along(pat, 'form', [[shownFilled.length ? shownFilled : filled, 'is filled in'], [note, 'Tap any']]);
  await R.settle();
  const street = p.locator('#gd-street');
  assert.equal(await street.getAttribute('placeholder'), '+ Add street address');
  if (RECORD) await glide(p, street, { margin: 120, ms: 700 });
  R.say(pat, 'gold');
  // Timing review polish (47.2 s): City is gold too; both are ringed.
  const city = p.locator('#gig-detail-modal.on #gd-city');
  await RR.along(pat, 'gold', [[(await city.isVisible().catch(() => false)) ? [street, city] : [street], 'gold fields']]);
  await R.settle();
  // Tap any field to edit: the gig's name (the Assistant used the venue) becomes the band's own name for the night.
  const name = p.locator('#gd-name');
  await name.waitFor({ state: 'attached' });
  assert.equal(await name.inputValue(), 'Lantern Room');
  if (RECORD) await glide(p, name, { margin: 160, ms: 700 });
  else await name.scrollIntoViewIfNeeded();
  // Takes 1–2 review (TS-QUIET 5.2 s, then 3.9 s after "name"): the tap's hold and the typing came after one long line.
  // Now the tap has its line and the typing its own, said while the name is typed.
  R.say(pat, 'name');
  await RR.untilWord(pat, 'name', ' tap Gig name');
  await P.quick(pat, name);
  await name.fill('');
  R.say(pat, 'nametype');
  // Timing review polish (58.7 s): the name is ringed while it's typed and held ringed 1.5 s after.
  if (RECORD) await R.spot(pat, name);
  await R.type(pat, name, NAME, 90);   // SHORTCUT: typed by the test
  await R.until(1, 0);
  if (RECORD) { await p.waitForTimeout(1500); await R.unspot(pat); }
  const addBtn = p.locator('#gig-detail-modal #gd-body button.oot-add-gig-save');
  R.say(pat, 'add');
  if (RECORD) await glide(p, addBtn, { margin: 16, ms: 800 });
  if (RECORD) R.afterNextTap(async () => { await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 }); await clearTapRing(p); await p.waitForTimeout(1500); });   // polish (64 s): Pat's Calendar holds 1.5 s
  await P.tap(pat, addBtn, 'Add gig');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  // TRUTH: one gig on Dec 26, named Winter Ball, at the Lantern Room, load-in 6:00 PM, set 8:00 PM.
  let gigs = [];
  for (let k = 0; k < 20 && !gigs.length; k++) { gigs = (await onDay()).filter((e) => e.type === 'gig'); if (!gigs.length) await p.waitForTimeout(250); }
  assert.equal(gigs.length, 1, 'the gig is on the band\'s Calendar');
  console.log('[TUT-ASSIST gig]', JSON.stringify(gigs[0]).slice(0, 400));
  const cell = (pg) => pg.locator('#sc-cal .dc', { has: pg.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first();
  // Request 480 take 1: 4.1 s without words across the change to Sam's phone. Pat's Calendar is seen in the tap's own
  // 0.9 s after-hold (no extra settle), and Sam's phone is held 1.0 s before its line.
  R.seg.end(g, pat);

  // ── Sam's phone: the Calendar. The new gig's banner (5 s) has gone before Sam's part is filmed. ──
  await sp.locator('#app-banner').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1000);
  R.say(sam, 'sam');
  await P.tap(sam, '#tb-cal', 'Calendar');
  await sp.waitForSelector('#sc-cal .dc');
  if (await sp.locator('#cal-drawer').isVisible()) await J.closeOverlays(sp);
  R.say(sam, 'sam2');
  await RR.along(sam, 'sam2', [[cell(sp), 'Saturday, December 26']]);
  R.say(sam, 'sam3');
  const card = sp.locator('#cal-drawer .cal-event-detail-card', { hasText: NAME }).first();
  if (RECORD) R.afterNextTap(async () => { await card.waitFor({ state: 'visible', timeout: 10000 }); await clearTapRing(sp); await sp.waitForTimeout(600); });
  await P.quick(sam, cell(sp));
  await card.waitFor({ state: 'visible', timeout: 10000 });
  console.log('[TUT-ASSIST card]', flat(await card.innerText()));
  assert.match(flat(await card.innerText()), /Lantern Room/);
  assert.match(flat(await card.innerText()), /6:00 PM/);
  assert.match(flat(await card.innerText()), /Load-in 6:00 PM · Show 8:00 PM Lantern Room/);
  R.say(sam, 'sam4');
  await R.show(sam, card);
  await R.settle();
  // Timing review polish (85.4 s): the day's details close (the X, no line of its own), and the 26th is ringed.
  const dx = sp.locator('#cal-drawer .cal-drawer-head button.oot-close');
  if (await dx.isVisible().catch(() => false)) { await R.closeTap(sam, dx); await sp.locator('#cal-drawer').waitFor({ state: 'hidden', timeout: 8000 }); if (RECORD) await sp.waitForTimeout(500); }
  await R.closing(sam, 'last', cell(sp));   // ends on the result
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-ASSIST taps]', JSON.stringify(P.taps()));
  assert.ok(worker.got.length >= 1, 'the Assistant asked the (stub) worker');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(sam, vs, closedAt, { marked: true });
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-ASSIST cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
