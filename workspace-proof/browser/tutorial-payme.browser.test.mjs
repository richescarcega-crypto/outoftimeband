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
import { RECORD, lesson, recorder, cut2, flat, clockScript, CTX2 } from './tutorial-kit.mjs';
import { lessonBand, myPhoto, setInstruments, CAST, BANDS, PIER, D } from './lesson-band.mjs';
const BAND = BANDS.harbor.name;
// Monday after Pier Street Social (Sat Dec 19), 7:00 PM: the pay is split and settled.
const PAYDAY = D(11).ymd + 'T19:00:00-06:00';
const SUB_FOR = CAST.eli.name;   // Eli Brooks sat Pier Street Social out; Rosa covered

import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { tapToast, typeInLine } from './tutorial-calfind.mjs';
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
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { at: PAYDAY });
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

  const g = R.seg.start(sam, 'sam');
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
    await RR.untilWord(sam, 'type', ' a Venmo');
    await R.unspot(sam);   // take-7 review: Zelle is held through the pause; Venmo is tapped as "a Venmo" is said
  }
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
  await RR.untilWord(sam, 'save', ' see this');   // take-6/7 reviews: Save ringed from "see this", so its 1 s ring ends with "Tap Save"
  await tapToast(R, sam, '#oot-pay-handles .hp-save', 'Save', 'saved', /^Saved: how to pay you$/, P);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  R.seg.end(g, sam);   // take-1 review: no extra hold here (4 s went by with no words)

  // ── Pat's phone (review r2-C): where the bandleader sees how to pay Sam. On Pay already (off camera, said "in Pay"). ──
  await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed');
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^💵 4 bandmates to pay \$850\.00 ›$/);   // not Pat's own $200 (PAY-OWED-SELF)
  if (RECORD) await p.waitForTimeout(800);
  const g2 = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the kit's VIDEO-DRIFT check needs ~1.2 s after a segment starts (600 failed take 3)
  R.say(pat, 'pat');
  // Take-7 review: "in Pay" rings the Pay tab, then Who's owed for the tap.
  if (RECORD) { await R.spot(pat, p.locator('#tb-pay')); await RR.untilWord(pat, 'pat', ' Pat taps'); }
  await P.tap(pat, '#pay-balances .pb-toggle', '4 bandmates to pay', '#pay-balances .pb-owed .pb-who');   // PAY-REWORK: the owed notice
  await p.waitForSelector('#oot-pay-owed .po-row');
  R.say(pat, 'patsam');
  await P.quick(pat, p.locator('#oot-pay-owed .po-row', { hasText: 'Sam Okafor' }));
  await p.waitForSelector('#oot-pay-person .pp-settle');
  assert.equal(flat(await p.innerText('#oot-pay-person .pp-settle')), 'Settle up $300.00');
  R.say(pat, 'patsettle');   // the button reads "Settle up $300.00" (asserted above)
  // Take-2 review: "Sam is owed $300" rings what says so, then Settle up for the tap.
  if (RECORD) await R.spot(pat, p.locator('#oot-pay-person').getByText(/^Band owes Sam Okafor/).first());
  await RR.untilWord(pat, 'patsettle', ' Pat taps');
  R.earlyNextTap(0.08, 'TAP_EARLY: take of Dec 29, F +0.15 s');   // take of Dec 29 (F +0.15 s)
  await P.quick(pat, p.locator('#oot-pay-person .pp-settle'));
  const link = p.locator('#oot-pay-mark .pm-link[data-m="venmo"]');
  await link.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(flat(await link.innerText()), 'Open Venmo to pay $300.00', 'Sam\'s Venmo, as Sam just saved it, offered to Pat');
  R.say(pat, 'patvenmo');   // ringed, not tapped (it opens the Venmo app; the next lesson goes on from here)
  await R.showEach(pat, [link], 1500);
  await R.settle();
  // PAY-NOT-IN-APP (the bandleader, Dec 27): said plainly that the money moves in Venmo and GigLine only keeps track.
  R.say(pat, 'patvenmo2');
  await R.showEach(pat, [p.locator('#oot-pay-mark .pm-never')], 1500);
  await R.settle();
  // Request 480 (S9, 1:12): the UP NEXT card (a fixed band a third of the way down, as in every lesson) came in over this
  // note 0.6 s after its line. The note now stays in view, unringed, for a beat before the closing line.
  if (RECORD) await p.waitForTimeout(1000);
  await R.closing(pat, 'next');
  R.seg.end(g2, pat);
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
