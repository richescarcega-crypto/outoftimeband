// GIG-OFFER-DELETE (request 440, Dec 25), DECLINE-FEEDBACK and GIG-OFFER-PUSH browser stories, on the emulator with
// the lesson band (Harbor Street Band: Pat the bandleader; Sam, Eli, Jo and Dana). No gig offer is seeded: each one is
// sent from Pat's own Calendar.
//
//   GOD1 Pat sends an offer; every bandmate's phone gets the alert. Sam answers In and Eli Out; Jo taps her alert and
//        the answer sheet opens. The next morning the automatic reminder reaches Dana's phone. Sam opens the offer: no
//        Delete for a musician. Pat: Home → See who's in → Delete gig offer → "2 bandmates have answered it" → Keep it
//        (nothing changes) → Delete again → Delete. Pat's sheet closes; the offer leaves Pat's, Sam's and Eli's Home,
//        Jo's open sheet closes with "This gig offer was deleted.", and Eli's open Calendar day and month drop it, all
//        without a reload. The activity log says "deleted the gig offer …"; no alert goes out for it, and no more
//        reminders are written or sent.
//   GOD2 Decline, the exact path the bandleader took (Dec 25): Pat's Home → the offer → Decline → the question in the
//        sheet (optional note) → Decline offer: the toast, the sheet shows Declined with the green line where the
//        buttons were, Pat's and Sam's Home drop it. No alert for a decline. Then Pat deletes the declined offer.
//   GOD3 Book it, then Delete on a booked offer: the question says the gig stays; after Delete the gig is still on every
//        Calendar and only the offer record is gone.
//   GOD4 The sender may delete (GIG-OFFER-DELETE-SENDER, Dec 25): Pat makes Sam an admin (Mates ⋮ → Roles); Sam sends an
//        offer; Pat sets Sam back to Musician. Sam (a musician now) still sees Delete on the offer he sent, with the same
//        question, and deletes it; Eli (a musician who didn't send it) sees no Delete; Pat (owner) does.
//   GOD5 A tap on an offer in Calendar ⋮ → Gig offers opens it and sends nothing (GIG-OFFER-LIST-NUDGE-TAP): the list
//        card has no Nudge; Nudge is in the offer's sheet and asks "Send a reminder to N bandmates?" first; Not now
//        sends nothing; Send reminder alerts only the bandmates who haven't answered.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the band's history (gigs, rehearsals, chat, songs) is written straight to the emulator database with
//     admin access (lesson-band.mjs seedHistory); the invitation links are handed between phones by the test; Dana's
//     phone is closed after she joins; profile photos are skipped (noPhoto). No gig offer is seeded.
//   - the phones' clock is set by an init script (Thursday Dec 10, 6:20 PM in Chicago), and "the next morning" adds 15
//     hours through sessionStorage and reopens the app;
//   - the phone-alert sender is the real staging/push-worker code on localhost (push-sender.mjs) reading the emulator as
//     the sender; OneSignal is stood in (the test reads the alerts it would send); the app is pointed at it by an
//     injected window.OOT_BAND_PUSH; "tapping the alert" is opening the exact link it carries;
//   - "Home's New here?" banner is pre-dismissed (localStorage);
//   - Firestore is read with rules off to check what was (and wasn't) written; never written by the test;
//   - pictures: the light theme is switched with body.classList (OOT_GOF_SHOTS=dir, 412 px wide; default the samples
//     folder gig-offer-delete, OOT_GOF_SHOTS=0 for none).
//
// Run with: firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node --test browser/gigofferdelete.browser.test.mjs"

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
import { lessonBand, CLOCK, D } from './lesson-band.mjs';
import { startPushSender } from './push-sender.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = process.env.OOT_GOF_SHOTS === '0' ? '' : (process.env.OOT_GOF_SHOTS || path.join(HERE, '../../docs/audit/2026-11-29-app-audit/samples/gig-offer-delete'));
let testEnv, server, browser, sender;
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

// The alert sender runs on the phones' clock (the lessons' CLOCK plus the test's shift), so "just sent" means just sent.
const OFF = Date.parse(CLOCK) - Date.now();
let shift = 0;
before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  sender = await startPushSender({ origin: server.origin, now: () => Date.now() + OFF + shift });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (sender) await sender.close();
  if (testEnv) await testEnv.cleanup();
});


let S = null;   // the band and phones, shared by GOD1–GOD5
async function phones() {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const ph = {};
  for (const k of ['pat', 'sam', 'eli', 'jo']) {
    ph[k] = await J.phone('GOD-' + k, [], CLOCK_INIT, CTX2);
    await ph[k].ctx.addInitScript((url) => { window.OOT_BAND_PUSH = { url }; }, sender.url);
  }
  const { bands, uid } = await lessonBand(J, testEnv, ph, { trio: false, noPhoto: ALL });
  ph.pat.page.on('dialog', (d) => d.dismiss().catch(() => {}));
  return { ph, B: bands.harbor, uid, NAME: 'Harbor Street Band' };
}
/** Pat: Calendar → the day → Gig offer → the form → Send to band. Returns the offer's id (the sheet is closed). */
async function sendOffer(p, day, venue) {
  const before = Object.keys(await bandDocs(S.B, 'gigOffers'));
  await tapDay(p, day);
  await p.waitForSelector('#evm.on');
  await p.locator('#evm button[data-type="gigoffer"]').click();
  await p.waitForSelector('#reh-sheet .gof-form');
  await p.fill('#reh-sheet .gof-f-venue', venue);
  await p.fill('#reh-sheet .gof-f-settime', '20:00');
  await p.click('#reh-sheet .gof-send');
  await toastSays(p, /Gig offer sent/);
  const id = await waitFor(async () => Object.keys(await bandDocs(S.B, 'gigOffers')).find((k) => before.indexOf(k) < 0), 'the offer');
  await p.waitForSelector('#reh-sheet .gof-status .gof-card');
  await p.waitForTimeout(600);
  await p.click('#reh-sheet [aria-label="Close"]');
  await p.waitForSelector('#reh-sheet', { state: 'detached' });
  return id;
}
async function tapAlert(page, alert) {
  const link = new URL(alert.url); const u = new URL(page.url());
  for (const k of ['open', 'band', 'offer']) u.searchParams.delete(k);
  for (const [k, v] of link.searchParams) u.searchParams.set(k, v);
  await page.goto(u.href);
}
/** Calendar → the month → the day's number (as a person taps the date, not its "?"): the day's drawer with its note. */
async function dayDrawer(page, day) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, day.months);
  const cell = page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day.day + '$') }) }).first();
  await cell.locator('.gof-pip').waitFor({ timeout: 15000 });
  await cell.locator('.dn').click();
  await page.waitForSelector('.gof-daynote', { timeout: 8000 });
}
const homeCard = (page) => page.locator('#home-gigoffer:not([hidden])').count();

test('GOD1 Pat sends a gig offer (phone alerts to the band; Jo\'s opens it; the next morning Dana\'s reminder), two bandmates answer, a musician sees no Delete; Pat deletes it and every phone drops it live, with no alert', { timeout: 600000 }, async () => {
  S = await phones();
  const { ph, B, uid } = S, p = ph.pat.page, sp = ph.sam.page, ep = ph.eli.page, jp = ph.jo.page;
  const JAN15 = D(36);
  const OID = await sendOffer(p, JAN15, 'Elks Lodge');

  // GIG-OFFER-PUSH: one alert, to each bandmate it asks (never Pat), words from the offer.
  const sent = await waitFor(() => sender.alerts.find((a) => /Gig offer: Elks Lodge/.test(a.title)), 'the offer alert');
  console.log('[GOD1 alert]', sent.title, '|', sent.message, '|', sent.url);
  assert.equal(sent.title, 'Harbor Street Band: Gig offer: Elks Lodge · Fri, Jan 15 — are you in?');
  assert.equal(sent.message, 'Set 8:00 PM\nFrom Pat · not booked yet\nTap to answer In, Maybe or Out.');
  assert.deepEqual(sent.to.slice().sort(), [uid.sam, uid.eli, uid.jo, uid.dana].map(String).sort());
  assert.match(sent.url, new RegExp('[?&]open=gigoffer&band=' + B + '&offer=' + OID + '$'));

  // Sam: Home → In. Eli: Home → Out.
  for (const [pg, a] of [[sp, 'in'], [ep, 'out']]) {
    await J.openTab(pg, 'home', '#home-menu-btn');
    await pg.waitForSelector('#home-gigoffer[data-mode="answer"]:not([hidden])', { timeout: 15000 });
    await pg.click('#home-gigoffer .gof-ans[data-answer="' + a + '"]');
    await toastSays(pg, /Answer sent/);
  }
  await waitFor(async () => { const o = (await bandDocs(B, 'gigOffers'))[OID]; return o.answers[uid.sam] && o.answers[uid.eli]; }, 'two answers');

  // Jo taps her alert: the answer sheet opens (she still owes one).
  await tapAlert(jp, sent);
  await jp.waitForSelector('#reh-sheet .gof-answer', { timeout: 20000 }).catch(async (e) => {
    if (SHOTS) await jp.screenshot({ path: path.join(SHOTS, 'debug-jo-alert.png') });
    console.log('[GOD1 Jo after alert]', jp.url(), flat(await jp.innerText('body')).slice(0, 600));
    throw e;
  });
  assert.match(flat(await jp.innerText('#reh-sheet .reh-sheet-box')), /Elks Lodge · Fri, Jan 15 · Set 8:00 PM/);
  await shoot(jp, 'member-alert-opens-answer');

  // The next morning Sam's phone writes the automatic reminders; Dana's (and Jo's) phone gets one.
  const H15 = 15 * 3600e3;
  shift = H15;
  await laterBy(sp, H15, S.NAME);
  const rem = await waitFor(() => sender.alerts.find((a) => /Gig offer: are you in\?/.test(a.title) && a.to.indexOf(String(uid.dana)) >= 0), 'Dana\'s reminder alert', 25000);
  console.log('[GOD1 reminder alert]', rem.title, '|', rem.message);
  assert.equal(rem.title, 'Harbor Street Band: Gig offer: are you in?');
  assert.match(rem.message, /^Elks Lodge · Fri, Jan 15 · Set 8:00 PM\nTap to answer In, Maybe or Out\.$/);
  assert.ok(!sender.alerts.some((a) => /are you in/.test(a.title) && (a.to.indexOf(String(uid.sam)) >= 0 && a !== sent)), 'no reminder to Sam, who answered');

  // Sam opens the offer (Calendar day → the note): who's in, no Delete for a musician.
  await J.closeOverlays(sp);
  await dayDrawer(sp, JAN15);
  await sp.click('.gof-daynote');
  await sp.waitForSelector('#reh-sheet .gof-status .gof-card');
  assert.equal(await sp.locator('#reh-sheet .gof-delete').count(), 0, 'a musician never sees Delete');
  assert.equal(await sp.locator('#reh-sheet .gof-book, #reh-sheet .gof-decline').count(), 0);
  // Eli keeps Jan 15 open on his Calendar (the day's drawer).
  await J.closeOverlays(ep);
  await dayDrawer(ep, JAN15);
  assert.equal(await ep.locator('#sc-cal .gof-pip').count() > 0, true, 'the month shows the "?"');

  // ── Pat: Home → See who's in → Delete gig offer ──
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForSelector('#home-gigoffer[data-mode="lead"]:not([hidden])', { timeout: 15000 });
  await p.click('#home-gigoffer .gof-open');
  await p.waitForSelector('#reh-sheet .gof-delete');
  const sheet = flat(await p.innerText('#reh-sheet .reh-sheet-box'));
  assert.match(sheet, /Book it\s*Decline .* Delete gig offer\s*All gig offers$/);
  assert.deepEqual(await smallText(p, '#reh-sheet .reh-sheet-box'), [], 'no text under 13 px');
  assert.deepEqual(await redOutsideDecline(p, '#reh-sheet .reh-sheet-box'), [], 'red only on Decline and Delete');
  await shoot(p, 'leader-sheet-with-delete');
  await p.click('#reh-sheet .gof-delete');
  await p.waitForSelector('#app-confirm[style*="flex"]');
  const ask = flat(await p.innerText('#app-confirm-card'));
  console.log('[GOD1 delete question]', ask);
  assert.match(ask, /Delete this gig offer\?\s*Elks Lodge · Fri, Jan 15 · Set 8:00 PM It disappears for everyone in the band, with its answers\. This can’t be undone\. 2 bandmates have answered it\./);
  assert.equal(flat(await p.innerText('#app-confirm-ok')), 'Delete');
  assert.equal(flat(await p.innerText('#app-confirm-cancel')), 'Keep it');
  await shoot(p, 'leader-delete-question');
  await p.click('#app-confirm-cancel');
  await p.waitForTimeout(500);
  assert.ok((await bandDocs(B, 'gigOffers'))[OID], 'Keep it: nothing deleted');
  assert.equal(await p.locator('#reh-sheet .gof-status').count(), 1, 'the sheet stays');
  const alertsBefore = sender.alerts.length, requestsBefore = sender.got.length;
  await p.click('#reh-sheet .gof-delete');
  await p.waitForSelector('#app-confirm[style*="flex"]');
  await p.click('#app-confirm-ok');
  assert.equal(await toastSays(p, /deleted/), 'Gig offer deleted · it’s gone for the whole band');
  await p.waitForSelector('#reh-sheet', { state: 'detached', timeout: 5000 });
  await waitFor(async () => !(await bandDocs(B, 'gigOffers'))[OID], 'the offer gone');
  assert.equal((await bandDocs(B, 'gigOfferPrivate'))[OID], undefined);
  const log = Object.values(await bandDocs(B, 'activityLog')).filter((x) => x.action === 'offer.delete');
  assert.equal(log.length, 1);
  assert.equal(log[0].summary, 'deleted the gig offer Elks Lodge · Fri, Jan 15 · Set 8:00 PM');
  assert.equal(await homeCard(p), 0, 'Pat\'s Home drops it');
  await shoot(p, 'leader-home-after-delete');

  // Every bandmate's phone, live (no reload).
  await sp.waitForSelector('#reh-sheet', { state: 'detached', timeout: 10000 });   // Sam's open sheet closes
  await jp.waitForSelector('#reh-sheet', { state: 'detached', timeout: 10000 });   // Jo's answer sheet closes
  assert.equal(await toastSays(jp, /deleted/), 'This gig offer was deleted.');
  await shoot(jp, 'member-sheet-closed-after-delete');
  await ep.waitForSelector('.gof-daynote', { state: 'detached', timeout: 10000 });   // Eli's open Calendar day
  await ep.waitForFunction(() => !document.querySelector('#sc-cal .gof-pip'), null, { timeout: 10000 });   // and the month
  await shoot(ep, 'member-calendar-after-delete');
  for (const pg of [sp, ep, jp]) {
    await pg.evaluate(() => { try { clM('evm'); closeDayDrawer(); } catch (e) {} });   // the day's drawer, closed with its X
    await J.closeOverlays(pg);
    await J.openTab(pg, 'home', '#home-menu-btn');
    assert.equal(await homeCard(pg), 0, 'no "Gig offer — are you in?" on Home');
  }
  // Jo's Calendar day: no note any more.
  await J.openTab(jp, 'cal', '#sc-cal .dc');
  await J.toMonth(jp, JAN15.months);
  await jp.locator('#sc-cal .dc', { has: jp.locator('.dn', { hasText: /^15$/ }) }).first().locator('.dn').click();
  await jp.waitForTimeout(800);
  assert.equal(await jp.locator('.gof-daynote').count(), 0);
  await jp.evaluate(() => { try { clM('evm'); closeDayDrawer(); } catch (e) {} });

  // No alert for a deletion; and the next day no more reminders are written or sent.
  await p.waitForTimeout(1500);
  assert.equal(sender.alerts.length, alertsBefore, 'no phone alert for Delete');
  assert.ok(!sender.got.slice(requestsBefore).some((g) => /offer|reminder/.test(String(g.body.kind)) && g.body.id === OID), 'no alert request for Delete');
  const remCount = Object.values(await bandDocs(B, 'reminders')).filter((x) => x.offerId === OID).length;
  shift = 39 * 3600e3;
  await laterBy(sp, 39 * 3600e3, S.NAME);
  await sp.waitForTimeout(5000);
  assert.equal(Object.values(await bandDocs(B, 'reminders')).filter((x) => x.offerId === OID).length, remCount, 'reminders stop');
  assert.equal(sender.alerts.length, alertsBefore, 'no reminder alerts');
  // Back to the first evening for the next stories.
  shift = 0;
  for (const pg of [sp]) { await pg.evaluate(() => sessionStorage.removeItem('oot_test_shift')); await pg.reload(); await J.homeShows(pg, S.NAME); }
  assert.deepEqual(pageErrors, []);
});

test('GOD2 Decline, the bandleader\'s exact path: Home → the offer → Decline → the question → the sheet says Declined where he is looking, Home drops it on his and a bandmate\'s phone; no alert; then he deletes the declined offer', { timeout: 300000 }, async () => {
  const { ph, B } = S, p = ph.pat.page, sp = ph.sam.page;
  const FEB5 = D(57);
  const OID = await sendOffer(p, FEB5, 'Moose Hall');
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForSelector('#home-gigoffer[data-mode="answer"]:not([hidden])', { timeout: 15000 });
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForSelector('#home-gigoffer[data-mode="lead"]:not([hidden])', { timeout: 15000 });
  await p.click('#home-gigoffer .gof-open');
  await p.waitForSelector('#reh-sheet .gof-decline');
  await p.click('#reh-sheet .gof-decline');
  await p.waitForSelector('#reh-sheet .gof-decline-ask');
  const ask = flat(await p.innerText('#reh-sheet .reh-sheet-box'));
  console.log('[GOD2 decline question]', ask);
  assert.match(ask, /^DECLINE THIS GIG OFFER\?|^Decline this gig offer\?/i);
  assert.match(ask, /The band is told you passed, and reminders stop\./);
  assert.deepEqual(await smallText(p, '#reh-sheet .reh-sheet-box'), []);
  // Keep it: back to the offer, nothing changed.
  await p.click('#reh-sheet .gof-keep');
  await p.waitForSelector('#reh-sheet .gof-status .gof-decline');
  assert.equal((await bandDocs(B, 'gigOffers'))[OID].status, 'open');
  await p.click('#reh-sheet .gof-decline');
  await p.waitForSelector('#reh-sheet .gof-decline-ask');
  await shoot(p, 'leader-decline-question');
  const alertsBefore = sender.alerts.length;
  await p.click('#reh-sheet .gof-decline-ok');
  assert.equal(await toastSays(p, /declined/), 'Gig offer declined · the band was told');
  await p.waitForSelector('#reh-sheet .gof-status .gof-done');
  const after = flat(await p.innerText('#reh-sheet .reh-sheet-box'));
  console.log('[GOD2 Pat after decline]', after);
  assert.match(after, /Declined/);
  assert.match(after, /✓ Gig offer declined · the band was told/);
  assert.equal(await p.locator('#reh-sheet .gof-book, #reh-sheet .gof-acts .gof-decline').count(), 0, 'no more Book it or Decline');
  // The green line sits where the buttons were, inside the screen.
  const box = await p.locator('#reh-sheet .gof-done').boundingBox();
  assert.ok(box && box.y > 0 && box.y + box.height < 850, 'the line is on screen: ' + JSON.stringify(box));
  await shoot(p, 'leader-declined');
  assert.equal((await bandDocs(B, 'gigOffers'))[OID].status, 'declined');
  await sp.waitForSelector('#home-gigoffer[hidden]', { state: 'attached', timeout: 15000 });
  await p.click('#reh-sheet [aria-label="Close"]');
  await p.waitForSelector('#reh-sheet', { state: 'detached' });
  assert.equal(await homeCard(p), 0, 'Pat\'s Home drops it at once');
  await shoot(sp, 'member-home-after-decline');
  await p.waitForTimeout(1500);
  assert.equal(sender.alerts.length, alertsBefore, 'no phone alert for a decline');

  // Delete the declined offer: from Calendar ⋮ → Gig offers → its card.
  await J.openTab(p, 'cal', '#calendar-hero');
  await p.click('#cal-viewbar .cal-more');
  await p.locator('#cal-more-menu [data-k="gigoffers"]').click();
  await p.waitForSelector('#reh-sheet .gof-list');
  await p.locator('#reh-sheet .gof-card[data-offer-id="' + OID + '"]').click();
  await p.waitForSelector('#reh-sheet .gof-status .gof-delete');
  await p.click('#reh-sheet .gof-delete');
  await p.waitForSelector('#app-confirm[style*="flex"]');
  const q = flat(await p.innerText('#app-confirm-card'));
  assert.ok(!/answered it/.test(q), 'no count for a declined offer: ' + q);
  await p.click('#app-confirm-ok');
  await toastSays(p, /Gig offer deleted/);
  await waitFor(async () => !(await bandDocs(B, 'gigOffers'))[OID], 'the declined offer gone');
  assert.deepEqual(pageErrors, []);
});

test('GOD3 a booked offer: Book it, then Delete says the gig stays; afterwards the gig is still on every Calendar and only the offer record is gone', { timeout: 300000 }, async () => {
  const { ph, B } = S, p = ph.pat.page, sp = ph.sam.page;
  const JAN22 = D(43);
  const OID = await sendOffer(p, JAN22, 'Harbor Grange');
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForSelector('#home-gigoffer[data-mode="lead"]:not([hidden])', { timeout: 15000 });
  await p.click('#home-gigoffer .gof-open');
  await p.click('#reh-sheet .gof-book');
  await p.waitForSelector('#gig-detail-modal.on #gd-venue');
  await p.click('#gig-detail-modal #gd-body button.oot-add-gig-save');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  assert.match(await toastSays(p, /Booked/), /^Booked\. The gig offer is closed; the band has the new gig\.$/);
  const booked = await waitFor(async () => { const o = (await bandDocs(B, 'gigOffers'))[OID]; return o && o.status === 'booked' ? o : null; }, 'booked');
  // The page shows it: Home drops the offer on both phones.
  await waitFor(async () => (await homeCard(p)) === 0, 'Pat\'s Home');
  await sp.waitForFunction((d) => events.some((e) => e.type === 'gig' && e.date === d), JAN22.ymd, { timeout: 20000 });
  assert.equal(await homeCard(sp), 0);
  // Calendar ⋮ → Gig offers → the booked one → Delete gig offer.
  await J.openTab(p, 'cal', '#calendar-hero');
  await p.click('#cal-viewbar .cal-more');
  await p.locator('#cal-more-menu [data-k="gigoffers"]').click();
  await p.waitForSelector('#reh-sheet .gof-list');
  await p.locator('#reh-sheet .gof-card[data-offer-id="' + OID + '"]').click();
  await p.waitForSelector('#reh-sheet .gof-status .gof-delete');
  assert.match(flat(await p.innerText('#reh-sheet .reh-sheet-box')), /✓ Booked by Pat Rivera for Fri, Jan 22/);
  await shoot(p, 'leader-booked-with-delete');
  await p.click('#reh-sheet .gof-delete');
  await p.waitForSelector('#app-confirm[style*="flex"]');
  const q = flat(await p.innerText('#app-confirm-card'));
  console.log('[GOD3 booked delete question]', q);
  assert.match(q, /The gig on Fri, Jan 22 stays on the Calendar\. Only this offer is deleted\./);
  await shoot(p, 'leader-booked-delete-question');
  await p.click('#app-confirm-ok');
  await toastSays(p, /Gig offer deleted/);
  await waitFor(async () => !(await bandDocs(B, 'gigOffers'))[OID], 'the offer record gone');
  const ev = (await bandDocs(B, 'events'))[booked.bookedEventId];
  assert.ok(ev && ev.type === 'gig' && ev.date === JAN22.ymd && !ev.canceled, 'the gig stays');
  await sp.waitForTimeout(1500);
  assert.ok(await sp.evaluate((d) => events.some((e) => e.type === 'gig' && e.date === d), JAN22.ymd), 'Sam still has the gig');
  assert.deepEqual(pageErrors, []);
});

/** Mates ⋮ → Roles → a role for one bandmate (as the owner does). */
async function setRole(page, name, role) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForFunction((n) => document.getElementById('sc-band').innerText.includes(n), name, { timeout: 15000 });
  await page.click('#band-roster-menu-btn');
  await page.locator('#band-roster-action-sheet button', { hasText: 'Roles' }).first().click();
  await page.locator('#oot-roles .roles-row', { hasText: name }).locator('.roles-set[data-role="' + role + '"]').click();
  await waitForToast(page, (t) => t.text === 'Role updated');
  if (await page.locator('#oot-roles .roles-close').count()) await page.click('#oot-roles .roles-close').catch(() => {});
  await J.openTab(page, 'home', '#home-menu-btn');
}
/** Opens an offer's sheet from Calendar ⋮ → Gig offers. */
async function openFromList(page, id) {
  await J.closeOverlays(page);
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more');
  await page.locator('#cal-more-menu [data-k="gigoffers"]').click();
  await page.waitForSelector('#reh-sheet .gof-list');
  await page.locator('#reh-sheet .gof-card[data-offer-id="' + id + '"]').click();
  await page.waitForSelector('#reh-sheet .gof-status .gof-card');
}

test('GOD4 whoever sent an offer may delete it, whatever their role now (GIG-OFFER-DELETE-SENDER); another musician can\'t; the owner always can', { timeout: 300000 }, async () => {
  const { ph, B, uid } = S, p = ph.pat.page, sp = ph.sam.page, ep = ph.eli.page;
  await setRole(p, 'Sam Okafor', 'admin');
  await sp.reload(); await J.homeShows(sp, S.NAME);
  await sp.waitForFunction(() => typeof _ootMyBandRole === 'function' && _ootMyBandRole() === 'admin', null, { timeout: 15000 });
  const JAN29 = D(50);
  const OID = await sendOffer(sp, JAN29, 'Lakeside Pavilion');
  assert.equal(String((await bandDocs(B, 'gigOffers'))[OID].createdBy), String(uid.sam));
  // Pat sets Sam back to Musician; Sam reopens the app as a musician.
  await setRole(p, 'Sam Okafor', 'member');
  await sp.reload(); await J.homeShows(sp, S.NAME);
  await sp.waitForFunction(() => typeof _ootMyBandRole === 'function' && _ootMyBandRole() === 'member', null, { timeout: 15000 });
  // Eli, a musician who didn't send it: no Delete.
  await openFromList(ep, OID);
  assert.equal(await ep.locator('#reh-sheet .gof-delete').count(), 0, 'another musician sees no Delete');
  await J.closeOverlays(ep);
  // Pat, the owner: Delete (admins keep full access).
  await openFromList(p, OID);
  assert.equal(await p.locator('#reh-sheet .gof-delete').count(), 1, 'the owner sees Delete');
  await p.click('#reh-sheet [aria-label="Close"]');
  // Sam, the sender (a musician now): Delete, the same question, and it's gone for everyone.
  await openFromList(sp, OID);
  assert.equal(await sp.locator('#reh-sheet .gof-book, #reh-sheet .gof-acts .gof-decline').count(), 0, 'no Book it or Decline for a musician');
  await sp.waitForSelector('#reh-sheet .gof-delete');
  await shoot(sp, 'sender-musician-sheet-with-delete');
  await sp.click('#reh-sheet .gof-delete');
  await sp.waitForSelector('#app-confirm[style*="flex"]');
  assert.match(flat(await sp.innerText('#app-confirm-card')), /^Delete this gig offer\?\s*Lakeside Pavilion · Fri, Jan 29 · Set 8:00 PM It disappears for everyone in the band, with its answers\. This can’t be undone\./);
  await sp.click('#app-confirm-ok');
  assert.equal(await toastSays(sp, /deleted/), 'Gig offer deleted · it’s gone for the whole band');
  await waitFor(async () => !(await bandDocs(B, 'gigOffers'))[OID], 'the offer gone');
  const log = Object.values(await bandDocs(B, 'activityLog')).filter((x) => x.action === 'offer.delete' && String(x.who) === String(uid.sam));
  assert.equal(log.length, 1, 'Band activity: Sam deleted it');
  await J.openTab(p, 'home', '#home-menu-btn');
  assert.equal(await homeCard(p), 0, 'gone from Pat\'s Home');
  assert.deepEqual(pageErrors, []);
});

test('GOD5 a tap on an offer in the Gig offers list opens it and sends nothing; Nudge is in the offer\'s sheet and asks first (GIG-OFFER-LIST-NUDGE-TAP)', { timeout: 300000 }, async () => {
  const { ph, B, uid } = S, p = ph.pat.page, sp = ph.sam.page;
  const JAN8 = D(29);
  const OID = await sendOffer(p, JAN8, 'Old Mill Taproom');
  await waitFor(() => sender.alerts.find((a) => /Gig offer: Old Mill Taproom/.test(a.title)), 'the offer alert');
  // Sam answers (Pat, who sent it, is already In), so three bandmates still owe an answer.
  await sp.reload(); await J.homeShows(sp, S.NAME);
  await sp.waitForSelector('#home-gigoffer .gof-ans[data-answer="in"]', { timeout: 15000 });
  await sp.click('#home-gigoffer .gof-ans[data-answer="in"]');
  await waitFor(async () => (await bandDocs(B, 'gigOffers'))[OID].answers[uid.sam], 'Sam\'s answer');
  await J.closeOverlays(sp);
  await p.waitForTimeout(1500);
  const alertsBefore = sender.alerts.length, remBefore = Object.keys(await bandDocs(B, 'reminders')).length;
  // Calendar ⋮ → Gig offers: the card shows the counts as text, with no buttons on it.
  await J.closeOverlays(p);
  await J.openTab(p, 'cal', '#calendar-hero');
  await p.click('#cal-viewbar .cal-more');
  await p.locator('#cal-more-menu [data-k="gigoffers"]').click();
  await p.waitForSelector('#reh-sheet .gof-list');
  const listCard = p.locator('#reh-sheet .gof-list .gof-card[data-offer-id="' + OID + '"]');
  await listCard.waitFor();
  await p.waitForTimeout(600);
  await shoot(p, 'leader-list-card');
  assert.equal(await listCard.locator('button').count(), 0, 'no buttons on a list card (no Nudge)');
  assert.match(flat(await listCard.innerText()), /2 of 5 answered Still to answer: Dana Reyes, Eli Brooks, Jo Marsh/);
  assert.equal(await listCard.getAttribute('role'), 'button');
  // A tap at the card's centre opens the offer, and nothing is sent.
  await listCard.click();
  await p.waitForSelector('#reh-sheet .gof-status .gof-card');
  await p.waitForTimeout(1500);
  assert.equal(sender.alerts.length, alertsBefore, 'no phone alert from opening it');
  assert.equal(Object.keys(await bandDocs(B, 'reminders')).length, remBefore, 'no reminder written');
  // Nudge is in the sheet and asks first.
  const nb = p.locator('#reh-sheet .gof-status .gof-nudge');
  assert.equal(flat(await nb.innerText()), '🔔 Nudge 3 bandmates');
  await nb.click();
  await p.waitForSelector('#app-confirm[style*="flex"]');
  const q = flat(await p.innerText('#app-confirm-card'));
  console.log('[GOD5 nudge question]', q);
  assert.match(q, /^Send a reminder to 3 bandmates\?/);
  assert.match(q, /They each get a phone alert asking them to answer this gig offer\./);
  // Not a delete: no red bin, no red button.
  const look = await p.evaluate(() => ({ icon: getComputedStyle(document.getElementById('app-confirm-icon')).backgroundColor, ok: getComputedStyle(document.getElementById('app-confirm-ok')).backgroundImage + getComputedStyle(document.getElementById('app-confirm-ok')).backgroundColor }));
  assert.ok(!/255, 71, 87/.test(look.icon), 'no red bin: ' + look.icon);
  assert.ok(!/(255, 71, 87|201, 32, 48|200, 35, 51)/.test(look.ok), 'no red button: ' + look.ok);
  await shoot(p, 'leader-nudge-question');
  await p.click('#app-confirm-cancel');
  await p.waitForTimeout(1500);
  assert.equal(sender.alerts.length, alertsBefore, 'Not now sends nothing');
  await nb.click();
  await p.waitForSelector('#app-confirm[style*="flex"]');
  await p.click('#app-confirm-ok');
  assert.match(await toastSays(p, /Reminder sent/), /^Reminder sent to /);
  const rem = await waitFor(() => sender.alerts.slice(alertsBefore).find((a) => /please answer/.test(a.title)), 'the reminder alert', 20000);
  const to = sender.alerts.slice(alertsBefore).filter((a) => /Old Mill Taproom/.test(a.title + a.message)).flatMap((a) => a.to).map(String).sort();
  assert.deepEqual(to, [uid.eli, uid.jo, uid.dana].map(String).sort(), 'only the bandmates who haven\'t answered: ' + rem.title);
  assert.deepEqual(pageErrors, []);
});
