// Browser story TUT-PAY (recut TUT-RECUT 25, from pay 1–15 and sub-gig's flat fee): the lesson "Split the gig pay", on
// Pat's phone, in template 2. It starts from the lesson band (lesson-band.mjs) on Monday Dec 21, 7:00 PM: Harbor Street
// Band with its history (every earlier gig paid out), last Saturday's Pier Street Social (Dec 19) at Pier Street Hall,
// and Rosa, the band's sub drummer, as a guest (she covered for Eli, who was at his sister's wedding).
// Pat: Home → Pay → New pay entry → Split gig pay → the form has picked the gig and filled its venue → $1,200 gross and
// $150 expenses → Change → Eli didn't play (clear Eli's check mark) → Sam brought the sound gear (+ + : 1.5 shares) and why → check Rosa →
// Flat amount → $150 and why → Add → Pay log → the gig → each person's pay and why; Edit payout is pointed at.
// How to pay me and Settle up are the next two lessons.
//
// It also proves PAY-GIG: pay is logged against the gig (its date and id), and a missing venue or amount says so;
// PAY-FIX: an owner or admin can edit or remove a payout, a musician can't.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/pay/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history to Dec 21 (songs, gigs, setlists, every earlier payout and payment, chat,
//     contacts) is written straight to the emulator database with admin access (lesson-band.mjs seedHistory); join
//     stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Eli, Jo, Dana
//     and Maya join on phones that are closed straight after; Rosa joins off camera (J.join) and Pat makes her a guest
//     off camera (Mates → her ⋮ → Change role… → Guest: the lesson "Bring in a sub for a gig");
//   - the art and profile photos are given to the app's pickers with setInputFiles, off camera;
//   - the phones' clock is set to Monday Dec 21, 7:00 PM by an init script (template 2's Thursday, moved on), in the
//     plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - the reasons are picked with selectOption (a phone shows its own list for the menu);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
//   - footage only (page code): the ring follows Gross pay while the form moves (follow()); the sheet is glided by setting
//     its scroll position each frame (glide(), a person would swipe): the totals clear of the bottom fade with the ring
//     moving on Rosa's reason, and Add a sub, Add and Edit payout into view before they're ringed; filming waits for
//     Home's tagline to turn; the plain run puts the kit's ring up itself (FOOTAGE2) to prove it stays on Gross pay and
//     on Rosa's reason through the glide.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, CTX2, FOOTAGE2 } from './tutorial-kit.mjs';
import { lessonBand, myPhoto, setInstruments, CAST, BANDS, PIER, D } from './lesson-band.mjs';
const BAND = BANDS.harbor.name;
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { typeInLine } from './tutorial-calfind.mjs';
import { artShows, paced } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('pay', { v2: true });
// Last Saturday's gig, from the Monday after (the lesson band's PAYDAY: D(11), 7:00 PM).
const PAYDAY = D(11).ymd + 'T19:00:00-06:00';
const GIG = PIER.name, VENUE = PIER.venue, DATE = D(9).ymd, SHORT = 'Sat, Dec ' + PIER.day;
const SUB_FOR = CAST.eli.name;   // Eli Brooks sat this one out; Rosa covered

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

/** Take-9 review: wait until the words before `before` in line `id` are said (the next thing is ringed on its word).
 *  `pad` (s): take-12 review, a money word ("$200.") is measured ending ~0.33 s before it's heard to end. */
async function untilWord(L, R, id, before, pad = 0) {
  const i = L.LINE[id].text.indexOf(before); assert.ok(i > 0, `"${id}" says "${before}"`);
  const t = L.wordEnd ? L.wordEnd(id, i) : null;
  await R.until(((t != null ? t : L.dur(id) * i / L.LINE[id].text.length) + pad) / L.dur(id), 0);
}

/** Footage only (page code, not something a person does): keep the gold ring (#__spot, the kit's window.__spot) on the
 *  element `loc` every frame while the layout moves under it: a ResizeObserver on its sheet (runs after layout, before
 *  paint), any scroll, and each animation frame. Take-12 review: the first Gross pay digit grows the form and the ring
 *  sat 7 frames on the Expenses label. `follow(p, null)` stops it (always before the ring moves to something else). */
async function follow(p, loc) {
  if (!loc) return p.evaluate(() => { if (window.__ootFollowStop) window.__ootFollowStop(); window.__ootFollowStop = null; });
  await loc.evaluate((el) => {
    if (window.__ootFollowStop) window.__ootFollowStop();
    let on = true, raf = 0;
    const put = () => { if (on && el.isConnected && window.__spot && document.getElementById('__spot')) window.__spot(el.getBoundingClientRect()); };
    const ro = new ResizeObserver(put);
    for (let n = el; n && n !== document.body; n = n.parentElement) ro.observe(n);
    addEventListener('scroll', put, true);
    const tick = () => { put(); raf = requestAnimationFrame(tick); }; tick();
    window.__ootFollowStop = () => { on = false; ro.disconnect(); removeEventListener('scroll', put, true); cancelAnimationFrame(raf); };
  });
}
/** Two animation frames: the layout a keystroke started has been painted. */
const frames2 = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Footage only (page code; a person would swipe): glide `loc`'s scroll area so `loc` sits at least `margin` px inside
 *  its visible part (clear of the sheet's 52 px bottom fade), eased over `ms`. The scroll position is set by this code
 *  every animation frame and, when `ring` is given, the gold ring is put on `ring` in the same frame, so the ring and
 *  the content move together and the dim never lifts. Take-13 review: a smooth scrollBy ran on its own; its scrollTop
 *  read the same three frames running before it had finished, the follow loop stopped, and the ring and dim cut-out sat
 *  ~9 frames on other rows while the sheet went on scrolling. Take-13 review too: the kit's scrollIntoViewIfNeeded
 *  jumped one frame to show Add and Edit payout; a glide first leaves nothing for it to do. Returns the px moved. */
async function glide(p, loc, { ring = null, ms = 300, margin = 64 } = {}) {
  const ringEl = ring ? await ring.elementHandle() : null;
  try {
    return await loc.evaluate((el, [ringEl, ms, margin]) => {
      let sc = el.parentElement;
      for (; sc && sc !== document.body; sc = sc.parentElement) { const o = getComputedStyle(sc).overflowY; if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 1) break; }
      if (!sc || sc === document.body) sc = document.scrollingElement;
      const view = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect(), r = el.getBoundingClientRect();
      let dy = r.bottom > view.bottom - margin ? r.bottom - (view.bottom - margin) : r.top < view.top + margin ? r.top - (view.top + margin) : 0;
      const s0 = sc.scrollTop;
      dy = Math.max(-s0, Math.min(sc.scrollHeight - sc.clientHeight - s0, dy));
      if (Math.abs(dy) < 1) return 0;
      const put = () => { if (ringEl && ringEl.isConnected && window.__spot && document.getElementById('__spot')) window.__spot(ringEl.getBoundingClientRect()); };
      return new Promise((done) => {
        let t0 = null;
        const f = (now) => {
          if (t0 == null) t0 = now;
          const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          sc.scrollTo({ top: s0 + dy * e, behavior: 'instant' });
          put();
          if (k < 1) requestAnimationFrame(f); else done(Math.round(dy));
        };
        requestAnimationFrame(f);
      });
    }, [ringEl, ms, margin]);
  } finally { if (ringEl) await ringEl.dispose(); }
}
/** Is the kit's ring (#__spot) on `loc`'s box (outside it on every side, 1 to 9 px: the kit trims its 7 px where words sit close)? → { ok, ring, box } */
const ringOnBox = (loc) => loc.evaluate((b) => {
  const a = document.getElementById('__spot');
  if (!a) return { ok: false, why: 'no ring' };
  const r = a.getBoundingClientRect(), g = b.getBoundingClientRect();
  const ix = Math.max(0, Math.min(r.right, g.right) - Math.max(r.left, g.left)), iy = Math.max(0, Math.min(r.bottom, g.bottom) - Math.max(r.top, g.top));
  const gaps = [g.top - r.top, r.bottom - g.bottom, g.left - r.left, r.right - g.right];
  return { ok: ix * iy >= 0.95 * g.width * g.height && gaps.every((x) => x >= 1 && x <= 9), ring: [r.left, r.top, r.width, r.height].map(Math.round), box: [g.left, g.top, g.width, g.height].map(Math.round) };
});

test('TUT-PAY Split the gig pay: Pat splits last Saturday\'s gig (Eli sat out, Sam 1.5 shares and why, Rosa a flat fee) and opens the payout', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const init = clockScript(PAYDAY);
  const pat = await J.phone('TUTPAY-pat', [], L.INIT + '\n' + init, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTPAY-sam', [], init, CTX2);   // not filmed in this lesson
  const sp = sam.page;
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { at: PAYDAY });
  // Off camera: Rosa joins and is made a guest; she plays drums (the band's sub drummer).
  const rosa = await J.phone('TUTPAY-rosa', [], init, CTX2);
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
  await waitForToast(p, (t) => /^Role updated$/);
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  // TRUTH: on Monday Dec 21, Home's next gig is New Year's Eve (Pier Street Social was last Saturday).
  await p.waitForFunction(() => /New Year's Eve/.test((document.querySelector('#oot-twin .oot-pill-gig') || {}).textContent || ''), null, { timeout: 15000 });
  await artShows(p);   // rule 7: the band's logo and photo on the filmed Home
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone
  // Take-12 review: the NO GIG BOOKED pill's tagline rotates every 10 s (js/oot-app.js OOT_NO_GIG_LINES, from the clock)
  // and turned over 0.6 s into the video. Filming starts just after it turns, so it holds still for the ~9 s on Home.
  if (RECORD) {
    const line = () => p.getAttribute('#oot-twin .oot-pill-gig .op-m', 'data-line').catch(() => null);
    const was = await line();
    if (was != null) await p.waitForFunction((w) => { const m = document.querySelector('#oot-twin .oot-pill-gig .op-m'); return !m || m.getAttribute('data-line') !== w; }, was, { timeout: 12000 }).catch(() => {});
    await p.waitForTimeout(150);
  }

  // ── Pat splits the gig's pay. ──
  const g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.settle();
  R.say(pat, 'hookmoney');   // PAY-NOT-IN-APP (Dec 27): the money moves in Venmo or Cash App; GigLine keeps track
  await R.until(1, 0.3);
  R.say(pat, 'hook2');   // section 7: the tab introduced from Home, ringed while what it's for is said, then tapped
  await P.quick(pat, p.locator('#tb-pay'));
  await p.locator('#pay-menu-btn').waitFor();
  // The lesson band's pay log (Pay ⋮ → Pay log since PAY-REWORK) already has the past gigs' entries; this split adds one.
  await p.waitForFunction(() => document.querySelectorAll('#pl .pay-log-row').length > 0, null, { timeout: 15000 });
  const LOG0 = await p.locator('#pl .pay-log-row').count();
  assert.ok(LOG0 > 0, 'TRUTH: the pay log has the past gigs');
  const money = (t) => Number(flat(t).replace(/[^0-9.]/g, ''));
  const CUT0 = money(await p.innerText('#mc2'));   // Pat's cut from the past gigs
  // TRUTH: every earlier gig is paid out, so nobody is owed before this payout.
  assert.doesNotMatch(flat(await p.innerText('#pay-balances')), /owed \$[1-9]/i);
  // PAY-REWORK (Dec 26): the card counts this year's payouts, not "/ 5 members" (PAY-YOURCUT-LABEL).
  assert.match(flat(await p.innerText('#cs')), /^\d+ payouts?\b/);
  R.say(pat, 'new');
  await P.tap(pat, '#sc-pay button.ab', 'New transaction');   // PAY-REWORK: "+ New transaction" opens "What kind of transaction?"
  await p.waitForSelector('#pay-more .pay-new-split', { state: 'visible' });
  const entries = p.locator('#pay-more button');
  assert.deepEqual(await entries.evaluateAll((bs) => bs.map((b) => b.querySelector('b').innerText.trim())), ['Split gig pay', 'Reimbursement', 'Other income']);
  // MENU LINE DROPPED (the bandleader, Dec 27): no menu line; the open menu is seen during the tap's own hold, then the
  // item is tapped (no extra wait: rule 14, no silence over 3.5 s).
  R.say(pat, 'split');
  // DEAD-AIR (Dec 13 re-take, 4.0 s): the form's own arrival ends the hold, not 2 s.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' }); await p.waitForTimeout(400); });
  await P.tap(pat, '#pay-more .pay-new-split', 'Split gig pay', '#pay-more .pay-new-split b');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  // PAY-GIG: the form starts on the gig, its venue filled in.
  assert.equal(await p.inputValue('#pv'), VENUE);
  const gigOpts = await p.$$eval('#pgig option', (o) => o.map((x) => x.textContent));
  console.log('[TUT-PAY gig options]', JSON.stringify(gigOpts));
  assert.equal(await p.$eval('#pgig', (s) => s.options[s.selectedIndex].textContent), VENUE + ' · ' + SHORT, 'TRUTH: the most recent gig, last Saturday\'s, is picked');
  R.say(pat, 'split2');
  // Take-9 review: the gig ringed until "gig" ends, then the venue for "fills in the venue" (it jumped 0.6 s early).
  if (RECORD) {
    await R.spot(pat, p.locator('#pgig'));
    await untilWord(L, R, 'split2', ' and fills');
    await R.spot(pat, p.locator('#pv'));
    await R.untilWords(0.4);
    await R.unspot(pat);
  }
  await R.settle();   // DEAD-AIR (Dec 13 review): 0.8 s after the line, not 2 s
  R.say(pat, 'amounts');
  // Take-10 review: each amount typed under its ring as it's named (gross on "the gig paid", expenses on "expenses"),
  // with no ring bouncing back after; the expenses box stays ringed to the line's end.
  // Take-11 review: the first digit grows the form (the totals card appears under "Split equally · 5 players, $0.20
  // each") and the centred sheet moves up ~35 px. Take-12 review: re-ringing 150 ms later still left the ring 7 frames
  // on the Expenses label. Now the ring follows the box every frame (follow(), footage only) from when it goes up until
  // the box is blurred, so it is never on another control; the box stays ringed through "the gig paid".
  // The plain run proves it too: it puts the kit's ring up (FOOTAGE2's window.__spot, footage-only page code) and
  // checks it is on the box two frames after the first digit.
  const gross = p.locator('#pg');
  if (!RECORD) { await p.addScriptTag({ content: FOOTAGE2 }); await gross.scrollIntoViewIfNeeded(); await gross.evaluate((e) => window.__spot(e.getBoundingClientRect())); }
  await R.spot(pat, gross);
  await follow(p, gross);
  await untilWord(L, R, 'amounts', ' the gig paid');
  const before1 = await gross.boundingBox();
  await R.type(pat, gross, '1', 40);
  await frames2(p);
  const ringOn = await ringOnBox(gross);
  console.log('[TUT-PAY gross ring]', JSON.stringify({ moved: Math.round(before1.y - (await gross.boundingBox()).y), ...ringOn }));
  assert.ok(ringOn.ok, 'TAKE-12: the ring is on Gross pay right after its first digit grows the form: ' + JSON.stringify(ringOn));
  if (!RECORD) { await follow(p, null); await p.evaluate(() => window.__spot(null)); }
  await R.type(pat, gross, '200', 40);
  await untilWord(L, R, 'amounts', ', and any');
  await follow(p, null);
  await gross.blur();
  if (RECORD) await R.spot(pat, p.locator('#pe'));
  await untilWord(L, R, 'amounts', ' expenses');
  await R.type(pat, '#pe', '150', 40);
  await p.locator('#pe').blur();
  if (RECORD) { await R.untilWords(0.3); await R.unspot(pat); }
  await R.settle();   // DEAD-AIR (Dec 13 review): 0.8 s after the line, not 2 s
  R.say(pat, 'change');
  assert.equal(flat(await p.innerText('#pay-split [data-split-line]')), 'Split equally · 5 players');
  // Take-9 review: "splits equally among the 5 players" is said over its own words, ringed; then Change.
  // Take-13 review: a ring on the headline alone cut through "$210.00 each" under it; the ring is on both lines.
  if (RECORD) { await R.spot(pat, p.locator('#pay-split .psx-head .psx-what')); await untilWord(L, R, 'change', ' To adjust'); }
  await P.tap(pat, '#pay-split .psx-change', 'Change');
  const row = (n) => p.locator('#pay-split .psx-p', { hasText: n });
  // Silence gate (3.5 s; the Dec 13 take had 4.3–4.5 s here): a tap whose result is ringed next holds 0.5 s, not the usual
  // 2 s, and a ring after a line has ended doesn't wait for it.
  const quickNow = (loc) => { if (RECORD) R.afterNextTap(() => p.waitForTimeout(500)); return P.quick(pat, loc); };
  // Take-10 review: P.pick dropped the ring at the pick and ringNow brought it back (a dim flicker, the value unheld).
  // The select is ringed, picked as the line's words end, and held ringed 1.5 s with no gap.
  // Take-11 review: `keep` leaves the ring up, so the next line's first ring moves from it with no gap.
  // `late` (take-12 review) runs in the last 0.5 s of the hold, footage only.
  const pickHeld = async (loc, value, keep = false, late = null) => {
    if (RECORD) { await R.spot(pat, loc); await R.untilWords(-0.05); }
    await loc.selectOption(value);   // SHORTCUT: selectOption (a phone shows its own list)
    if (RECORD) { await R.hold(pat, late ? 1000 : 1500); if (late) await late(); if (!keep) await R.unspot(pat); }
  };
  // Take-13 review: the kit jumped the sheet in one frame to show Add (and Edit payout) as its ring went up. The 0.8 s
  // after a line now ends with a ~300 ms glide that brings the next target into view, done before its line and ring.
  const settleTo = async (loc) => { await R.until(1, 0); if (RECORD) { await p.waitForTimeout(500); await glide(p, loc); } };
  const ringNow = async (locs, ms = 900) => { if (!RECORD) return; for (const l of locs) { await R.spot(pat, l); await p.waitForTimeout(ms); } await R.unspot(pat); };
  await row(SUB_FOR).waitFor({ state: 'visible' });
  R.say(pat, 'ed');
  await quickNow(row(SUB_FOR).locator('label.psx-name'));
  assert.equal(await row(SUB_FOR).locator('.psx-on').isChecked(), false);
  await ringNow([row(SUB_FOR)]);
  R.say(pat, 'plus');
  await P.quick(pat, row('Sam Okafor').locator('.psx-plus'));
  R.say(pat, 'plus2');
  await quickNow(row('Sam Okafor').locator('.psx-plus'));
  assert.equal(await row('Sam Okafor').locator('.psx-shares').inputValue(), '1.5');
  await ringNow([row('Sam Okafor').locator('.psx-shares')]);
  R.say(pat, 'why');
  // Take-13 review: the reason's unspot lifted the dim ~0.1 s before "+ Add a sub who played" was ringed (a blink).
  // The ring is kept and moves straight to the button (glided into view first if it isn't, the ring on the reason).
  await pickHeld(row('Sam Okafor').locator('.psx-why'), 'Brought the PA / gear', true);
  // SUB-PICK (REQUEST 242, Rich Dec 15: "10 or 20 subs"): subs aren't rows of their own; Pat picks the one who played.
  assert.equal(await row('Rosa Diaz').count(), 0, 'no row for every sub');
  const addSub = p.locator('#pay-split .psx-addsub');
  if (RECORD) await glide(p, addSub, { ring: row('Sam Okafor').locator('.psx-why') });
  R.say(pat, 'tick');
  await quickNow(addSub);
  await p.waitForSelector('#pay-split .psx-pickone');
  R.say(pat, 'pick');
  // Take-11 review: the list stays ringed until "listed here" is said, and the ring moves straight to Rosa (no gap).
  if (RECORD) await R.spot(pat, p.locator('#pay-split .psx-picks'));
  await untilWord(L, R, 'pick', ' Tap Rosa');
  await quickNow(p.locator('#pay-split .psx-pickone', { hasText: 'Rosa Diaz' }));
  assert.match(flat(await row('Rosa Diaz').innerText()), /^Rosa Diaz \(sub\)/, 'Rosa is on the payout as a sub');
  assert.equal(await row('Rosa Diaz').locator('.psx-flat').count(), 1, 'a sub starts on a flat fee');
  R.say(pat, 'fee');
  // Take-9 review: the fee box ringed through "flat fee", 150 typed as "Enter Rosa's fee" is said (it was typed before),
  // the box blurred (no second gold outline), then the reason picked on "a reason" and held ringed.
  const fee = row('Rosa Diaz').locator('.psx-flat');
  if (RECORD) await R.spot(pat, fee);
  await untilWord(L, R, 'fee', " Rosa's fee");   // take-10 review: typed as "Rosa's fee" is said, not during "flat fee"
  await R.type(pat, fee, '150', 60);
  await fee.blur();
  // Take-12 review: "A share $200.00" sat under the sheet's bottom fade and chevron. In the last ~0.5 s of the reason's
  // hold the sheet glides up so the totals card's bottom clears the fade (52 px) with the ring outside it too, so the
  // totals are ringed where they will stay. Take-13 review: the ring and dim stayed put while the sheet scrolled; now
  // glide() moves the sheet and the ring on the reason in the same frames (footage only).
  const why = row('Rosa Diaz').locator('.psx-why'), sumCard = p.locator('#pay-split [data-split-sum]');
  await pickHeld(why, 'Agreed flat rate', true, async () => { console.log('[TUT-PAY totals glide px]', await glide(p, sumCard, { ring: why, ms: 350 })); });   // the ring moves on to the totals
  if (!RECORD) {
    // The plain run proves the glide: the kit's ring on the reason, glided; when it returns the sheet has stopped (no
    // scrolling left to run on without the ring) and the ring is still on the reason.
    await why.evaluate((e) => window.__spot(e.getBoundingClientRect()));
    const px = await glide(p, sumCard, { ring: why, ms: 350 });
    const top0 = await sumCard.evaluate((s) => s.getBoundingClientRect().top);
    for (let k = 0; k < 3; k++) await frames2(p);
    const top1 = await sumCard.evaluate((s) => s.getBoundingClientRect().top);
    const on = await ringOnBox(why);
    console.log('[TUT-PAY reason ring after glide]', JSON.stringify({ px, still: Math.round(top1 - top0), ...on }));
    assert.equal(Math.round(top1 - top0), 0, 'TAKE-13: the sheet has stopped when the glide returns');
    assert.ok(on.ok, 'TAKE-13: the ring is still on Rosa\'s reason after the sheet glides: ' + JSON.stringify(on));
    await p.evaluate(() => window.__spot(null));
  }
  const clear = await sumCard.evaluate((sum) => { const sh = sum.closest('.oot-action-sheet'); return Math.round(sh.getBoundingClientRect().bottom - sum.getBoundingClientRect().bottom); });
  console.log('[TUT-PAY totals clear of the fade]', clear);
  assert.ok(clear >= 52, 'the totals card clears the sheet\'s bottom fade: ' + clear);
  // Before Add: ring and say what the split comes to (Rich, Dec 13).
  const sum = flat(await p.innerText('#pay-split [data-split-sum]'));
  console.log('[TUT-PAY sum]', sum);
  assert.match(sum, /A share \$200\.00$/);
  assert.equal(flat(await row('Sam Okafor').locator('.psx-amt').innerText()), '$300.00');
  R.say(pat, 'sum');
  // Each ring with its own phrase (review, Dec 14). Take-11 review: fixed holds dropped Sam's $300 while "three hundred
  // dollars" was said and rang Rosa ~0.8 s early; each ring now moves on its words: the totals until "Sam", Sam's amount
  // until "Rosa", Rosa's row to the line's end.
  await row('Rosa Diaz').waitFor({ state: 'visible' });
  if (RECORD) await R.spot(pat, p.locator('#pay-split [data-split-sum]'));
  // Take-12 review: the totals stay ringed until "$200." is heard to end (+0.35 s), not its measured end.
  await untilWord(L, R, 'sum', ' Sam gets', 0.35);
  if (RECORD) await R.spot(pat, row('Sam Okafor').locator('.psx-amt'));
  await untilWord(L, R, 'sum', ' Rosa gets');
  if (RECORD) { await R.spot(pat, row('Rosa Diaz')); await R.untilWords(0.4); await R.unspot(pat); }
  await settleTo(p.locator('#pf button.sb'));   // DEAD-AIR (Dec 13 review): 0.8 s after the line, not 2 s
  R.say(pat, 'add');
  // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end. Take-11 review: the
  // note faded as "Marking people paid…" began (tapToast holds the clip's tail and 0.8 s more), so here the next line
  // starts as soon as this one's words end, while the note is still up.
  const note = p.locator('#app-toast').filter({ hasText: new RegExp('^' + VENUE + ' logged\\. Tap it to mark people paid\\.$') });
  R.afterNextTap(() => note.waitFor({ state: 'visible', timeout: 10000 }));
  await P.tap(pat, '#pf button.sb', 'Add');
  await note.waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'logged');
  if (RECORD) {
    await R.spot(pat, note);
    await R.untilWords(0.15);
    await R.unspot(pat);
    assert.ok(await note.isVisible(), 'TOAST-HELD: the note is still up as "logged" ends');
  }
  // Take-8 film: the note left while its long line was still being said; the quote is now its own line, and this one
  // follows it.
  // Request 480 (S1): "Marking people paid has its own lesson." is cut (a pointer, with a ring on nothing it named).
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  await p.waitForFunction((n) => document.querySelectorAll('#pl .pay-log-row').length === n, LOG0 + 1, { timeout: 15000 });
  const logPill = p.locator('#pay-menu-btn');   // PAY-REWORK: the Pay log is in Pay ⋮
  R.say(pat, 'log');
  console.log('[TUT-PAY totals]', flat(await p.innerText('#bt')), flat(await p.innerText('#mc2')));
  assert.equal(money(await p.innerText('#mc2')), CUT0 + 200, 'Pat\'s cut grows by his $200 share');
  // Rich's rule: what Pay shows, top to bottom, each ringed as it's named; the tap gets its own line.
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^💵 \d+ bandmates? to pay \$[\d,.]+ ›$/, 'Pat\'s Pay shows who’s owed as one notice');
  // Take-9 review: showEach lifted the dim between this line's Pay log ring and the next line's (a 2-frame flicker);
  // the rings now move without lifting it, and Pay log stays ringed into its tap.
  // Take-11 review: fixed 1 s holds moved off Band total before "total" ended; each ring now moves as the next is named.
  if (RECORD) {
    await R.spot(pat, p.locator('#bt').locator('xpath=..'));
    await untilWord(L, R, 'log', ' your own pay');
    await R.spot(pat, p.locator('#mc2').locator('xpath=..'));
    await untilWord(L, R, 'log', " and who's");
    await R.spot(pat, p.locator('#pay-balances .pb-owed'));
    await R.untilWords(0.3);
    await R.unspot(pat);
  }
  // PAY-REWORK (Dec 26): the Pay log is in Pay ⋮. The menu line was said when New transaction opened its sheet, so this
  // menu is "menuAgain" (request 345): seen a moment, then Pay log is tapped on its own line.
  R.say(pat, 'log2');
  const logItem = p.locator('#pay-action-sheet .pay-menu-log');
  if (RECORD) R.afterNextTap(async () => { await logItem.waitFor({ state: 'visible' }); await p.waitForTimeout(600); });
  await P.quick(pat, logPill);
  await logItem.waitFor({ state: 'visible' });
  R.say(pat, 'log3');
  await P.tap(pat, logItem, 'Pay log', logItem.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-pay-log #pl .pay-log-row');
  R.say(pat, 'row');
  await P.quick(pat, p.locator('#oot-pay-log #pl .pay-log-row', { hasText: VENUE }).first());
  await p.waitForSelector('#oot-pay-split .ps-row');
  const lines = await p.$$eval('#oot-pay-split .ps-row', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  console.log('[TUT-PAY rows]', JSON.stringify(lines));
  assert.match(lines.find((x) => x.startsWith('Sam Okafor')), /1\.5 shares Why: Brought the PA \/ gear \$300\.00/);
  assert.match(lines.find((x) => x.startsWith('Rosa Diaz')), /\$150\.00/);
  assert.ok(!lines.some((x) => x.startsWith(SUB_FOR) && /\$[1-9]/.test(x)), 'Eli is paid nothing');
  assert.equal(await p.getAttribute('#oot-pay-split .ps-remove', 'aria-label'), 'Remove this payout', 'PAY-FIX: an owner can remove it (the can, SHEET-ACTIONS)');
  // Take-12 review: the expenses taken off the top read "Expenses: $150.00", not "Expenses: Expenses $150.00".
  assert.equal(flat(await p.innerText('#oot-pay-split .ps-costs')), 'Expenses: $150.00');
  // DEAD-AIR (Dec 13 review: 7.8 s of silent rings here): the two rows get their own line, ringed as it names them.
  R.say(pat, 'row2');
  await R.showEach(pat, [p.locator('#oot-pay-split .ps-row', { hasText: 'Sam Okafor' }).first(), p.locator('#oot-pay-split .ps-row', { hasText: 'Rosa Diaz' }).first()], 1200);
  await settleTo(p.locator('#oot-pay-split .ps-edit'));   // DEAD-AIR (Dec 13 review): 0.8 s after the line, not 2 s
  R.say(pat, 'fix');
  assert.equal(flat(await p.innerText('#oot-pay-split .ps-edit')), 'Edit payout');
  await P.show(pat, p.locator('#oot-pay-split .ps-edit'));
  await R.settle();   // DEAD-AIR (Dec 13 review): 0.8 s after the line, not 2 s
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-PAY taps]', JSON.stringify(P.taps()));

  // Off camera, PAY-FIX: Sam (a musician) has no Remove and no Edit payout.
  await J.openPayLog(sp);
  await sp.locator('#pl .pay-log-row', { hasText: VENUE }).first().click();
  await sp.waitForSelector('#oot-pay-split .ps-row');
  assert.equal(await sp.locator('#oot-pay-split .ps-remove').count(), 0, 'a musician has no Remove');
  assert.equal(await sp.locator('#oot-pay-split .ps-edit').count(), 0, 'a musician has no Edit payout');
  // PAY-GIG: a missing venue or amount says so (Add used to do nothing); the paid gig is marked in the list.
  await J.closePayLog(p);
  await J.closeOverlays(p);
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  assert.ok((await p.$$eval('#pgig option', (o) => o.map((x) => x.textContent))).includes(VENUE + ' · ' + SHORT + ' (pay logged)'), 'the paid gig is marked');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => t.text === 'Add the venue');
  await p.fill('#pv', 'Harbor Pub');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => t.text === 'Add the gross pay');
  await p.click('#oot-pay-new .ps-close');

  // What it left behind: one payout logged against the gig with its date: Eli not paid, Sam 1.5 shares and why, Rosa $150 flat.
  const B = bands.harbor;
  const docs = Object.values(await listDocs(testEnv, `bands/${B}/pay`));
  const gig = Object.entries(await listDocs(testEnv, `bands/${B}/events`)).find(([, e]) => e.type === 'gig' && e.date === DATE);
  const payout = docs.find((x) => x.kind !== 'payment' && x.date === DATE);
  assert.deepEqual([payout.venue, payout.gross, payout.exp, payout.date, payout.gigId], [VENUE, 1200, 150, DATE, String(gig[1].id != null ? gig[1].id : gig[0])]);
  const by = Object.fromEntries(payout.lineup.map((x) => [x.name, x]));
  assert.deepEqual([by['Sam Okafor'].shares, by['Sam Okafor'].cents, by['Sam Okafor'].note], [1.5, 30000, 'Brought the PA / gear']);
  assert.deepEqual([by['Rosa Diaz'].flat, by['Rosa Diaz'].cents, by['Rosa Diaz'].note], [15000, 15000, 'Agreed flat rate']);
  assert.ok(!by[SUB_FOR] || !by[SUB_FOR].cents, 'Eli is paid nothing');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt);
  if (RECORD) keepTake(L, { pat: vp }, R);
  if (RECORD) console.log('[TUT-PAY cut]', JSON.stringify(cut2(L, { pat: vp }, R.cues, R.segs, R.zooms)));
});
