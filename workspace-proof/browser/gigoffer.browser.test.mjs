// GIG-OFFER (request 426) browser story, on the emulator with the lesson band (lesson-band.mjs: Harbor Street Band,
// Pat the bandleader; Sam, Eli, Jo and Dana). A venue calls Pat with a date; Pat sends it to the band as a gig offer;
// each bandmate answers In, Maybe or Out on their own phone; Pat sees who's in and books it, and every phone has the gig.
//
//   GO1 Pat: Calendar → Jan 15 → Gig offer → the form (Elks Lodge, times, answer by, the offered fee) → Post to the band.
//       Sam (Home: "Gig offer — are you in?") taps In; Eli taps Out; Jo's Calendar shows the dashed "?" on Jan 15 (not
//       a gig) and the day's note. Jo doesn't answer: the next morning an automatic reminder reaches her phone, once.
//       Pat: Home → the card (GOF-CARD-TAP: its title or date line; the "See who's in" row is gone) → Book it → New gig,
//       filled in from the offer → Add gig: the offer closes (Booked) and Sam's, Eli's and Jo's phones show the booked
//       gig. Members never see the fee; the reminder isn't repeated. Sam's card opens the offer from its title line; his
//       In answers without opening anything.
//   GO2 The assistant path: "Gig offer" opens this form filled in, marked "From your message"; nothing is written before
//       Post to the band. Two dates; Sam gets "Answer for each date"; Pat declines (a question in the sheet with an optional
//       note); Pat's sheet says Declined at once and Sam's phone shows a banner; neither Home keeps the offer. Pat reaches
//       the offer from the card's › with the keyboard (Tab to it, Enter); Answer for each date opens the answer sheet,
//       not the offer.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the band's history is written straight to the emulator database with admin access (lesson-band.mjs
//     seedHistory, joinOrder); the invitation links are handed between phones by the test; Dana's phone is closed
//     after she joins; profile photos are skipped (noPhoto);
//   - the phones' clock is set by an init script: Thursday Dec 10, 6:20 PM in Chicago (as the lessons), and for "the
//     next morning" the test adds 15 hours through sessionStorage and reopens the app (an adjustable clock, not
//     something a phone does);
//   - "Home's New here?" banner is pre-dismissed (localStorage), as in the lessons;
//   - GO2 opens the assistant's result with OOT_ASSIST.open('gigOffer', …) through page.evaluate, standing in for the
//     Assistant box and its worker (assist-ai.browser.test.mjs AI1 covers the box and the worker on this same form);
//   - Firestore is read with rules off to check what was (and wasn't) written; never written by the test;
//   - the › check reads a computed style (read-only); the keyboard › is focused with Playwright's focus(), as Tab would;
//   - pictures: the light theme is switched with body.classList (OOT_GOF_SHOTS=dir, 412 px wide; default the samples
//     folder, OOT_GOF_SHOTS=0 for none).
//
// Run with: firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node --test browser/gigoffer.browser.test.mjs"

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { CTX2 } from './tutorial-kit.mjs';
import { lessonBand, CLOCK, CAST, D } from './lesson-band.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = process.env.OOT_GOF_SHOTS === '0' ? '' : (process.env.OOT_GOF_SHOTS || path.join(HERE, '../../docs/audit/2026-11-29-app-audit/samples/gig-offer'));
let testEnv, server, browser;
const J = journeys(() => server);
const JAN15 = D(36);   // Friday, Jan 15, 2027
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const ALL = ['pat', 'sam', 'eli', 'jo', 'dana'];
/** The app's toast whose words match re (its text). */
const toastSays = (page, re) => waitForToast(page, (t) => re.test(t.text || ''), 10000).then((t) => flat(t.text));

/** The lessons' clock (CLOCK), plus sessionStorage 'oot_test_shift' ms (named shortcut), set again on each load. */
const CLOCK_INIT = `(function () { var R = Date, shift = 0; try { shift = Number(sessionStorage.getItem('oot_test_shift') || 0); } catch (e) {}
  var off = R.parse(${JSON.stringify(CLOCK)}) - R.now() + shift;
  function D() { if (!(this instanceof D)) return new R(R.now() + off).toString(); var a = Array.prototype.slice.call(arguments); return a.length ? new (Function.prototype.bind.apply(R, [null].concat(a)))() : new R(R.now() + off); }
  D.prototype = R.prototype; D.now = function () { return R.now() + off; }; D.UTC = R.UTC; D.parse = R.parse; window.Date = D; })();
try { localStorage.setItem('oot_newhere_off', '1'); } catch (e) {}`;

async function shoot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => { document.body.classList.toggle('light', t === 'light'); const x = document.getElementById('app-toast'); if (x) x.style.display = 'none'; }, theme);   // pictures only
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + theme + '.jpg'), type: 'jpeg', quality: 82 });   // JPEG: a tenth of the PNG's size
  }
  await page.evaluate(() => { document.body.classList.remove('light'); const x = document.getElementById('app-toast'); if (x) x.style.display = ''; });
}
/** Every visible piece of text inside sel is 13 px or larger: the offenders. */
const smallText = (page, sel) => page.evaluate((s) => {
  const out = [];
  document.querySelectorAll(s).forEach((root) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.textContent.trim(), el = n.parentElement;
      if (!t || !el || !el.getClientRects().length) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 13) out.push(t.slice(0, 30) + ' ' + fs + 'px');
    }
  });
  return out;
}, sel);
/** Red (decline and danger) anywhere but the Decline and Delete buttons: the offenders. */
const redOutsideDecline = (page, sel) => page.evaluate((s) => {
  const out = [];
  document.querySelectorAll(s + ' *').forEach((el) => {
    if (!el.getClientRects().length || el.closest('.gof-decline') || el.closest('.gof-delete')) return;
    const cs = getComputedStyle(el);
    for (const c of [cs.color, cs.borderLeftColor, cs.backgroundColor]) {
      const m = c.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/); if (!m || (m[4] !== undefined && +m[4] < 0.2)) continue;
      const [r, g, b] = [+m[1], +m[2], +m[3]];
      if (r > 180 && g < 110 && b < 120) out.push((el.className || el.tagName) + ' ' + c);
    }
  });
  return out;
}, sel);
async function bandDocs(b, coll) { return listDocs(testEnv, 'bands/' + b + '/' + coll); }
async function waitFor(fn, what, ms = 15000) {
  const t0 = Date.now();
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out: ' + what); await new Promise((r) => setTimeout(r, 300)); }
}
/** GOF-CARD-TAP: Home's gig offer card shows the › (a button named "Open gig offer: …", drawn as ›) and no "See who's
 *  in" row. headline null: any. */
async function cardOpens(page, headline) {
  const go = page.locator('#home-gigoffer .gof-k .gof-go');
  assert.equal(await go.count(), 1, 'one › in the top line');
  const label = await go.getAttribute('aria-label');
  if (headline) assert.equal(label, 'Open gig offer: ' + headline); else assert.match(label, /^Open gig offer: /);
  assert.equal(await go.evaluate((e) => getComputedStyle(e, '::before').content), '"›"');   // read-only
  assert.doesNotMatch(flat(await page.innerText('#home-gigoffer')), /See who/);
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('home-gigoffer')).cursor), 'pointer');   // read-only
}
/** Calendar → the month → a day. An empty day opens "What kind of event?"; a day with events its drawer. */
async function tapDay(page, { months, day }) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
}
/** Opens the app again with the clock moved on (named shortcut). */
async function laterBy(page, ms, bandName) {
  await page.evaluate((x) => sessionStorage.setItem('oot_test_shift', String(x)), ms);
  await page.reload();
  await J.homeShows(page, bandName);
}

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

let S = null;   // the band and phones, shared by GO1 and GO2
test('GO1 Pat sends a gig offer for Jan 15 at the Elks Lodge; Sam answers In and Eli Out on their phones; Jo gets one reminder; Pat books it and every phone has the gig; no one but Pat sees the fee', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const ph = {};
  for (const k of ['pat', 'sam', 'eli', 'jo']) ph[k] = await J.phone('GO-' + k, [], CLOCK_INIT, CTX2);
  const { bands, uid } = await lessonBand(J, testEnv, ph, { trio: false, noPhoto: ALL });
  const B = bands.harbor, NAME = 'Harbor Street Band';
  S = { ph, B, uid, NAME };
  const p = ph.pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));

  // For the pictures: the rehearsal proposal form beside the offer form (Calendar ⋮ → Rehearsal proposals → + New proposal).
  await J.openTab(p, 'cal', '#calendar-hero');
  await p.click('#cal-viewbar .cal-more');
  const calMenu = await p.$$eval('#cal-more-menu [data-k]', (b) => b.map((x) => x.getAttribute('data-k')));
  assert.ok(calMenu.includes('gigoffers'), 'Calendar ⋮ has Gig offers for the bandleader: ' + calMenu);
  const newReh = p.locator('#cal-more-menu [data-k="proposals"]');
  if (await newReh.count()) {
    await newReh.first().click();
    await p.click('#proposals-list .r828-proposal-add-btn');   // CAL-MENU-ONE-ROW: + New proposal tops the list
    await p.waitForSelector('#reh-sheet .reh-sheet-box');
    await shoot(p, 'compare-rehearsal-proposal-form');
    await p.click('#reh-sheet [aria-label="Close"], #reh-sheet .reh-sheet-close').catch(async () => { await p.keyboard.press('Escape'); });
    await p.waitForSelector('#reh-sheet', { state: 'detached', timeout: 5000 }).catch(() => {});
    // CAL-MENU-ONE-ROW: the form opened from the proposals list, which stays open behind it; closed, as a person would.
    if (await p.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await p.click('#proposals-list .r828-proposal-close-btn');
  } else await p.keyboard.press('Escape');
  await J.closeOverlays(p);

  // ── Pat: Calendar → Jan 15 → Gig offer ──
  await tapDay(p, JAN15);
  await p.waitForSelector('#evm.on');
  const kinds = flat(await p.innerText('#evm'));
  assert.match(kinds, /Gig offer\s*A venue offered this date: ask the band first/);
  await p.locator('#evm button[data-type="gigoffer"]').click();
  await p.waitForSelector('#reh-sheet .gof-form');
  assert.equal(await p.inputValue('#reh-sheet .gof-date'), JAN15.ymd, 'the day tapped is the date');
  const data0 = JSON.stringify(await bandDocs(B, 'gigOffers'));
  await p.fill('#reh-sheet .gof-f-venue', 'Elks Lodge');
  await p.fill('#reh-sheet .gof-f-street', '210 Lodge Road');
  await p.fill('#reh-sheet .gof-f-city', 'Harbor City');
  await p.fill('#reh-sheet .gof-f-loadin', '18:30');
  await p.fill('#reh-sheet .gof-f-settime', '20:00');
  // "Answer by" carries the grey "optional" tag the Assistant's fields use (ASSIST-FIELDS-C), not "(optional)" in its words.
  assert.equal(await p.locator('#reh-sheet .oot-form-label:has(.gof-f-answerBy)').evaluate((l) => l.firstChild.textContent.trim()), 'Answer by');   // read-only probe
  assert.equal(flat(await p.locator('#reh-sheet .oot-form-label:has(.gof-f-answerBy) .oot-af-opt').innerText()), 'optional');
  await p.fill('#reh-sheet .gof-f-answerBy', D(23).ymd);   // Sat, Jan 2
  await p.fill('#reh-sheet .gof-f-fee', '600');
  await p.fill('#reh-sheet .gof-f-notes', 'Members’ winter dance. Two sets.');
  assert.deepEqual(await smallText(p, '#reh-sheet .reh-sheet-box'), [], 'no text under 13 px on the form');
  await shoot(p, 'offer-form');
  assert.equal(JSON.stringify(await bandDocs(B, 'gigOffers')), data0, 'nothing sent before Post to the band');
  await p.click('#reh-sheet .gof-send');
  const sentToast = await toastSays(p, /Gig offer sent/);
  assert.match(sentToast, /Gig offer sent to 4 bandmates/);
  const offers = await waitFor(async () => { const o = await bandDocs(B, 'gigOffers'); return Object.keys(o).length ? o : null; }, 'the offer');
  const [OID, O] = Object.entries(offers)[0];
  assert.deepEqual(O.dates, [JAN15.ymd]);
  assert.equal(O.venue, 'Elks Lodge'); assert.equal(O.settime, '8:00 PM'); assert.equal(O.loadin, '6:30 PM'); assert.equal(O.status, 'open');
  // No money on the offer bandmates read: only these fields, and no fee in any of its words. (Random ids and
  // clock times are left out of the word check: they can hold "600" or "fee" by chance, the likely cause of a Dec 27 failure.)
  const OFFER_FIELDS = ['id', 'title', 'venue', 'street', 'city', 'loadin', 'sc', 'settime', 'notes', 'options', 'dates', 'answerBy',
    'date', 'answers', 'answeredAt', 'expectedResponderIds', 'status', 'createdBy', 'createdAt', 'reminderState'];
  assert.deepEqual(Object.keys(O).filter((k) => !OFFER_FIELDS.includes(k)), [], 'no other field on the offer bandmates read');
  const words = JSON.stringify([O.title, O.venue, O.street, O.city, O.loadin, O.sc, O.settime, O.notes, O.options, O.dates, O.answerBy, O.date, O.status, O.reminderState]);
  assert.ok(!/600|fee|terms|\$/i.test(words), 'no money on the offer bandmates read: ' + words);
  const priv = await bandDocs(B, 'gigOfferPrivate');
  assert.equal(priv[OID].terms.cents, 60000, 'the fee is kept for leaders only');
  // The offer's own sheet opens: who's in, and Book it / Decline.
  await p.waitForSelector('#reh-sheet .gof-status .gof-card');
  await p.waitForSelector('#reh-sheet .gof-fee:not([hidden])');
  assert.match(flat(await p.innerText('#reh-sheet .gof-fee')), /Offered fee · leaders only: \$600/);
  const patSheet0 = flat(await p.innerText('#reh-sheet .reh-sheet-box'));
  console.log('[GO1 Pat after Send]', patSheet0);
  assert.match(patSheet0, /1 of 5 answered/);
  assert.match(patSheet0, /Still to answer: Dana Reyes, Eli Brooks, Jo Marsh, Sam Okafor/);
  assert.match(patSheet0, /Next automatic reminder: .* · Fri, Dec 11, 9:00 AM \(at most two each\)/, 'the first reminder waits for 9 AM, not 6:20 AM');
  await J.closeOverlays(p);

  // ── Sam: Home → "Gig offer — are you in?" → In ──
  const sp = ph.sam.page;
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForSelector('#home-gigoffer[data-mode="answer"]:not([hidden])', { timeout: 15000 });
  const samCard = flat(await sp.innerText('#home-gigoffer'));
  console.log('[GO1 Sam Home]', samCard);
  assert.match(samCard, /^Gig offer — are you in\?/);
  assert.match(samCard, /Elks Lodge · Fri, Jan 15 · Set 8:00 PM/);
  assert.match(samCard, /In Maybe Out$/);
  assert.ok(!/\$|600/.test(flat(await sp.innerText('body'))), 'Sam never sees the fee');
  assert.deepEqual(await smallText(sp, '#home-gigoffer'), [], 'no text under 13 px on Home');
  assert.deepEqual(await redOutsideDecline(sp, '#home-gigoffer'), [], 'no red on the member card');
  await shoot(sp, 'home-member-offer');
  // GOF-CARD-TAP: a › in the top line (a real button, named for screen readers); the title line opens the offer.
  await cardOpens(sp, 'Elks Lodge · Fri, Jan 15 · Set 8:00 PM · load-in 6:30 PM');
  await sp.tap('#home-gigoffer .gof-k > span:first-child');
  await sp.waitForSelector('#reh-sheet .gof-status .gof-card');
  assert.match(flat(await sp.innerText('#reh-sheet .reh-sheet-box')), /Elks Lodge.*Answer In, Maybe or Out/);
  await sp.tap('#reh-sheet button[aria-label="Close"]');
  await sp.waitForSelector('#reh-sheet', { state: 'detached', timeout: 5000 });
  await sp.click('#home-gigoffer .gof-ans[data-answer="in"]');
  const samToast = await toastSays(sp, /Answer sent/);
  assert.match(samToast, /Answer sent: In\. It isn’t booked until Pat books it\./);
  await sp.waitForSelector('#home-gigoffer[hidden]', { state: 'attached', timeout: 10000 });
  assert.equal(await sp.locator('#reh-sheet').count(), 0, 'In answers on the card and opens nothing');

  // ── Eli: Home → Out ──
  const ep = ph.eli.page;
  await J.openTab(ep, 'home', '#home-menu-btn');
  await ep.waitForSelector('#home-gigoffer[data-mode="answer"]:not([hidden])', { timeout: 15000 });
  await ep.click('#home-gigoffer .gof-ans[data-answer="out"]');
  await toastSays(ep, /Answer sent/);
  const answered = await waitFor(async () => { const o = (await bandDocs(B, 'gigOffers'))[OID]; return o.answers[uid.eli] ? o : null; }, 'Eli\'s answer');
  assert.deepEqual(answered.answers[uid.sam], { o1: 'in' });
  assert.deepEqual(answered.answers[uid.eli], { o1: 'out' });

  // ── Jo: the Calendar marks Jan 15 as an offer (not a gig); the day shows it ──
  const jp = ph.jo.page;
  await J.openTab(jp, 'cal', '#sc-cal .dc');
  await J.toMonth(jp, JAN15.months);
  const cell = jp.locator('#sc-cal .dc', { has: jp.locator('.dn', { hasText: /^15$/ }) }).first();
  await cell.locator('.gof-pip').waitFor({ timeout: 15000 });
  assert.equal(await cell.locator('.gof-pip').getAttribute('aria-label'), 'Gig offer, not booked');
  await shoot(jp, 'calendar-tentative-marker');
  await cell.locator('.dn').click();
  await jp.waitForSelector('.gof-daynote', { timeout: 8000 });
  const note = flat(await jp.innerText('.gof-daynote'));
  console.log('[GO1 Jo day note]', note);
  assert.match(note, /Gig offer · not booked yet\s*Elks Lodge · Set 8:00 PM\s*Tap to answer In, Maybe or Out/);
  assert.deepEqual(await smallText(jp, '.gof-daynote'), []);
  await shoot(jp, 'calendar-day-offer');
  await jp.evaluate(() => { try { clM('evm'); closeDayDrawer(); } catch (e) {} });   // closed with its X, as before
  await J.closeOverlays(jp);

  // ── Jo doesn't answer. The next morning (9:20 AM, the band's waking hours) Sam's phone sends the automatic reminder ──
  const H15 = 15 * 3600e3;
  await laterBy(jp, H15, NAME);
  await J.openTab(jp, 'home', '#home-menu-btn');
  const remBefore = Object.values(await bandDocs(B, 'reminders')).filter((r) => r.offerId === OID);
  assert.equal(remBefore.filter((r) => r.to === uid.jo).length, 0, 'Jo has no reminder yet (her own phone never reminds her)');
  await laterBy(sp, H15, NAME);
  const toJo = await waitFor(async () => { const x = Object.entries(await bandDocs(B, 'reminders')).filter(([, r]) => r.offerId === OID && r.to === uid.jo); return x.length ? x : null; }, 'Jo\'s reminder', 20000);
  assert.equal(toJo.length, 1);
  const [RID, R] = toJo[0];
  assert.match(RID, /^gof-/); assert.equal(R.mode, 'auto'); assert.equal(R.title, 'Gig offer: are you in?');
  console.log('[GO1 reminder]', RID, R.message);
  // Jo's phone: a banner while the app is open, and Home says a reminder came.
  await jp.waitForFunction(() => /Reminder: Gig offer: are you in\?/.test(document.body.innerText), null, { timeout: 15000 });
  await jp.waitForSelector('#home-gigoffer .gof-rem', { timeout: 10000 });
  const joCard = flat(await jp.innerText('#home-gigoffer'));
  console.log('[GO1 Jo Home]', joCard);
  assert.match(joCard, /🔔 Reminder received/);
  await shoot(jp, 'home-member-reminder');
  // No repeat nag: more phones opening the same morning send nothing more.
  await laterBy(ep, H15, NAME);
  await laterBy(p, H15, NAME);
  await p.waitForTimeout(5000);
  assert.equal(Object.values(await bandDocs(B, 'reminders')).filter((r) => r.offerId === OID && r.to === uid.jo).length, 1, 'one reminder, not one per phone');

  // ── Pat: Home → the card (GOF-CARD-TAP) → Book it → New gig, filled in → Add gig ──
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForSelector('#home-gigoffer[data-mode="lead"]:not([hidden])', { timeout: 15000 });
  const patCard = flat(await p.innerText('#home-gigoffer'));
  console.log('[GO1 Pat Home]', patCard);
  assert.match(patCard, /^Gig offer · 3 of 5 answered/);
  assert.match(patCard, /Still to answer: Dana Reyes, Jo Marsh$/, 'no "See who’s in" row: the card itself opens');
  assert.equal(await p.locator('#home-gigoffer .gof-open').count(), 0);
  assert.deepEqual(await smallText(p, '#home-gigoffer'), []);
  await shoot(p, 'home-leader-offer');
  await cardOpens(p, 'Elks Lodge · Fri, Jan 15 · Set 8:00 PM · load-in 6:30 PM');
  // The title line opens the offer; × returns to Home; then the date line opens it again (and Pat books it from there).
  await p.tap('#home-gigoffer .gof-k > span:first-child');
  await p.waitForSelector('#reh-sheet .gof-status .gof-card');
  await p.tap('#reh-sheet button[aria-label="Close"]');
  await p.waitForSelector('#reh-sheet', { state: 'detached', timeout: 5000 });
  await p.tap('#home-gigoffer .gof-what');
  await p.waitForSelector('#reh-sheet .gof-status .gof-card');
  await p.waitForSelector('#reh-sheet .gof-fee:not([hidden])');
  const status = flat(await p.innerText('#reh-sheet .reh-sheet-box'));
  console.log('[GO1 Pat status]', status);
  assert.match(status, /3 of 5 answered/);
  assert.match(status, /2 in · 0 maybe · 1 out · 2 no answer/);
  assert.match(status, /✓ In\s*Pat\s*Sam/);
  assert.match(status, /– Out\s*Eli/);
  assert.match(status, /No answer\s*Jo\s*Dana/);
  assert.match(status, /Book it\s*Decline/);
  assert.deepEqual(await smallText(p, '#reh-sheet .reh-sheet-box'), [], 'no text under 13 px on the status sheet');
  assert.deepEqual(await redOutsideDecline(p, '#reh-sheet .reh-sheet-box'), [], 'red only on Decline');
  await shoot(p, 'leader-status');
  await p.click('#reh-sheet .gof-book');
  await p.waitForSelector('#gig-detail-modal.on #gd-venue');
  await p.waitForFunction(() => /From the gig offer/.test((document.querySelector('#gd-body .oot-af-note') || {}).textContent || ''), null, { timeout: 8000 });
  assert.equal(await p.inputValue('#gd-venue'), 'Elks Lodge');
  assert.equal(await p.inputValue('#gd-street'), '210 Lodge Road');
  assert.equal(await p.inputValue('#gd-name'), 'Elks Lodge');
  await shoot(p, 'book-it-new-gig-form');
  assert.equal(Object.values(await bandDocs(B, 'events')).filter((e) => e.date === JAN15.ymd).length, 0, 'nothing booked before Add gig');
  await p.click('#gig-detail-modal #gd-body button.oot-add-gig-save');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  const booked = await waitFor(async () => { const o = (await bandDocs(B, 'gigOffers'))[OID]; return o.status === 'booked' ? o : null; }, 'the offer booked');
  const gig = Object.entries(await bandDocs(B, 'events')).find(([, e]) => e.date === JAN15.ymd && e.type === 'gig');
  assert.ok(gig, 'the gig is on the calendar');
  assert.equal(booked.bookedEventId, gig[0]);
  const gp = (await bandDocs(B, 'gigTerms'))[gig[0]];   // PAY-OPEN-SETTING: the terms' own record
  assert.ok(gp && JSON.stringify(gp).includes('60000'), 'the fee went with the gig, leaders only: ' + JSON.stringify(gp));
  // Every phone shows the booked gig; the "?" is gone.
  for (const k of ['sam', 'eli', 'jo']) {
    const pg = ph[k].page;
    await pg.waitForFunction((d) => events.some((e) => e.type === 'gig' && e.date === d), JAN15.ymd, { timeout: 20000 });
    await J.closeOverlays(pg);
    await J.openGig(pg, JAN15);
    const body = flat(await pg.innerText('#gd-body'));
    assert.match(body, /Elks Lodge/);
    assert.ok(!/\$600|600\.00/.test(body), k + ' sees no fee');
    await pg.evaluate(() => { try { clM('gig-detail-modal'); } catch (e) {} });
    assert.equal(await pg.locator('#sc-cal .gof-pip').count(), 0, 'no offer marker once booked');
    assert.equal(await pg.locator('#home-gigoffer:not([hidden])').count(), 0);
  }
  await shoot(ph.jo.page, 'calendar-booked');
  assert.deepEqual(pageErrors, []);
});

test('GO2 the assistant opens the Gig offer form filled in (nothing sent before the tap); two dates; Sam answers each; Pat declines and the band is told', { timeout: 300000 }, async () => {
  assert.ok(S, 'GO1 made the band');
  const { ph, B, uid } = S, p = ph.pat.page, sp = ph.sam.page;
  await J.closeOverlays(p);
  const before = JSON.stringify(await bandDocs(B, 'gigOffers'));
  const r = await p.evaluate((d) => OOT_ASSIST.open('gigOffer', { venue: 'Moose Hall', city: 'Harbor City', dates: [d.a, d.b], settime: '9:00 PM', notes: 'Their spring social' }), { a: D(43).ymd, b: D(44).ymd });   // shortcut: page.evaluate (named above)
  assert.deepEqual(r, { ok: true });
  await p.waitForSelector('#reh-sheet .gof-form .oot-af-note');
  const filled = await p.evaluate(() => ({ venue: document.querySelector('#reh-sheet .gof-f-venue').value, dates: Array.from(document.querySelectorAll('#reh-sheet .gof-date')).map((i) => i.value), set: document.querySelector('#reh-sheet .gof-f-settime').value, note: document.querySelector('#reh-sheet .oot-af-note').innerText, marked: document.querySelectorAll('#reh-sheet .oot-af').length, button: document.querySelector('#reh-sheet .gof-send').textContent }));
  console.log('[GO2 filled]', JSON.stringify(filled));
  assert.equal(filled.venue, 'Moose Hall');
  assert.deepEqual(filled.dates, [D(43).ymd, D(44).ymd]);
  assert.equal(filled.set, '21:00');
  assert.match(filled.note, /From your message/);
  assert.ok(filled.marked >= 4, 'the filled fields are marked');
  assert.equal(filled.button, 'Post to the band', 'it ends on Post to the band (SEND-TO-BAND-LABEL)');
  await shoot(p, 'assistant-offer-form');
  assert.equal(JSON.stringify(await bandDocs(B, 'gigOffers')), before, 'nothing sent before Post to the band');
  // GOF-CLOSE: × by mistake asks first; Keep editing keeps every field.
  await p.click('#reh-sheet [aria-label="Close"]'); await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await p.innerText('#app-confirm'), /Discard changes\?[\s\S]*You haven’t posted this gig offer yet\./);
  await p.click('#app-confirm-cancel'); await p.waitForSelector('#app-confirm', { state: 'hidden' });
  assert.equal(await p.inputValue('#reh-sheet .gof-f-venue'), 'Moose Hall'); assert.equal(await p.inputValue('#reh-sheet .gof-f-notes'), 'Their spring social');
  await p.click('#reh-sheet .gof-send');
  await toastSays(p, /Gig offer sent/);
  const oid = await waitFor(async () => Object.entries(await bandDocs(B, 'gigOffers')).find(([, o]) => o.venue === 'Moose Hall')?.[0], 'the second offer');
  await p.waitForSelector('#reh-sheet .gof-status .gof-card');   // the offer's own sheet opens after sending
  await p.click('#reh-sheet [aria-label="Close"]');
  await p.waitForSelector('#reh-sheet', { state: 'detached', timeout: 5000 }).catch(() => {});

  // Sam: Home → Answer for each date → In on the Friday, Maybe on the Saturday.
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForSelector('#home-gigoffer[data-mode="answer"]:not([hidden]) .gof-open', { timeout: 15000 });
  assert.match(flat(await sp.innerText('#home-gigoffer')), /Moose Hall · .* or .*Answer for each date/);
  await cardOpens(sp, null);
  await sp.click('#home-gigoffer .gof-open');
  await sp.waitForSelector('#reh-sheet .gof-answer');
  assert.equal(await sp.locator('#reh-sheet .gof-status').count(), 0, 'Answer for each date opens the answer sheet, not the offer');
  const rows = sp.locator('#reh-sheet .gof-vote-row');
  await rows.nth(0).locator('[data-answer="in"]').click();
  await rows.nth(1).locator('[data-answer="maybe"]').click();
  assert.deepEqual(await smallText(sp, '#reh-sheet .reh-sheet-box'), []);
  assert.deepEqual(await redOutsideDecline(sp, '#reh-sheet .reh-sheet-box'), []);
  await shoot(sp, 'member-answer-two-dates');
  await sp.click('#reh-sheet .gof-save-answer');
  await toastSays(sp, /Answer sent/);
  await waitFor(async () => (await bandDocs(B, 'gigOffers'))[oid].answers[uid.sam], 'Sam\'s answers');
  assert.deepEqual((await bandDocs(B, 'gigOffers'))[oid].answers[uid.sam], { o1: 'in', o2: 'maybe' });

  // Pat declines: a question in the sheet first (with an optional note), then the band is told.
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForSelector('#home-gigoffer[data-mode="lead"]:not([hidden])', { timeout: 15000 });
  await p.focus('#home-gigoffer .gof-go');   // the keyboard way in (GOF-CARD-TAP): Tab to the ›, Enter
  await p.keyboard.press('Enter');
  await p.waitForSelector('#reh-sheet .gof-decline');
  await p.click('#reh-sheet .gof-decline');
  await p.waitForSelector('#reh-sheet .gof-decline-ask');
  const ask = flat(await p.innerText('#reh-sheet .reh-sheet-box'));
  console.log('[GO2 decline question]', ask);
  assert.match(ask, /Decline this gig offer\?.*Your band sees it as declined in Gig offers, and reminders stop\. A note for the band \(optional\) Decline offer Keep it/);
  await p.fill('#reh-sheet .gof-decline-note', 'They booked a DJ');
  await shoot(p, 'leader-decline-question');
  await p.click('#reh-sheet .gof-decline-ok');
  assert.equal(await toastSays(p, /declined/), 'Gig offer declined · your band sees it in Gig offers');
  // The page itself changes where Pat is looking: Declined, no Book it or Decline, a green line where they were.
  await p.waitForSelector('#reh-sheet .gof-status .gof-done');
  const after = flat(await p.innerText('#reh-sheet .reh-sheet-box'));
  console.log('[GO2 Pat after decline]', after);
  assert.match(after, /Declined/);
  assert.match(after, /✓ Gig offer declined · your band sees it in Gig offers/);
  assert.equal(await p.locator('#reh-sheet .gof-book, #reh-sheet .gof-status-acts .gof-decline').count(), 0, 'no Book it or Decline');
  const d = (await bandDocs(B, 'gigOffers'))[oid];
  assert.deepEqual([d.status, d.declineNote], ['declined', 'They booked a DJ']);
  await shoot(p, 'leader-declined');
  // Sam's phone (app open): a banner says so; his Home keeps no offer (DECLINE-SEEN).
  await sp.waitForFunction(() => /Gig offer passed: Moose Hall/.test(document.body.innerText), null, { timeout: 15000 });
  await sp.waitForSelector('#home-gigoffer[hidden]', { state: 'attached', timeout: 15000 });
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  assert.equal(await p.locator('#home-gigoffer:not([hidden])').count(), 0, 'Pat\'s Home drops it');
  await sp.reload(); await J.homeShows(sp, S.NAME);
  await sp.waitForTimeout(2500);
  assert.equal(await sp.locator('#home-gigoffer:not([hidden])').count(), 0, 'gone after a reload too');
  // No reminders for a closed offer.
  assert.equal(Object.values(await bandDocs(B, 'reminders')).filter((x) => x.offerId === oid).length, 0);
  assert.deepEqual(pageErrors, []);
});
