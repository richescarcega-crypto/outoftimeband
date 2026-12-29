// Browser story TUT-PAYME (TUT-RECUT 26, from pay 16–21): the lesson "How to pay me", on Sam's phone, in template 2.
// It starts from the lesson band (lesson-band.mjs) on Monday Dec 21, 7:00 PM, two days after Pier Street Social:
// Harbor Street Band with its history, Rosa (the sub drummer) as a guest, and the gig's pay split as "Split the gig pay"
// shows ($1,200 less $150 expenses; Eli sat out; Sam 1.5 shares, $300; Rosa $150 flat).
// Sam: Home → Pay → ⋮ → How to pay me → their Venmo → Venmo, the way they like → Save. Only they and the band's owners
// and admins can see it. Pat (review r2-C, Dec 18: "Pat can now see how to pay you" is shown, not only said): Pay → Who’s
// owed → Sam → Settle up, where Sam's Venmo is "Open Venmo to pay $300.00" (PAY-NOT-IN-APP: the money moves in Venmo; ringed, not tapped: the next lesson,
// "Mark people paid, or report a pay mistake", goes on from here). The payout is the one "Split the gig pay" logs.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/pay-me/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history to Monday Dec 21 (songs, gigs, setlists, every earlier payout and payment, chat,
//     contacts) is written straight to the emulator database with admin access (lesson-band.mjs seedHistory); join
//     stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - Rosa joins off camera (J.join) and Pat makes her a guest off camera; the gig's pay is
//     logged through Split gig pay off camera, as in "Mark people paid" (the lessons before show those); the reasons are
//     picked with selectOption; Pat's phone is put on Pay off camera ("in Pay" is said);
//   - the phones' clock is set to Monday Dec 21, 7:00 PM by an init script (template 2's Thursday, moved on), in the
//     plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, CTX2, saveCut } from './tutorial-kit.mjs';
import { lessonBand, myPhoto, setInstruments, CAST, BANDS, PIER, D } from './lesson-band.mjs';
const BAND = BANDS.harbor.name;
// Monday after Pier Street Social (Sat Dec 19), 7:00 PM: the pay is split and settled.
const PAYDAY = D(11).ymd + 'T19:00:00-06:00';
const SUB_FOR = CAST.eli.name;   // Eli Brooks sat Pier Street Social out; Rosa covered

import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { tapToast, typeInLine } from './tutorial-calfind.mjs';
import { saveToast } from './tutorial-recut.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('pay-me', { v2: true });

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

test('TUT-PAYME How to pay me: Sam saves their Venmo as the way they like to be paid', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = clockScript(PAYDAY);
  const pat = await J.phone('TUTPM-pat', [], L.INIT + '\n' + init, L.VCTX);   // filmed at the end (review r2-C)
  await rollCamera(pat);
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTPM-sam', [], L.INIT + '\n' + init, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  // Dec 14: on a busy machine this phone's camera started ~3 s after the dark page (ROLL failed twice: video 2.7-3.8 s
  // short). Hold the dark page until the camera is rolling, then start the clock; VIDEO-OFFSET trims what's left.
  if (RECORD) { await sp.waitForTimeout(4000); sam.t0 = Date.now(); }
  // pay-me review (Dec 29): Sam saves a Venmo for the first time in this lesson, so Sam's past payments were by check,
  // not Venmo (opts.methods: this lesson only; other lessons keep the band's usual methods).
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { at: PAYDAY, methods: { sam: 'check' } });
  // Off camera, the story so far (as in "Mark people paid"): Rosa subs as a guest, and last Saturday's gig pay is
  // logged as "Split the gig pay" shows: $1,200 less $150 expenses, Eli sat out, Sam 1.5 shares ($300), Rosa $150 flat.
  const VENUE = PIER.venue;
  const rosa = await J.phone('TUTPM-rosa', [], init, CTX2);
  await J.join(rosa, await J.inviteLink(p), CAST.rosa.name, CAST.rosa.email, BAND);
  await myPhoto(J, rosa.page, 'rosa');
  await rosa.ctx.close();
  await setInstruments(J, p, 'harbor');   // Rosa's instrument too (Drums)
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const rosaRow = p.locator('#ml [data-mid]', { hasText: CAST.rosa.name }).first();
  await rosaRow.waitFor({ timeout: 15000 });
  await rosaRow.locator('.oot-pop-kebab').click();
  await p.click('.cal-ev-menu .mbr-role-item');
  await p.locator('#oot-roles .roles-row', { hasText: CAST.rosa.name }).locator('.roles-set[data-role="guest"]').click();
  await waitForToast(p, (t) => /^Role updated$/.test(t.text));
  await J.closeOverlays(p);
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  assert.equal(await p.inputValue('#pv'), VENUE, 'TRUTH: the most recent gig, Pier Street Social, is picked');
  await p.fill('#pg', '1200');
  await p.fill('#pe', '150');
  await p.locator('#pe').blur();
  await p.click('#pay-split .psx-change');
  const row = (n) => p.locator('#pay-split .psx-p', { hasText: n });
  await row(SUB_FOR).locator('label.psx-name').click();
  await row('Sam Okafor').locator('.psx-plus').click();
  await row('Sam Okafor').locator('.psx-plus').click();
  await row('Sam Okafor').locator('.psx-why').selectOption('Brought the PA / gear');
  await p.click('#pay-split .psx-addsub');
  await p.locator('#pay-split .psx-pickone', { hasText: 'Rosa Diaz' }).click();
  await row('Rosa Diaz').locator('.psx-flat').fill('150');
  await row('Rosa Diaz').locator('.psx-why').selectOption('Agreed flat rate');
  assert.equal(flat(await row('Sam Okafor').locator('.psx-amt').innerText()), '$300.00');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => new RegExp(VENUE + ' logged').test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  await J.openTab(p, 'pay', '#pay-balances .pb-owed');
  await J.openTab(sp, 'pay', '#pay-menu-btn');
  // TRUTH: Sam's phone has the new payout: his Pay log (Pay ⋮ → Pay log) has as many payouts as Pat's.
  const patLog = await p.locator('#pl .pay-log-row').count();
  console.log('[TUT-PAYME pay log]', patLog);
  assert.ok(patLog > 0);
  await sp.waitForFunction((n) => document.querySelectorAll('#pl .pay-log-row').length === n, patLog, { timeout: 15000 });
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);   // rule 7: the band's logo and photo on the filmed Home
  if (RECORD) await sp.waitForTimeout(6500);   // the "saved" toasts have gone

  let g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'hook');
  // Take-1 review (Dec 23): the Pay tab is ringed as "the Pay tab" is said, and stays ringed for the tap.
  // Take of Dec 29 (G RING-LATE 3.2 s): the Pay tab, what the line is about, is ringed from its start.
  if (RECORD) await R.spot(sam, sp.locator('#tb-pay'));
  await R.until(1, 0.3);
  R.say(sam, 'hook2');   // section 7: the tab introduced from Home, ringed while what it's for is said, then tapped
  await P.quick(sam, sp.locator('#tb-pay'));
  await sp.waitForSelector('#sc-pay.on #pay-menu-btn');
  R.say(sam, 'dots');
  await P.quick(sam, sp.locator('#pay-menu-btn'));
  const hpItem = sp.locator('#pay-action-sheet .songs-sheet-btn', { hasText: 'How to pay me' });
  await hpItem.waitFor({ state: 'visible' });
  // HELP-TAB-LESSONS (request 402): every tab's ⋮ now ends with Lessons for this tab.
  const items = sp.locator('#pay-action-sheet .songs-sheet-btn');
  const labels = await items.evaluateAll((els) => els.map((e) => e.querySelector('.songs-sheet-btn-label').innerText.trim()));
  assert.deepEqual(labels.filter((x) => !/^Send feedback/.test(x)), ['Pay log', 'My pay report', 'My paid-back requests', 'How to pay me', 'Past gigs', 'Share Pay log', 'Lessons for this tab']);
  // MENU LINE DROPPED (the bandleader, Dec 27): no menu line; the open menu is seen during the tap's own hold, then the
  // item is tapped (no extra wait: rule 14, no silence over 3.5 s).
  R.say(sam, 'open');
  await P.quick(sam, hpItem);
  await sp.waitForSelector('#oot-pay-handles .hp-venmo');
  assert.match(flat(await sp.innerText('#oot-pay-handles')), /Only you and the band’s owners and admins can see this\./);
  R.say(sam, 'type');
  // Rich's rule: the four fields the line names, ringed in order, before typing in the first.
  // Request 88: the rings don't wait for the line's end (showEach does), so the typing that follows lands inside the line.
  // Take-4 review: fixed 0.6 s steps ran ahead of the words; each field is now ringed on its own word.
  if (RECORD) {
    // Take 2 of Dec 29 (W RING-BRIEF 0.5 and 0.6 s): one ring per field, each on its own word, came and went too fast.
    // The four fields the line names, each with its label, are ringed together from the line's start until "a Venmo".
    const box = await sp.evaluate(() => { const rs = ['.hp-venmo', '.hp-cashapp', '.hp-paypal', '.hp-zelle'].map((c) => document.querySelector('#oot-pay-handles ' + c).closest('label').getBoundingClientRect());
      const x = Math.min(...rs.map((r) => r.left)), y = Math.min(...rs.map((r) => r.top)), r2 = Math.max(...rs.map((r) => r.right)), b2 = Math.max(...rs.map((r) => r.bottom)); return { x, y, width: r2 - x, height: b2 - y }; });
    await sp.evaluate((r) => window.__spot(r), box); R.commit(true);
  }
  // pay-me timing review (4e0ee6c1, 22.6 s): the four boxes stay ringed until "Zelle" has ended; the Venmo box is then
  // ringed with its own line, at least 0.5 s before the first key.
  await R.settle();
  R.say(sam, 'type2');
  if (RECORD) { await R.spot(sam, sp.locator('#oot-pay-handles .hp-venmo')); await RR.untilWord(sam, 'type2', ' Sam types'); await sp.waitForTimeout(300); }
  await sp.locator('#oot-pay-handles .hp-venmo').click();
  await typeInLine(R, L, sam, '#oot-pay-handles .hp-venmo', '@sam-okafor-bass');
  // What was typed, held and ringed. Take-8 review: showEach takes its ring down at the end, and the dim lifted for 0.6 s
  // before the I prefer row's ring; the ring now stays up until that one replaces it.
  if (RECORD) await R.spot(sam, sp.locator('#oot-pay-handles .hp-venmo'));
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  // Take-7 review: unspotting here lifted the dim for 0.6 s; the I prefer row's ring (next line) replaces it instead.
  // Request 163: "Pick your preferred way to be paid. In this example, tap Venmo." (the row isn't read out).
  const pref = sp.locator('#oot-pay-handles .hp-prefer button');
  assert.deepEqual(await pref.evaluateAll((bs) => bs.map((b) => b.innerText.trim())), ['Venmo', 'Cash App', 'PayPal', 'Zelle', 'Cash', 'Check']);
  await sp.locator('#oot-pay-handles .hp-venmo').blur();   // take-4 review: its focus outline read as a second ring
  R.say(sam, 'prefer');
  // Take-4 review: the I prefer row is ringed while it's named, then Venmo for the tap.
  if (RECORD) { await R.spot(sam, sp.locator('#oot-pay-handles .hp-prefer')); await RR.untilWord(sam, 'prefer', ' In this example'); }
  await P.quick(sam, sp.locator('#oot-pay-handles .hp-prefer button[data-m="venmo"]'));
  assert.equal(await sp.getAttribute('#oot-pay-handles .hp-prefer button[data-m="venmo"]', 'aria-pressed'), 'true');
  // SILENCE (pay-me takes, Dec 13: 5.5 s between "Tap Venmo." and "Tap Save."): the change is said while the pick is ringed.
  R.say(sam, 'prefer3');
  if (RECORD) await R.spot(sam, sp.locator('#oot-pay-handles .hp-prefer button[data-m="venmo"]'));
  await R.settle();   // the line's end + 0.8 s
  if (RECORD) await R.unspot(sam);
  R.say(sam, 'save');
  // Take-1 review: the sentence the line quotes is ringed while it's said, then Save for the tap.
  if (RECORD) await R.spot(sam, sp.locator('#oot-pay-handles .onb-muted', { hasText: 'Only you and the band' }).first());
  await RR.untilWord(sam, 'save', ' your payment');   // take-6/7 reviews: Save ringed from "see this", so its 1 s ring ends with "Tap Save"
  // Check S (Dec 29): Save is cut from the press to the saved screen with its note up (the sheet gone), and the note's
  // line starts as it shows, ringed, and checked still up at the line's end (saveToast; TOAST LINE, Rich, Dec 13).
  R.earlyNextTap(0.1, 'TAP_EARLY: take of Dec 29, F +0.16 s');
  { const h = { g };
    await saveToast(R, P, sam, h, '#oot-pay-handles .hp-save', 'Save', 'saved', /^Saved: how to pay you$/, () => !document.getElementById('oot-pay-handles'), null, undefined, { offEarly: 0.35 });   // review 42.4 s: ring gone before the note fades
    g = h.g; }
  R.seg.end(g, sam);   // take-1 review: no extra hold here (4 s went by with no words)

  // ── Pat's phone (review r2-C): where the bandleader sees how to pay Sam. On Pay already (off camera, said "in Pay"). ──
  await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed');
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^💵 4 bandmates to pay \$850\.00 ›$/);   // not Pat's own $200 (PAY-OWED-SELF)
  if (RECORD) await p.waitForTimeout(1500);   // the short-videos lane (Dec 29): a scene starting under ~1 s after off-camera work can show its end; 1.5 s off camera
  const h2 = { g: R.seg.start(pat, 'pat') };
  // pay-me timing review (2a742985, 0:42.7): Pat's phone came in 0.7 s before "On Pat's phone" (and a 3.1 s quiet). The line
  // now starts with the segment; the hold the kit's VIDEO-DRIFT check needs runs under the words.
  R.say(pat, 'pat');
  await P.hold(pat, 1200);   // the kit's VIDEO-DRIFT check needs ~1.2 s after a segment starts (600 failed take 3)
  // Take-7 review: "in Pay" rings the Pay tab, then Who's owed for the tap.
  // pay-me timing review (2a742985, 0:43): the "y" of Pay was 1-2 px from the ring; it gets the room Sam's has.
  if (RECORD) { // Take 2 of 4024a4f5 (D, off the screen): the tab runs to the screen's foot (850), with the label's "y" drawn to 840.
    // Measured there: the tab's icon and label are ringed as one box that ends 3 px under the label's text, so the ring
    // clears the "y" by 3 px or more and stays on screen (the ring is drawn 5 px outside its box). With no room for that,
    // the plain ring of 2a742985 (1-2 px, a small note in its review).
    const payBox = await p.locator('#tb-pay').evaluate((el) => { const t = el.getBoundingClientRect(); let top = Infinity, bot = -Infinity;
      for (const n of el.querySelectorAll('*')) { const r = n.getBoundingClientRect(); if (r.width && r.height) { top = Math.min(top, r.top); } }
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (!n.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(n); const r = rg.getBoundingClientRect(); bot = Math.max(bot, r.bottom); top = Math.min(top, r.top); }
      const bottom = Math.min(bot + 3, innerHeight - 7);
      return { ok: bottom >= bot + 3, x: t.left + 3, y: Math.max(t.top + 2, top - 4), width: t.width - 6, height: bottom - Math.max(t.top + 2, top - 4), tab: [t.top, t.bottom], text: bot, screen: innerHeight }; });
    console.log('[TUT-PAYME pat pay tab]', JSON.stringify(payBox));
    if (payBox.ok) { await p.evaluate((b) => window.__spot(b), payBox); R.commit(true); } else await R.spot(pat, p.locator('#tb-pay'));
    // Coordinator's words (Dec 29): the row is ringed from "4 bandmates to pay" through the tap.
    await RR.untilWord(pat, 'pat', ' 4 bandmates'); await R.spot(pat, p.locator('#pay-balances .pb-toggle')); }
  await P.tap(pat, '#pay-balances .pb-toggle', '4 bandmates to pay', '#pay-balances .pb-owed .pb-who');   // PAY-REWORK: the owed notice
  await p.waitForSelector('#oot-pay-owed .po-row');
  // pay-me words-and-facts review (4e0ee6c1): Sam's row ($300.00) is ringed for all of "Tap Sam Okafor, who is owed $300."
  const samRow = p.locator('#oot-pay-owed .po-row', { hasText: 'Sam Okafor' });
  assert.match(flat(await samRow.innerText()), /^Sam Okafor \$300\.00/);
  // pay-me timing review (4e0ee6c1, 56.5-58.8 s): Settle up was ringed under the sheet's "more below" fade and arrow. In the
  // pause before "Tap Settle up." the sheet scrolls smoothly to its very end, and the ring waits until the fade is gone.
  // (The earlier reviews: no ring is up while the list moves.)
  const toEnd = async (inner) => {
    if (!RECORD) return;
    await p.evaluate(() => window.__spot(null, true)); R.commit(true);
    const more = await p.locator(inner).evaluate((el) => { const sh = el.closest('.oot-action-sheet') || el.closest('[class*="sheet"]'); if (!sh) return 'no sheet';
      sh.scrollTo({ top: sh.scrollHeight, behavior: 'smooth' }); return sh.className; });
    await p.waitForFunction((inner) => { const el = document.querySelector(inner), sh = el && el.closest('.oot-action-sheet');
      return !sh || (!sh.classList.contains('oot-more-below') && sh.scrollHeight - sh.clientHeight - sh.scrollTop <= 1); }, inner, { timeout: 5000 });
    await p.waitForTimeout(350);   // the fade's own transition
    console.log('[TUT-PAYME to end]', inner, more);
  };
  R.say(pat, 'patsam');
  // TS-QUIET-AUDIO (take 5: 3.7 s of quiet before "Pat taps Settle up."): the scroll to the sheet's end replaces the
  // tap's usual 2 s hold, after a 0.6 s beat on the sheet as it opens.
  R.afterNextTap(async () => { await p.waitForSelector('#oot-pay-person .pp-settle'); if (RECORD) await p.waitForTimeout(600); await toEnd('#oot-pay-person .pp-settle'); });
  await P.quick(pat, samRow);
  await p.waitForSelector('#oot-pay-person .pp-settle');
  assert.equal(flat(await p.innerText('#oot-pay-person .pp-settle')), 'Settle up $300.00');
  R.say(pat, 'patsettle');   // the button reads "Settle up $300.00" (asserted above)
  await P.quick(pat, p.locator('#oot-pay-person .pp-settle'));
  const link = p.locator('#oot-pay-mark .pm-link[data-m="venmo"]');
  await link.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(flat(await link.innerText()), 'Open Venmo to pay $300.00', 'Sam\'s Venmo, as Sam just saved it, offered to Pat');
  // The link holds Sam's Venmo username and the amount (js/oot-pay-ledger.js payLinks), as the line says.
  const url = await link.getAttribute('data-url');
  assert.match(url, /^https:\/\/venmo\.com\/sam-okafor-bass\?txn=pay&amount=300(\.00)?&note=/, url);
  console.log('[TUT-PAYME venmo link]', url);
  // SHORTCUT (named in the report): Venmo isn't opened. window.open is stubbed on Pat's page, so the film stays in GigLine
  // and shows the question the app puts up when Pat comes back; the URL it would open is checked above.
  await p.evaluate(() => { window.__opened = []; window.open = function (u) { window.__opened.push(u); return null; }; });
  await toEnd('#oot-pay-mark .pm-link[data-m="venmo"]');
  R.say(pat, 'patvenmo');
  await P.quick(pat, link);
  assert.deepEqual(await p.evaluate(() => window.__opened), [url], 'the tap asked for Venmo with Sam and the amount');
  const yes = p.locator('#oot-pay-mark .pm-yes');
  await yes.waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(flat(await yes.innerText()), 'Yes, mark paid (Venmo)');
  assert.match(flat(await p.innerText('#oot-pay-mark .pm-ask-q')), /^Did the payment go through\?$/);
  await toEnd('#oot-pay-mark .pm-yes');
  R.say(pat, 'patyes');
  // TAKE-QA S. Take 6's timing review (022023a2, frames 2232-2233): between the tap and "all square", Sam's old sheet
  // ("Settle up $300.00") showed for two frames, so take 4's noSaveCut reason was wrong. The film now cuts from the press
  // to Sam's updated sheet with the Paid note up (saveCut), waiting off camera.
  saveCut(R, pat, h2, () => { const t = document.getElementById('app-toast'), s = document.getElementById('oot-pay-person');
    return !!t && t.getClientRects().length > 0 && /^Paid: Sam Okafor/.test(t.textContent.trim()) && !!s && /is all square/.test(s.innerText) && !/Settle up \$300/.test(s.innerText) && !document.querySelector('#oot-pay-mark .pm-yes'); });
  await P.quick(pat, yes);
  // The app's own result: the sheet closes and a note says the payment is recorded; Sam's balance is then $0.
  const paidNote = await waitForToast(p, (t) => /^Paid: Sam Okafor \$300\.00 · Venmo$/.test(t.text)).catch((e) => 'no toast: ' + e.message);
  console.log('[TUT-PAYME after yes]', JSON.stringify(paidNote), JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.oot-action-sheet, [id^="oot-pay-"]')].filter((e) => e.offsetParent).map((e) => e.id + ':' + e.innerText.replace(/\s+/g, ' ').slice(0, 160)))));
  // PAY-NOT-IN-APP (the bandleader, Dec 27): said plainly that the money moves in Venmo and GigLine only keeps track.
  R.say(pat, 'patnever');
  const result = p.locator('#oot-pay-person').getByText(/is all square/).first();   // the app's own result after Yes (plain run of a82769a1)
  if (RECORD && await result.isVisible().catch(() => false)) await R.spot(pat, result); else if (RECORD) R.noResultRing('patnever', 'what GigLine does, not a thing on screen');
  await R.settle();
  if (RECORD) await R.unspot(pat);
  // Request 480 (S9, 1:12): the UP NEXT card (a fixed band a third of the way down, as in every lesson) came in over this
  // note 0.6 s after its line. The note now stays in view, unringed, for a beat before the closing line.
  if (RECORD) await p.waitForTimeout(1000);
  // pay-me timing review (2a742985, UP NEXT): the card left "through." showing under it. The screen fades to the
  // backdrop as the closing line starts, with the card (0.3 s), so the card sits on a clear screen; the poster is from before.
  if (RECORD) await p.evaluate(() => { const v = document.createElement('div'); v.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:#071226;opacity:0;transition:opacity .3s linear;pointer-events:none'; document.body.appendChild(v); requestAnimationFrame(() => { v.style.opacity = '1'; }); });
  await R.closing(pat, 'next');
  R.seg.end(h2.g, pat);
  R.allQuotedChecked();
  console.log('[TUT-PAYME taps]', JSON.stringify(P.taps()));

  // What it left behind: Sam's Venmo, preferred.
  const B = bands.harbor;
  const handles = Object.values(await listDocs(testEnv, `bands/${B}/payHandles`));
  assert.deepEqual(handles.map((h) => [h.venmo, h.prefer]), [['sam-okafor-bass', 'venmo']]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vs = RECORD ? await sp.video().path() : null, vp = RECORD ? await p.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(sam, vs, closedAt, { marked: true });   // the drift markers decide (Sam idles through Pat's part, and an idle phone can lose its tail)
  if (RECORD) keepTake(L, { sam: vs, pat: vp }, R);
  if (RECORD) console.log('[TUT-PAYME cut]', JSON.stringify(cut2(L, { sam: vs, pat: vp }, R.cues, R.segs, R.zooms)));
});
