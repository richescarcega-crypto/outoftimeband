// Browser story TUT-G (VID-4a, recut TUT-RECUT 18): the lesson "Book a gig", on two phones, in template 2.
// Harbor Street Band has its five people, its logo and band photo, and Pat's, Sam's and Ed's profile photos.
// Pat: Home → Calendar → Saturday Dec 19 → Gig → name, venue, load-in, set time → Add gig. Sam: Home shows the next gig
// with its load-in. The video ends on Help's next lesson, "Change or cancel a gig" (TS1).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/book-gig/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Ed, Jo and
//     Dana join on phones that are closed straight after (harborStreet);
//   - the band's logo and photo, and the profile photos, are given to the app's pickers with setInputFiles, off camera;
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - footage only: the gold ring and dim, tap ripples (they go once the tap opens or closes a screen: the kit's
//     RING-STAYS-PUT, plus page.evaluate clears after the date tap and Add gig), a plain dim held from the Gig tap
//     until the New gig sheet is open (tutorial-holddim.mjs), badges in the cut.
// Dec 14 re-take: purpose-first opener, and "On this sheet, tap Gig." without reading out the event types.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, BAND, clearTapRing, FOOTAGE2 } from './tutorial-kit.mjs';
import { typeInLine } from './tutorial-calfind.mjs';   // request 88: typing ends inside its line
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { holdDim, holdDimPrep, holdDimProof } from './tutorial-holddim.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('book-gig', { v2: true });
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

test('TUT-G Book a gig: Pat adds a gig from Calendar, Sam\'s Home shows it with its load-in', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTG-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const sam = await J.phone('TUTG-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init: clockScript(CLOCK) });
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.openTab(p, 'home', '#home-menu-btn');
  // Rule 7: every Home on camera has the band's logo and photo.
  await artShows(p); await artShows(sp);
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat books the gig. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.settle();
  // REQUEST 228 (Rich, Dec 14): Book a gig is on Home only while no gig is booked; after that the button is the next
  // gig, and more gigs are booked from Calendar.
  R.say(pat, 'empty');
  const bookPill = p.locator('#oot-twin .oot-pill-gig.oot-pill-empty');
  assert.match(flat(await bookPill.innerText()), /^NO GIG YET .* \+ Book a gig$/);
  await R.tap(pat, bookPill, 'Book a gig', undefined, bookPill.locator('.op-s'));   // language review: the label is checked   // rule 18: the button the opening line names, ringed, then tapped
  await p.waitForSelector('#sc-cal.on .dc');
  await R.settle();
  R.say(pat, 'book');
  // Language pass (Dec 24): the Calendar tab is ringed as the line names it, then the ring moves to the date at "To set
  // the day" (the date was ringed from the line's start, under words about the Calendar tab).
  if (RECORD) await R.spot(pat, p.locator('#tb-cal'));
  await RR.untilWord(pat, 'book', ' To set the day');
  // No dead air (Rich, Dec 13): "Tap Gig…" starts about 1.9 s after the "What kind of event?" sheet is up.
  // The ripple of the date tap would sit over the sheet's Personal row (Dec 14 review): cleared as the sheet opens.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#evm.on'); await clearTapRing(p); await p.waitForTimeout(1900); });
  await R.quick(pat, p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first());
  await p.waitForSelector('#evm.on');
  // The five kinds are on the sheet (not read out: Dec 14 review, no option read-outs); the line says "On this sheet, tap Gig."
  const kindNames = (await p.locator('#evm.on button').evaluateAll((bs) => bs.filter((b) => b.offsetParent).map((b) => b.innerText.split('\n')[0].trim()))).filter((t) => /^(Gig|Rehearsal|Blackout|Custom|Personal)$/.test(t));
  assert.deepEqual(kindNames, ['Gig', 'Rehearsal', 'Blackout', 'Custom', 'Personal'], 'the kinds the line names, in order');
  R.say(pat, 'book2');
  const gigBtn = p.locator('#evm button', { hasText: 'Show, performance' }).first();
  assert.match(flat(await gigBtn.innerText()), /^gig show, performance, paid event$/i, 'the option reads Gig');
  // Silence gate (Dec 14 take: 3.6 s after "On this sheet, tap Gig."): the New gig sheet holds 1.2 s, then the next line.
  // Language pass (Dec 24, the stage-setlist take-21 pattern): the dim is held from the Gig tap, through the New gig
  // sheet's opening, until the next line rings the name box as it starts (no bright frame of the Calendar between the
  // two sheets, and no ring before its line); that line starts 0.3 s after the sheet has stopped.
  if (!RECORD) { await p.addScriptTag({ content: FOOTAGE2 }); await holdDimPrep(p, gigBtn); }
  await holdDim(p, '#gd-name', '#gig-detail-modal');
  if (RECORD) R.afterNextTap(async () => { await p.waitForFunction(() => window.__holdLog && window.__holdLog.sheetUp, null, { timeout: 15000 }); await p.waitForTimeout(300); });
  await R.quick(pat, gigBtn);
  if (!RECORD) await holdDimProof(p, '#gd-name', 'Gig', 'TUT-G');
  await p.waitForSelector('#gd-name');
  // GIG-TIME-HINT: every empty box's hint reads in full (its drawn width fits inside the box; measured with
  // page.evaluate, a check only), and the shorthand is the one line under the time boxes.
  const cut = await p.evaluate(() => [...document.querySelectorAll('#gig-detail-modal.on input[placeholder]')].filter((el) => el.placeholder && !el.value).map((el) => {
    const cs = getComputedStyle(el), ph = getComputedStyle(el, '::placeholder'), c = document.createElement('canvas').getContext('2d');
    c.font = [ph.fontStyle, ph.fontWeight, ph.fontSize, ph.fontFamily].join(' ');
    return { id: el.id, ph: el.placeholder, w: Math.ceil(c.measureText(el.placeholder).width), room: Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) };
  }).filter((h) => h.w > h.room));
  assert.deepEqual(cut, [], 'no hint in the New gig sheet is cut off');
  assert.deepEqual(await p.evaluate(() => ['gd-loadin', 'gd-sc', 'gd-settime'].map((id) => document.getElementById(id).placeholder)), ['e.g. 5:30 PM', 'e.g. 6:30 PM', 'e.g. 8:00 PM']);
  assert.equal(flat(await p.innerText('#gig-detail-modal.on .oot-time-tip')), 'Tip: type 530 for 5:30 PM, 530a for AM.');
  await R.settle();
  // Language pass (Dec 24, say it = show it): each box is ringed while it's typed in, inside its line (the rings came
  // only after the words), the venue from "then the venue"; the last one is held 0.9 s after the line. The line is
  // ~3 s, so both are typed at a readable pace before it ends (at 1.6 s they ran past it). Rich, Dec 13: what was typed, held and ringed.
  R.say(pat, 'details');
  if (RECORD) await R.spot(pat, p.locator('#gd-name'));
  await typeInLine(R, L, pat, '#gd-name', GIG, 0.5);
  await RR.untilWord(pat, 'details', ' then the venue');
  if (RECORD) await R.spot(pat, p.locator('#gd-venue'));
  await typeInLine(R, L, pat, '#gd-venue', 'Pier Street Hall');
  await R.until(1, 0); await P.hold(pat, 900); await R.unspot(pat);
  await R.settle();
  R.say(pat, 'times');
  if (RECORD) await R.spot(pat, p.locator('#gd-loadin'));
  await typeInLine(R, L, pat, '#gd-loadin', '6:00', 0.5); await p.locator('#gd-loadin').blur();
  await RR.untilWord(pat, 'times', ', set time');
  if (RECORD) await R.spot(pat, p.locator('#gd-settime'));
  await typeInLine(R, L, pat, '#gd-settime', '8:00'); await p.locator('#gd-settime').blur();
  assert.deepEqual([await p.inputValue('#gd-loadin'), await p.inputValue('#gd-settime')], ['6:00 PM', '8:00 PM']);
  await R.until(1, 0); await P.hold(pat, 900); await R.unspot(pat);
  await R.settle();
  R.say(pat, 'add');
  // No dead air (Dec 13 review: 3.2 s of still Calendar before the ticket line): the next line starts ~1.2 s after the sheet closes.
  // Add gig's ripple would stay as an empty ring over the Calendar once the sheet is gone (Dec 14 review): cleared as it closes.
  if (RECORD) R.afterNextTap(async () => { await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 }); await clearTapRing(p); await p.waitForTimeout(1200); });
  await R.tap(pat, '#gig-detail-modal #gd-body button.sb', 'Add gig');   // no toast: the new gig opens on its date (checked below)
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  // The Calendar key's gig mark, on the new gig's date (Rich, Dec 13: the key is explained in the next lesson).
  const day = p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first();
  await day.locator('[data-evt="gig"], .cal-evt-gig, svg').first().waitFor({ state: 'attached', timeout: 10000 });
  R.say(pat, 'mark');
  await R.showEach(pat, [day]);
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam's Home. ──
  const next = sp.locator('#oot-twin .oot-pill-gig', { hasText: GIG }).first();   // the whole Next gig card: name, date and load-in, ringed together
  await next.waitFor({ timeout: 15000 });
  await sp.waitForFunction(() => /Load-in 6:00 PM/.test(document.getElementById('sc-home').innerText), null, { timeout: 15000 });
  assert.match(flat(await sp.innerText('#sc-home')), new RegExp('NEXT GIG ' + GIG + ' Sat, Dec ' + DAY + ' · Load-in 6:00 PM'));
  await artShows(sp);
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'sees'); await R.until(1, 0.3);   // request 96: every bandmate gets it, then Sam's phone
  R.say(sam, 'sees2');
  await R.show(sam, next);
  await R.settle();
  R.say(sam, 'pillnow');
  await R.show(sam, next);
  await R.settle();
  R.say(sam, 'more');
  await R.show(sam, sp.locator('#tb-cal'));
  await R.settle();
  await R.closing(sam, 'next');   // language pass (Dec 24): no ring on the band photo, which the line doesn't name
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: one gig on Dec 19 with its times.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const gd = Object.values(await listDocs(testEnv, `bands/${B}/gigdetails`));
  assert.deepEqual(gd.map((x) => x.loadin), ['6:00 PM']);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-G cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
