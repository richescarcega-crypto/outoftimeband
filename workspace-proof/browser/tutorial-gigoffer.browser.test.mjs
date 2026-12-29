// Browser story TUT-OFFER (Dec 24, the coordinator's lesson list; TUTORIALS-REORG queue P2-1): "Send a gig offer, then
// book it", in template 2, paced by tutorial-paced.mjs. GIG-OFFER is live. Pat (the bandleader): Calendar → Sat Dec 12 → Gig offer (any active bandmate may send one since GIG-OFFER-ANY-MEMBER, Dec 25, said so; Book it stays with owners and admins) →
// Willow Creek Barn, 9 Mill Lane, load-in 6:00 PM, set 7:30 PM, a fee for leaders only → Post to the band ("Gig offer
// sent to 4 bandmates…") → the offer's own sheet (who has answered) → X. Sam: Home ("Gig offer — are you in?") → In
// ("Answer sent: In. It isn't booked until Pat books it."). Pat: Home → the offer → Book it → New gig, filled in from
// the offer → Add gig ("Booked. The gig offer is closed; the band has the new gig."). Wording from
// js/oot-gig-offer-ui.js; steps as gigoffer.browser.test.mjs GO1.
//
// Shortcuts a bandleader can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the band's history is written straight to the emulator database with admin access
//     (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - the times and the fee are typed with fill() (the phone's time picker isn't filmed);
//   - Eli's and Dana's In answers are written to the offer with admin access, off camera (request 480, R5);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, toastsGone, trimNextTap, imagesReady } from './tutorial-kit.mjs';
import { lessonBand, VENUES, D , BOOKED_IN_LESSONS } from './lesson-band.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { glide } from './tutorial-holddim.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { saveToast, toastTap, homeHasArt } from './tutorial-recut.mjs';
import { typeInLine } from './tutorial-calfind.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('gig-offer', { v2: true });
const N = BOOKED_IN_LESSONS['gig-offer'], DAY = D(N).day, YMD = D(N).ymd;   // a Saturday with nothing on the band's calendar (lesson-band BOOKED_IN_LESSONS)
const V = VENUES.barn;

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

test('TUT-OFFER Send a gig offer, then book it: Pat sends it, Sam answers In, Pat books it', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTOFF-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTOFF-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);
  const sp = sam.page;
  const { bands, uid } = await lessonBand(J, testEnv, { pat, sam });
  const B = bands.harbor;
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // every lesson starts on Home, with the band's logo and photo
  const cell = p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first();
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone
  const before0 = Object.values(await listDocs(testEnv, `bands/${B}/events`)).filter((e) => e && e.date === YMD).length;
  assert.equal(before0, 0, 'nothing on the offered day before the lesson');

  // ── Pat sends the offer. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // the opening line: no ring
  await P.settle(pat);
  R.say(pat, 'cal');
  { const h = { g }; trimNextTap(R, pat, h, async () => { await p.waitForSelector('#sc-cal.on .dc'); await imagesReady(p); await p.waitForTimeout(150); });
    await P.tap(pat, '#tb-cal', 'Calendar'); g = h.g; }
  await p.waitForSelector('#sc-cal .dc');
  if (await p.locator('#cal-drawer').isVisible()) await J.closeOverlays(p);
  R.say(pat, 'day');
  // The day is ringed from the line's start by its own tap (a ring of its own first left the tap 1.8 s after the words).
  // Take-70 (Dec 25): the paced tap's 2 s hold on the new screen made 3.6 s without words before "Tap Gig offer"; the
  // day was already ringed through its line, so a plain press, and the next line starts as the sheet opens.
  // Take 1 (Dec 27, audio check): 4.0 s without words after this press (its 2 s hold, then the sheet); the next line
  // starts 0.3 s after the sheet is up.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#evm.on'); await p.waitForTimeout(300); });
  await R.quick(pat, cell);
  // Take-71/72: the line's voice waited for its tap's ring (after the sheet had settled), 3.6 s without words. It now
  // starts as the sheet opens (commit): its first half ("Anyone in the band can send a gig offer.") doesn't need the
  // sheet, and the press still lands on its last words.
  R.say(pat, 'offer');
  R.commit();
  await p.waitForSelector('#evm.on');
  const offerBtn = p.locator('#evm button[data-type="gigoffer"]');
  assert.match(flat(await offerBtn.innerText()), /^(?:\? )?Gig offer A venue offered this date: ask the band first$/);
  // Request 480 (R5, 0:14–0:18: 4.1 s without words): the next line starts as soon as the form is up.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#reh-sheet .gof-form'); await p.waitForTimeout(500); });
  await P.tap(pat, offerBtn, 'Gig offer', offerBtn.locator('xpath=.//*[normalize-space(text())="Gig offer"]'));
  await p.waitForSelector('#reh-sheet .gof-form');
  const box = p.locator('#reh-sheet .reh-sheet-box');
  assert.equal(await p.inputValue('#reh-sheet .gof-date'), YMD, 'the day tapped is the date');
  R.say(pat, 'date');
  await RR.along(pat, 'date', [[[p.locator('#reh-sheet .gof-date-row').first().locator('xpath=preceding-sibling::*[1]'), p.locator('#reh-sheet .gof-date').first()], 'The date']]);
  R.say(pat, 'venue');
  // Request 480 (R5, 0:26): the venue and street boxes are ringed together while they're typed.
  // Take 1 (Dec 27): the common parent was the whole form; the ring is drawn round the two boxes and their labels only.
  if (RECORD) {
    const [a, b] = [await p.locator('#reh-sheet .gof-f-venue').boundingBox(), await p.locator('#reh-sheet .gof-f-street').boundingBox()];
    const top = a.y - 22, x = Math.min(a.x, b.x);
    await p.evaluate((r) => window.__spot(r), { x, y: top, width: Math.max(a.x + a.width, b.x + b.width) - x, height: b.y + b.height - top });
  }
  await typeInLine(R, L, pat, '#reh-sheet .gof-f-venue', V.venue, 0.5);
  await typeInLine(R, L, pat, '#reh-sheet .gof-f-street', V.street, 1);
  if (RECORD) { await R.until(1, 0); await R.unspot(pat); }
  await P.settle(pat);
  R.say(pat, 'times');
  if (RECORD) await glide(p, p.locator('#reh-sheet .gof-f-settime'), { margin: 24, ms: 600 });
  await RR.along(pat, 'times', [[p.locator('#reh-sheet .gof-f-loadin'), 'load-in', async () => p.fill('#reh-sheet .gof-f-loadin', '18:00')], [p.locator('#reh-sheet .gof-f-settime'), 'set time', async () => p.fill('#reh-sheet .gof-f-settime', '19:30'), 0.1]]);
  const sent0 = JSON.stringify(await listDocs(testEnv, `bands/${B}/gigOffers`));
  R.say(pat, 'fee');
  if (RECORD) await p.evaluate(() => window.__spot(null, true));   // at once: nothing scrolls under a ring
  if (RECORD) await glide(p, p.locator('#reh-sheet .gof-send'), { margin: 16, ms: 600 });
  const feeIn = p.locator('#reh-sheet .gof-f-fee');
  // Word check (Dec 28): the fee is typed as it's said, under its ring.
  if (RECORD) await R.spot(pat, feeIn);
  await RR.untilWord(pat, 'fee', ' $450');
  await R.type(pat, feeIn, '450', 90);
  await R.until(1, 0.3);
  if (RECORD) await R.unspot(pat);
  assert.equal(await feeIn.inputValue(), '450');
  assert.equal(JSON.stringify(await listDocs(testEnv, `bands/${B}/gigOffers`)), sent0, 'nothing sent before Post to the band');
  R.say(pat, 'send');
  // TOAST LINE: said while it is up, ringed, checked still up at the line's end.
  { const h = { g }; await saveToast(R, P, pat, h, p.locator('#reh-sheet .gof-send'), 'Post to the band', 'sent', /^Gig offer sent to 4 bandmates\. Each answers In, Maybe or Out on their phone\.$/, () => !!document.querySelector('#reh-sheet .gof-status .gof-card')); g = h.g; }
  await p.waitForSelector('#reh-sheet .gof-status .gof-card');
  const offers = await listDocs(testEnv, `bands/${B}/gigOffers`);
  const [OID, O] = Object.entries(offers)[0];
  assert.deepEqual(O.dates, [YMD]);
  assert.equal(O.venue, V.venue); assert.equal(O.loadin, '6:00 PM'); assert.equal(O.settime, '7:30 PM');
  // Its fields and words only: random ids and clock times can hold "450" or "fee" by chance (see gigoffer GO1).
  assert.deepEqual(['fee', 'terms', 'cents', 'pay', 'price'].filter((k) => k in O), [], 'no money field on the offer bandmates read');
  const words = JSON.stringify([O.title, O.venue, O.street, O.city, O.loadin, O.sc, O.settime, O.notes, O.options, O.dates, O.answerBy, O.date, O.status, O.reminderState]);
  assert.ok(!/450|fee|terms|\$/i.test(words), 'no money on the offer bandmates read: ' + words);
  const status0 = flat(await box.innerText());
  assert.match(status0, /1 of 5 answered/);
  assert.match(status0, /Still to answer: Dana Reyes, Eli Brooks, Jo Marsh, Sam Okafor/);
  R.say(pat, 'status');
  await RR.along(pat, 'status', [[p.locator('#reh-sheet .gof-status').first(), 'You already']]);
  R.say(pat, 'close');
  await P.quick(pat, p.locator('#reh-sheet button[aria-label="Close"]').first());
  await p.waitForFunction(() => { const o = document.getElementById('reh-sheet'); return !o || !o.offsetParent; }, null, { timeout: 10000 });
  R.seg.end(g, pat);

  // ── Sam answers In. ──
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForSelector('#home-gigoffer[data-mode="answer"]:not([hidden])', { timeout: 20000 });
  const samCard = flat(await sp.innerText('#home-gigoffer'));
  assert.match(samCard, /^Gig offer — are you in\?/);
  assert.match(samCard, new RegExp(V.venue + ' · Sat, Dec 12 · Set 7:30 PM'));
  assert.ok(!/\$|450/.test(flat(await sp.innerText('body'))), 'Sam never sees the fee');
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 900);
  R.say(sam, 'sam');
  await RR.along(sam, 'sam', [[sp.locator('#home-gigoffer'), 'Gig offer']]);
  R.say(sam, 'answers');
  await RR.along(sam, 'answers', [['in', 'In'], ['maybe', 'Maybe'], ['out', 'Out']].map(([a, w]) => [sp.locator(`#home-gigoffer .gof-ans[data-answer="${a}"]`), w]), 500);
  R.say(sam, 'in');
  // Take-68/69 (Dec 25): "Sam taps In." was on screen 1.4 s before the toast's line replaced it (template 2: 1.5 s at
  // least); the line now says why Sam taps In, which is also longer.
  // Timing review (Dec 29): the old card stayed 0.8 s under the note; the film cuts from the tap to Home without it.
  { const h = { g };
    await saveToast(R, P, sam, h, sp.locator('#home-gigoffer .gof-ans[data-answer="in"]'), 'In', 'ans', /^Answer sent: In\. It isn’t booked until Pat books it\.$/, () => { const e = document.getElementById('home-gigoffer'); return !e || !e.getClientRects().length || !/are you in/i.test(e.innerText); });
    g = h.g; }
  R.seg.end(g, sam);
  // Request 480 (R5, 1:28): "When enough are in" was said with 2 of 5 answered. Off camera, Eli and Dana answer In too
  // (SHORTCUT: their answers are written to the offer with admin access, in the shape the app writes, Pat's own answer
  // copied; on their phones it is the same In button Sam taps), so Pat books with 4 of 5 in and Jo still to answer.
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const ref = ctx.firestore().doc(`bands/${B}/gigOffers/${OID}`);
    const o = (await ref.get()).data(), mine = o.answers[uid.pat], now = Date.now();
    await ref.update({ [`answers.${uid.eli}`]: mine, [`answers.${uid.dana}`]: mine, [`answeredAt.${uid.eli}`]: now - 120000, [`answeredAt.${uid.dana}`]: now - 60000 });
  });

  // ── Pat books it. ──
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForSelector('#home-gigoffer[data-mode="lead"]:not([hidden])', { timeout: 20000 });
  await p.waitForFunction(() => /4 of 5 answered/.test((document.getElementById('home-gigoffer') || {}).innerText || ''), null, { timeout: 20000 });
  if (RECORD) { await homeHasArt(p); await p.waitForTimeout(1200); }   // Home is drawn before the film comes back (Calendar showed for a second)
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 300);
  R.say(pat, 'pat');
  await RR.along(pat, 'pat', [[p.locator('#home-gigoffer'), 'offer card']]);
  R.say(pat, 'see');
  await P.quick(pat, p.locator('#home-gigoffer'));   // GOF-CARD-TAP: the card itself ("tap the card"); the See who's in row is gone
  await p.waitForSelector('#reh-sheet .gof-status .gof-card');
  const status1 = flat(await box.innerText());
  assert.match(status1, /4 of 5 answered/);
  assert.match(status1, /✓ In\s*Pat\s*Sam/);
  assert.match(status1, /Still to answer: Jo Marsh/);
  assert.match(status1, /Book it\s*Decline/);
  R.say(pat, 'who');
  await RR.along(pat, 'who', [[p.locator('#reh-sheet .gof-status').first(), 'Sam, Eli and Dana']]);
  // DELETE-CENTRED (Dec 26): Book it and a grey Decline are an equal pair; the row is named in full, in its order
  // (button rows, request 65), each ringed as it's said.
  R.say(pat, 'pair');
  await RR.along(pat, 'pair', [[p.locator('#reh-sheet .gof-book'), 'Book it'], [p.locator('#reh-sheet .gof-decline'), 'Decline']]);
  R.say(pat, 'book');
  // Request 480 (R5, 1:30): Book it raises a note over the form's title; it's said while it's up (a toast line), then
  // the form, once the note has gone.
  { const h = { g }; await saveToast(R, P, pat, h, p.locator('#reh-sheet .gof-book'), 'Book it', 'note', /^Check the details, then tap Add gig\./, () => !!document.querySelector('#gig-detail-modal.on #gd-venue')); g = h.g; }
  await p.waitForSelector('#gig-detail-modal.on #gd-venue');
  await p.waitForFunction(() => /From the gig offer/.test((document.querySelector('#gd-body .oot-af-note') || {}).innerText || ''), null, { timeout: 8000 });
  assert.equal(await p.inputValue('#gd-venue'), V.venue);
  assert.equal(await p.inputValue('#gd-street'), V.street);
  // Take 1 (Dec 27): waiting for the note to go left 4.1 s without words; the form's own note (ringed) sits clear of it.
  await Promise.race([toastsGone(p), p.waitForTimeout(700)]);
  R.say(pat, 'form');
  await RR.along(pat, 'form', [[p.locator('#gd-body .oot-af-note').first(), 'The form']]);
  assert.equal(Object.values(await listDocs(testEnv, `bands/${B}/events`)).filter((e) => e && e.date === YMD).length, 0, 'nothing booked before Add gig');
  R.say(pat, 'add');
  const addBtn = p.locator('#gig-detail-modal #gd-body button.oot-add-gig-save');
  if (RECORD) await p.evaluate(() => window.__spot(null, true));
  if (RECORD) await glide(p, addBtn, { margin: 16, ms: 600 });
  { const h = { g }; await saveToast(R, P, pat, h, addBtn, 'Add gig', 'booked', /^Booked\. The gig offer is closed; the band has the new gig\.$/, () => !document.querySelector('#gig-detail-modal.on') && !document.querySelector('#reh-sheet .gof-status')); g = h.g; }
  // Request 480 (R5): the booked gig is shown on the Calendar, its date ringed (Add gig closes the form).
  await p.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 });
  R.say(pat, 'oncal');
  { const h = { g }; trimNextTap(R, pat, h, () => p.waitForSelector('#sc-cal .dc', { state: 'visible' }));
    await P.tap(pat, '#tb-cal', 'Calendar'); g = h.g; }
  await p.waitForSelector('#sc-cal .dc');
  if (await p.locator('#cal-drawer').isVisible()) await J.closeOverlays(p);
  R.say(pat, 'ticket');
  await RR.along(pat, 'ticket', [[cell, 'December 12']], 0);   // off as the words end, before the Up next card
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-OFFER taps]', JSON.stringify(P.taps()));

  // What it left behind: one gig on the offered day from the offer, the offer booked, the fee kept for leaders.
  const gig = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e && e.date === YMD && e.type === 'gig');
  assert.ok(gig, 'the gig is on the calendar');
  const booked = (await listDocs(testEnv, `bands/${B}/gigOffers`))[OID];
  assert.equal(booked.status, 'booked'); assert.equal(booked.bookedEventId, gig[0]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(sam, vs, closedAt, { marked: true });
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-OFFER cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
