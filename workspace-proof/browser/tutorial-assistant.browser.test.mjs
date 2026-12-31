// Browser story TUT-ASSIST (Dec 26, ASSIST-LESSON-SCRIPT; the bandleader asked for a standalone "Ask the Assistant"
// lesson, filmed with the overview's Assistant section; refilmed Dec 30 as "Ask Riffley to fill in a form", request 545:
// the assistant is Riffley, with its logo and hello on its screen), in template 2, paced by tutorial-paced.mjs. Pat (the
// bandleader): Home ⋮ → Ask Riffley → types a gig the band just booked → Best match "New gig · Lantern Room · Sat Dec 26"
// (Or did you mean below it) → Open New gig → "Here's what I understood" (Not quite: change type) → Open the form →
// New gig, filled in ("Tap any field to edit.", the gold "+ Add …" fields) → Gig name changed to Winter Ball → Add gig.
// Sam: Calendar → Saturday, December 26 has the Winter Ball. Wording from js/oot-assist-ui.js; the live build's confirm
// card is on (OOT_ASSIST_CONFIRM), as production/build-live.mjs writes it.
// WHICH OPENING: the first on Pat's phone. Riffley's hello ("Hi, I'm Riffley, your GigLine AI Assistant…") shows on a phone's
// first two openings only (js/oot-assist-ui.js), so a member who has opened it twice sees the same screen without that line.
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
//   - Sam's phone is without signal from Pat's Add gig until Pat's next line is over (setOffline), so the banner comes a few
//     seconds after the gig is added; with signal it comes at once;
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { startAssistSender } from './assist-sender.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, homeMenuItem } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clearTapRing, trimNextTap, saveCut, imagesReady } from './tutorial-kit.mjs';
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
L.steadyTaps = true;   // STEADY-TAP (tutorial-action.mjs)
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

test('TUT-ASSIST Ask Riffley: Pat types a booked gig, the New gig form fills itself, Pat names it and adds it; Sam sees it on the Calendar', { timeout: 480000 }, async () => {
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
  let shotN = 0; const SHOTS = process.env.OOT_STAGE_SHOTS;   // plain run only: stills to look at
  const still = async (name, q = p) => { if (SHOTS && !RECORD) await q.screenshot({ path: `${SHOTS}/${String(++shotN).padStart(2, '0')}-${name}.png` }); };
  const onDay = async () => Object.values(await listDocs(testEnv, `bands/${B}/events`)).filter((e) => e && e.date === YMD);
  assert.equal((await onDay()).length, 0, 'nothing on Dec 26 before the lesson');

  // A line's second ring, drawn in one step (trial of Dec 30: the kit's own measuring put it 0.13 s after its word on a busy machine).
  const ringNow = (loc) => () => loc.evaluate((el) => window.__spot(window.__ringBox(el)));
  // ── Pat asks Riffley. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  // Timing review of 824dc46d (B3): 6 s of plain Home with nothing ringed before Riffley came up. One line now, its ring from the start.
  R.say(pat, 'dots');
  const asItem = await homeMenuItem(p, 'Ask Riffley');
  // Timing review (8.5 s): the menu opened with an empty header, its logo 0.1 s later; the film cuts to the drawn menu.
  { const h = { g }; trimNextTap(R, pat, h, async () => { await asItem.waitFor({ state: 'visible' }); await clearTapRing(p); await imagesReady(p); await p.waitForTimeout(250); });
    await P.quick(pat, p.locator('#home-menu-btn')); g = h.g; }
  await asItem.waitFor({ state: 'visible' });
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  await still('menu');
  R.say(pat, 'open');
  // Timing review of 824dc46d (B6): the logo came up 3 frames after the screen; the film cuts to the drawn screen.
  { const h = { g }; trimNextTap(R, pat, h, async () => { await p.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find'); await imagesReady(p); await clearTapRing(p); await p.waitForTimeout(400); });
    await P.tap(pat, asItem, 'Ask Riffley', asItem.getByText('Ask Riffley', { exact: true }).first()); g = h.g; }
  await p.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find');
  // TRUTH: the first opening, so Riffley's hello and logo are there ("the AI assistant that fills in forms for you").
  assert.equal(flat(await p.innerText('#oot-assist .as-hello')), 'Hi, I’m Riffley, your GigLine AI Assistant. Tell me what you need, and I’ll fill in the form.');
  // The locked logo (request 550, Dec 30), its small line drawn in it: the one that shows in dark, loaded, at its own size.
  assert.deepEqual(await p.locator('#oot-assist .as-logo img:visible').evaluateAll((l) => l.map((i) => [i.getAttribute('src'), i.complete && i.naturalWidth > 0, i.offsetWidth, i.offsetHeight])), [['brand/Riffley-dark.svg', true, 99, 40]]);
  await still('riffley');
  const bar = p.locator('#oot-assist .as-find'), mic = p.locator('#oot-assist .as-mic');
  assert.equal(await bar.getAttribute('placeholder'), 'What do you want to do?');
  assert.equal(flat(await p.innerText('#oot-assist .as-mic-hint')), 'Tap the mic and say it, or type it.');
  R.say(pat, 'bar');   // the bar, then the mic, each ringed as it's named
  await RR.along(pat, 'bar', [[ringNow(bar), 'Type what'], [ringNow(mic), 'tap the mic']], 0, true);
  // Truth review of 824dc46d (A1): in the app installed on an iPhone the gold mic only puts the cursor in the box (iosApp in
  // js/oot-assist-ui.js); the keyboard's own mic works on every iPhone.
  R.say(pat, 'iphone');
  await RR.along(pat, 'iphone', [[ringNow(bar), 'On an iPhone']]);
  // No ring while typing (overview take-2 review: a ring on the bar stayed behind when the sheet shrank).
  R.noResultRing('type', 'the words are being typed: the moving text is what to watch, and a ring would be left where the bar was');
  R.say(pat, 'type');
  // Timing review (request 480, 15.7 s): the bar's ring stayed lit where the bar was once the sheet shrank. It's taken
  // away before the typing starts.
  if (RECORD) await p.evaluate(() => window.__spot(null, true));   // at once: the kit's unspot leaves the ring up a moment, over a sheet that moves
  await R.type(pat, bar, WORDS, 28);   // SHORTCUT: typed, not spoken
  await p.waitForSelector('#oot-assist .as-results .as-best', { timeout: 10000 });
  await R.untilWords(0.2);
  const best = p.locator('#oot-assist .as-best');
  // TRUTH: the best match is a New gig at the Lantern Room on Sat Dec 26, with the times it heard.
  assert.match(flat(await best.innerText()), new RegExp('^New gig · Lantern Room · Sat Dec ' + DAY + ' Puts it on the Calendar and alerts the band\\.'));
  assert.match(flat(await best.innerText()), /Load-in 6:00 PM/);
  assert.match(flat(await best.innerText()), /Start 8:00 PM/);
  await still('best');
  R.say(pat, 'best');
  await RR.along(pat, 'best', [[best, 'Riffley']], 0, true);   // the ring stays from line to line: no blink between them
  R.say(pat, 'who');
  await RR.along(pat, 'who', [[best, 'Only owners']], 0, true);
  const others = p.locator('#oot-assist .as-results button.as-rcard');
  assert.ok(await others.count() >= 1, 'Or did you mean lists another form');
  // Request 480 (T3): "pick one of these" rings every other form listed, together, not only the first.
  const otherList = await others.all();
  R.say(pat, 'others');
  await RR.along(pat, 'others', [[otherList, 'one of these']], 0, true);
  // Truth review of 824dc46d (B3): the film never said the words leave the phone (js/oot-legal.js says so in full).
  R.say(pat, 'ai');
  await RR.along(pat, 'ai', [[p.locator('#oot-assist .as-open'), 'For most forms']], 0, true);
  R.say(pat, 'opengig');
  const conf = p.locator('#oot-assist .as-confirm');
  // Timing review of 24610b20 (31.6 s): the button read "Preparing…" for a moment. The film cuts from the tap to the card.
  { const h = { g }; trimNextTap(R, pat, h, async () => { await conf.waitFor({ state: 'visible', timeout: 15000 }); await clearTapRing(p); await p.waitForTimeout(400); });
    await P.tap(pat, p.locator('#oot-assist .as-open'), 'Open New gig'); g = h.g; }
  await conf.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await conf.innerText()), new RegExp('^Here’s what I understood New gig Sat Dec ' + DAY + ' Lantern Room Load-in 6:00 PM Start 8:00 PM'));
  // From Home the page keeps its own words and "Open the form" (a form's own page says "Fill in the form"); follow-up questions are
  // off, as in the live app; and nothing cut off shows under the header (Dec 30: a sliver of a button did, 0:31 to 0:48 of cfdf905b).
  assert.equal(flat(await p.innerText('#oot-assist .as-howto')), 'Say it, type it or paste it, like you’d tell a bandmate.');
  assert.notEqual(await p.evaluate(() => window.OOT_RIFFLEY_TALK), true);
  await still('understood');
  R.say(pat, 'check');
  // Timing review of 24610b20: the ring starts at "Here’s what I understood" and ends at "Start 8:00 PM".
  if (RECORD) await conf.locator('.as-card-items').evaluate((el) => {
    const q = document.querySelector('#oot-assist .as-confirm .as-q').getBoundingClientRect(), r = el.getBoundingClientRect(), li = el.querySelector('li:last-child').getBoundingClientRect();
    el.setAttribute('data-tut-ring-pad', [Math.round(r.top - q.top), 0, Math.round(li.bottom - r.bottom), Math.max(0, Math.round(r.left - q.left))].join(',')); });
  await RR.along(pat, 'check', [[conf.locator('.as-card-items'), 'Riffley']], 0, true);
  const notQuite = conf.locator('.as-notquite');
  assert.equal(flat(await notQuite.innerText()), 'Not quite: change type');
  R.say(pat, 'notquite');
  await RR.along(pat, 'notquite', [[notQuite, 'Not quite']], 0, true);   // named and ringed, not tapped
  // Truth review of 24610b20: Not quite changes only the kind of form; a wrong date or time is changed in the form.
  const checkNote = conf.locator('.as-hint', { hasText: 'Check it, then tap Open the form.' });
  assert.equal(flat(await checkNote.innerText()), 'Check it, then tap Open the form. You can change anything there.');
  R.say(pat, 'detail');
  await RR.along(pat, 'detail', [[checkNote, 'If a detail']], 0, true);
  R.say(pat, 'openform');
  const note = p.locator('#gig-detail-modal.on #gd-body .oot-af-note').first();
  // Polish: the filled fields light up gold for 1.6 s as the form opens; the film cuts to the form once that has faded.
  { const h = { g }; trimNextTap(R, pat, h, async () => { await note.waitFor({ state: 'visible', timeout: 15000 }); await clearTapRing(p); await p.waitForTimeout(1700); });
    await P.tap(pat, conf.locator('.as-open-form'), 'Open the form'); g = h.g; }
  await note.waitFor({ state: 'visible', timeout: 15000 });
  // ASSIST-FIELDS-C/C2: one line, no links, and the empty fields gold.
  assert.equal(flat(await note.locator('.oot-af-from').innerText()), 'Tap any field to edit.');
  assert.equal(await p.inputValue('#gd-venue'), 'Lantern Room');
  await still('form');
  // Timing review of 824dc46d (B4): "The form is filled in" had one field lit and the rest dimmed. The whole form is left lit.
  R.noResultRing('form', 'the whole filled-in form is what the line is about: no one part is ringed, and nothing is dimmed');
  const filled = [];
  for (const id of ['gd-date', 'gd-venue', 'gd-loadin', 'gd-settime']) { const f = p.locator('#gig-detail-modal.on #' + id); if (await f.isVisible().catch(() => false) && await f.inputValue().catch(() => '')) filled.push(f); }
  assert.ok(filled.length >= 2, 'Riffley filled in fields on screen');
  R.say(pat, 'form');
  await R.settle();
  const street = p.locator('#gd-street');
  assert.equal(await street.getAttribute('placeholder'), '+ Add street address');
  if (RECORD) await glide(p, street, { margin: 120, ms: 700 });
  R.say(pat, 'gold');
  // Timing review polish (47.2 s): City is gold too; both are ringed.
  const city = p.locator('#gig-detail-modal.on #gd-city');
  await RR.along(pat, 'gold', [[(await city.isVisible().catch(() => false)) ? [street, city] : [street], 'gold fields']]);
  await R.settle();
  // Tap any field to edit: the gig's name (Riffley used the venue) becomes the band's own name for the night.
  const name = p.locator('#gd-name');
  await name.waitFor({ state: 'attached' });
  assert.equal(await name.inputValue(), 'Lantern Room');
  if (RECORD) await glide(p, name, { margin: 160, ms: 700 });
  else await name.scrollIntoViewIfNeeded();
  // Takes 1–2 review (TS-QUIET 5.2 s, then 3.9 s after "name"): the tap's hold and the typing came after one long line.
  // Now the tap has its line and the typing its own, said while the name is typed.
  R.say(pat, 'name');
  await P.quick(pat, name);
  await name.selectText();   // typed over, as a person would (emptied first, "Required" came up and moved the field under its ring)
  R.say(pat, 'nametype');
  // Timing review polish (58.7 s): the name is ringed while it's typed and held ringed 1.5 s after.
  if (RECORD) await R.spot(pat, name);
  await R.type(pat, name, NAME, 90);   // SHORTCUT: typed by the test
  await R.until(1, 0);
  if (RECORD) { await p.waitForTimeout(1000); await p.evaluate(() => window.__spot(null, true)); }
  const addBtn = p.locator('#gig-detail-modal #gd-body button.oot-add-gig-save');
  // Sam's phone rolls from here, so its start marker is long gone when the alert comes in; its part of the film starts
  // at the alert (set below).
  const samSeg = R.seg.start(sam, 'sam');
  await still('named');
  // SAM-SIGNAL (named above; trial of Dec 31): Sam's banner is up 5 s from when the news comes, and "The gig is added." comes
  // first. Sam's phone has no signal while Pat saves and gets it back once Pat's line is over, so the banner has its whole line.
  await sam.ctx.setOffline(true);
  R.say(pat, 'add');
  if (RECORD) { await glide(p, addBtn, { margin: 16, ms: 800 }); await p.waitForTimeout(250); }   // stopped before its ring comes up (trial of Dec 30: 0.1 s too close)
  // TAKE-QA S and polish (64 s): the film cuts from the tap to Pat's screen once the gig is added, and holds it 1.5 s.
  { const h = { g }; saveCut(R, pat, h, () => !document.querySelector('#gig-detail-modal.on'), null, async () => { await clearTapRing(p); });
    await P.tap(pat, addBtn, 'Add gig'); g = h.g; }
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  // Timing review of 824dc46d (B1): the app's own note was up 0.9 s, unsaid. It's said and ringed now; short, as Sam's banner is
  // already up (5 s) and has its line next.
  const toast = p.locator('#app-toast');
  await p.waitForFunction(() => { const e = document.getElementById('app-toast'); return !!e && getComputedStyle(e).display !== 'none' && /^Gig added/.test(e.textContent.trim()); }, null, { timeout: 10000 });
  R.say(pat, 'added');
  if (RECORD) await R.spot(pat, toast);
  await R.until(1, 0.1);
  if (RECORD) assert.ok(await toast.isVisible(), 'the note is still up when its line ends');
  R.seg.end(g, pat);
  const cell = (pg) => pg.locator('#sc-cal .dc', { has: pg.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first();

  // ── Sam's phone: the alert (the app's own banner, up for 5 s from when the gig is added), then the Calendar. ──
  const banner = sp.locator('#app-banner');
  assert.equal(await banner.isVisible(), false, 'nothing has come to Sam\'s phone yet');
  const backAt = Date.now();
  await sam.ctx.setOffline(false);
  await banner.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await sp.innerText('#app-banner-title')), /New gig/);
  console.log('[TUT-ASSIST banner]', flat(await banner.innerText()), Date.now() - backAt, 'ms after the signal');
  assert.equal(await sp.locator('#oot-offline-note:visible').count(), 0, 'the no-signal note has gone');
  g = samSeg;
  if (RECORD) { g.s = R.at(sam) - 0.05; await sp.waitForTimeout(300); }
  R.say(sam, 'alert');
  // On the alert's own edge, 2 px in, in its own shape: outside it, the ring crossed Home's three dots (check A).
  if (RECORD) { await banner.evaluate((el) => { const st = document.createElement('style'); st.id = '__ringEdge'; st.textContent = `#__spot{border-radius:${Math.max(6, (parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12) - 2)}px!important}`; document.head.appendChild(st);
    window.__padWas = window.__ringPad; window.__ringPad = () => ({ l: -2, t: -2, r: -2, b: -2 }); });
  await R.spot(sam, banner); }
  await R.until(1, 0.1);
  if (RECORD) assert.ok(await banner.isVisible(), 'the alert is still up when its line ends');
  await sp.evaluate(() => { if (!window.__spot) return; window.__spot(null, true); const st = document.getElementById('__ringEdge'); if (st) { window.__ringPad = window.__padWas; st.remove(); } });
  R.say(sam, 'sam');
  { const h = { g }; trimNextTap(R, sam, h, async () => { await sp.waitForSelector('#sc-cal.on .dc'); await banner.waitFor({ state: 'hidden', timeout: 8000 }); await imagesReady(sp); await sp.waitForTimeout(150); });
    await P.tap(sam, '#tb-cal', 'Calendar'); g = h.g; }
  await sp.waitForSelector('#sc-cal .dc');
  // TRUTH: one gig on Dec 26, named Winter Ball, at the Lantern Room, load-in 6:00 PM, set 8:00 PM.
  let gigs = [];
  for (let k = 0; k < 20 && !gigs.length; k++) { gigs = (await onDay()).filter((e) => e.type === 'gig'); if (!gigs.length) await p.waitForTimeout(250); }
  assert.equal(gigs.length, 1, 'the gig is on the band\'s Calendar');
  console.log('[TUT-ASSIST gig]', JSON.stringify(gigs[0]).slice(0, 400));
  if (await sp.locator('#cal-drawer').isVisible()) await J.closeOverlays(sp);
  R.say(sam, 'sam2');
  await RR.along(sam, 'sam2', [[cell(sp), 'Saturday, December 26']]);
  R.say(sam, 'sam3');
  const card = sp.locator('#cal-drawer .cal-event-detail-card', { hasText: NAME }).first();
  // Polish: the 26th's tap mark played on over the sheet's X; the film cuts from the tap to the open sheet.
  { const h = { g }; trimNextTap(R, sam, h, async () => { await card.waitFor({ state: 'visible', timeout: 10000 }); await clearTapRing(sp); await sp.waitForTimeout(500); });
    await P.quick(sam, cell(sp)); g = h.g; }
  await card.waitFor({ state: 'visible', timeout: 10000 });
  console.log('[TUT-ASSIST card]', flat(await card.innerText()));
  assert.match(flat(await card.innerText()), /Lantern Room/);
  assert.match(flat(await card.innerText()), /6:00 PM/);
  assert.match(flat(await card.innerText()), /Load-in 6:00 PM · Show 8:00 PM Lantern Room/);
  R.say(sam, 'sam4');
  await R.show(sam, card);
  await R.settle();
  // The other way to Riffley, the one people meet most (request 549): the link at the top of a screen that adds something.
  // Shown on the event list, which a musician has too; the list is opened by Sam's own tap on the day's + Add event.
  const addEv = sp.locator('#cal-drawer button', { hasText: '+ Add event' }).first(), link = sp.locator('#evm.on .rl');
  // A finger doesn't rest on the glass after a tap. The recorder's pointer did, on the list's Personal row, and the app moves a row
  // 2 px to the right while a mouse is over it, so the film showed that row out of line (Dec 30). The pointer is put away.
  const rows = () => sp.locator('#evm.on button[data-type]').evaluateAll((l) => l.map((b) => [b.dataset.type, Math.round(b.getBoundingClientRect().left * 10) / 10]));
  let resting = null;
  R.say(sam, 'samadd');
  { const h = { g }; trimNextTap(R, sam, h, async () => { await link.waitFor({ state: 'visible', timeout: 10000 }); if (!RECORD) resting = await rows(); await sp.mouse.move(0, 0); await imagesReady(sp); await clearTapRing(sp); await sp.waitForTimeout(400); });
    await P.tap(sam, addEv, 'Add event'); g = h.g; }
  await link.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await link.innerText()), /^Auto-fill form/);
  assert.deepEqual(await link.locator('img:visible').evaluateAll((l) => l.map((i) => [i.getAttribute('src'), i.complete && i.naturalWidth > 0])), [['brand/Riffley-dark.svg', true]]);
  { const at = await rows(); if (resting) console.log('# [TUT-ASSIST rows] pointer resting', JSON.stringify(resting), 'pointer away', JSON.stringify(at));
    assert.equal(new Set(at.map((x) => x[1])).size, 1, 'every row of the list starts at the same place'); }
  await still('link', sp);
  R.say(sam, 'link');
  await RR.along(sam, 'link', [[link, 'When you add']], 0, true);
  // Timing review of 824dc46d (B5, B2): "It opens Riffley" was never seen, and the ring blinked between the two lines.
  R.say(sam, 'linktap');
  { const h = { g }; trimNextTap(R, sam, h, async () => { await sp.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find'); await imagesReady(sp); await clearTapRing(sp); await sp.waitForTimeout(400); });
    await P.tap(sam, link, 'Auto-fill form'); g = h.g; }
  await sp.waitForSelector('#oot-assist .as-logo');
  await still('link-opens', sp);
  R.say(sam, 'last');
  await R.show(sam, sp.locator('#oot-assist .as-find'));   // ends on Riffley, ready
  await P.hold(sam, 1500);   // about 2 s after the last word (2.6 s was long)
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-ASSIST taps]', JSON.stringify(P.taps()));
  assert.ok(worker.got.length >= 1, 'Riffley asked the (stub) worker');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(sam, vs, closedAt, { marked: true });
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-ASSIST cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
