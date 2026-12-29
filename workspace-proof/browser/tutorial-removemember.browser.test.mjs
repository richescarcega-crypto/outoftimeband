// Browser story TUT-REMOVE (request 141, Dec 13: one of three lessons split from roles): "Remove someone from the band",
// in template 2, paced by tutorial-paced.mjs, on Pat's phone. It starts from the lesson band (lesson-band.mjs): Harbor
// Street Band with its history (Pat also plays in The Low Tide Trio, so his band button reads Switch), and Jo has texted
// the band and Pat.
// Rebuilt Dec 14 from the bandleader's review: Pat: Home (the question) → Mates → Jo → back to Home: one app holds
// several bands, Pat's Switch button ringed → Jo's phone: Switch → Jo's three bands (Jo's other two stay as they are) →
// Pat: Mates → Jo's ⋮ → the Remove from band row (this band only) → Remove from band → the
// dialog (what Jo loses; what stays) → Remove (the toast) → Chat → Band Chat: Jo's text is still there, marked
// "(left the band)". On the way, the Chat list keeps Pat's direct messages with Jo, marked "(left the band)" (request
// 170) → Next.
// It also proves Jo stored as removed, Jo gone from Mates, and Jo's text kept with "(left the band)".
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, setlists, pay, chat, contacts) is written straight to the emulator
//     database with admin access (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the bands are made off camera through the app's screens (lessonBand): the invitation links are handed between
//     phones by the test; Sam, Eli, Dana and Maya join on phones closed straight after; the art and profile photos go
//     to the app's pickers with setInputFiles;
//   - Jo's texts to the band and to Pat are part of the seeded history (Thursday afternoon; request 480, F3);
//   - Jo's two other bands (Northside Swing Collective, Copper Kettle Quartet: lesson-band.mjs) are started off camera on Jo's phone through
//     Home ⋮ → Create another band, then Jo switches back to Harbor Street Band;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, badges in the cut (toasts are never hidden: each is said while up);
//   - REMOVE-NO-STALE (take-2 review): a page.evaluate arms a requestAnimationFrame log before the Remove tap (it reads
//     the dialog, Mates' rows and count each frame from the click on, and changes nothing on screen), to prove no frame
//     shows Jo's row or "5 members" once the dialog has gone; in the plain run and on film;
//   - footage only: a sentence of the dialog's message is ringed by its own words' box (page.evaluate of the kit's ring).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, trimNextTap, saveCut, imagesReady } from './tutorial-kit.mjs';
import { frameWatch, frameStop } from './tutorial-holddim.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { paced } from './tutorial-paced.mjs';
import { homeHasArt, keepCut } from './tutorial-recut.mjs';
import { lessonBand, JO_OTHER_BANDS, PIER } from './lesson-band.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('remove-member', { v2: true });
// Content audit (Dec 24): no "tonight" on an evening with nothing booked; Jo's text is about the gig that's on.
const JO_TEXT = 'The spare keyboard stand is in the rehearsal room.';   // as lesson-band.mjs CHAT has it
const JO_DM = 'Pat, I left the setlist binder in your trunk.';   // as lesson-band.mjs DMS has it
const JO_BANDS = JO_OTHER_BANDS;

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

const mate = (page, name) => page.locator('#ml [data-mid]', { hasText: name }).first();
/** The roster drawn with its photos: no initials left in place of a photo, and every picture on screen loaded. */
let rosterPage = null;
const rosterReady = async () => {
  await rosterPage.waitForFunction(() => document.querySelectorAll('#ml [data-mid]').length > 0 && !document.querySelector('#ml .oot-initials'), null, { timeout: 10000 });
  await imagesReady(rosterPage);
};

test('TUT-REMOVE Pat removes Jo from Harbor Street Band; Jo\'s past text stays, marked (left the band)', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTRM-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const jo = await J.phone('TUTRM-jo', [], L.INIT, L.VCTX);   // filmed: Jo's three bands
  jo.t0 = Date.now();
  const { bands } = await lessonBand(J, testEnv, { pat, jo });
  const B = bands.harbor;
  // Request 480 (F3): Jo's text to the band and Jo's message to Pat are in the lesson band's history (lesson-band.mjs CHAT
  // and DMS, Thursday afternoon), as the overview shows them; nothing is sent on this evening.
  // Off camera: Jo starts two more bands (any member can), then goes back to Harbor Street Band.
  const jp = jo.page;
  for (const name of JO_BANDS) {
    await jp.locator('#chat-thread-screen .chat-back-btn').first().click().catch(() => {});
    await J.closeOverlays(jp);
    await J.openTab(jp, 'home', '#home-menu-btn');
    await jp.click('#home-menu-btn');
    await jp.locator('#home-menu-popup .hm-new-band').click();
    await J.waitOnb(jp, 'create-band');
    await jp.fill('#oot-onboard .onb-band-name', name);
    await jp.click('#oot-onboard .onb-create-band');
    await J.homeShows(jp, name);
  }
  await J.switchBand(jp, 'Harbor Street Band');
  await J.closeOverlays(jp);
  if (RECORD) await jp.waitForTimeout(6500);   // the setup toasts have gone
  await J.openTab(p, 'home', '#home-menu-btn');
  await homeHasArt(p);
  if (RECORD) await p.waitForTimeout(6500);   // the setup toasts have gone

  const h1 = { g: R.seg.start(pat, 'pat') };
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // review (Dec 24): an opening line that names no control rings nothing
  await P.settle(pat);
  R.say(pat, 'lead');   // review (Dec 24): a leader-only step says so
  // Timing review (Dec 28): Pat's own Owner label is ringed as "owners and admins" is said.
  assert.equal(flat(await p.innerText('#oot-band-bar .bb-role')), 'Owner');
  await P.show(pat, p.locator('#oot-band-bar .bb-role'));
  await P.settle(pat);
  R.say(pat, 'owed');
  await RR.along(pat, 'owed', [[p.locator('#tb-pay'), 'owes them money']]);
  R.say(pat, 'say1');
  // Timing review (Dec 28): the band's name is ringed as it's said, then Mates as "From Home" starts.
  if (RECORD) { await p.locator('#oot-band-bar .bb-name').evaluate((el) => el.setAttribute('data-tut-ring-pad', '0,0,0,-3')); await R.spot(pat, p.locator('#oot-band-bar .bb-name')); await p.locator('#oot-band-bar .bb-name').evaluate((el) => el.removeAttribute('data-tut-ring-pad')); }   // clear of the logo beside it
  await RR.untilWord(pat, 'say1', ' From Home');
  // Timing review (request 480, 17.6 s): Mates opened with initials, then the photos popped in one by one. The footage
  // is cut from the tap to the roster with every photo drawn (TAKE-QA C).
  rosterPage = p; trimNextTap(R, pat, h1, rosterReady);
  await P.tap(pat, '#tb-band', 'Mates');
  await mate(p, 'Jo Marsh').waitFor({ timeout: 20000 });
  R.say(pat, 'jo1');
  await P.show(pat, mate(p, 'Jo Marsh'));
  await P.settle(pat);
  // Truth review (Dec 28): the trip to Home and back is gone; Bands is at the top of Mates too.
  R.say(pat, 'home');
  // Timing review (Dec 28, Z NO-RING): 8 s with nothing ringed. Jo's row, then this band's logo and name in the top bar.
  await RR.along(pat, 'home', [[mate(p, 'Jo Marsh'), 'someone'], [[p.locator('#oot-band-bar .bb-mark'), p.locator('#oot-band-bar .bb-name')], 'this band']]);
  const patBands = p.locator('#oot-band-bar .bb-switch');
  assert.equal((await patBands.innerText()).trim(), 'Bands', 'TRUTH: the band bar button reads Bands');
  R.say(pat, 'bands');
  await P.show(pat, patBands);
  await R.until(1, 0.2);   // no full settle: the change to Jo's phone left 3.35 s without words
  R.seg.end(h1.g, pat);
  // Jo's phone: Switch lists Jo's three bands.
  if (RECORD) await jp.waitForTimeout(600);
  const hj = { g: R.seg.start(jo, 'jo') };
  await P.hold(jo, 1200);
  R.say(jo, 'jophone');
  trimNextTap(R, jo, hj, async () => { await J.waitOnb(jp, 'choose-band'); await imagesReady(jp); await jp.waitForTimeout(150); });
  await P.tap(jo, '#oot-band-bar .bb-switch', 'Bands');
  await J.waitOnb(jp, 'choose-band');
  const joBands = jp.locator('#oot-onboard .onb-band');
  assert.deepEqual((await joBands.locator('b').allInnerTexts()).sort(), ['Harbor Street Band', ...JO_BANDS].sort(), 'Jo is in three bands');
  // Review r1-D: the ring sat on one band (Northside Swing Collective) through both lines, as if it were tapped. The
  // line is about all three, so the whole list is ringed; the next line is said over the list, with no ring.
  R.say(jo, 'jolist');
  await P.show(jo, jp.locator('#oot-onboard .onb-bands'));
  await P.settle(jo);
  R.say(jo, 'jostay');
  // Timing review (54–57 s): nothing was ringed at first, then the lower band before the upper. Harbor Street Band is
  // ringed as it's named, then the other two, top to bottom.
  { const rows = await Promise.all(JO_BANDS.map(async (n) => { const l = joBands.filter({ hasText: n }).first(); return [l, (await l.boundingBox()).y]; }));
    rows.sort((a, b) => a[1] - b[1]);
    await RR.along(jo, 'jostay', [[joBands.filter({ hasText: 'Harbor Street Band' }).first(), 'Harbor Street Band'], [rows[0][0], 'change'], [rows[1][0], 'other two']]); }
  // Request 480 (take of Dec 27): 3.7 s without words at this phone switch (audio check); the settle and the extra
  // 0.6 s before Pat's phone are gone (the ring's own 0.4 s hold stays).
  R.seg.end(hj.g, jo);
  const h3 = { g: R.seg.start(pat, 'pat') };
  await P.hold(pat, 300);
  await mate(p, 'Jo Marsh').waitFor({ timeout: 20000 });
  R.say(pat, 'removedots');
  // Dec 24 wording pass: "find Jo's name" rings Jo's row as it's said, then the ring moves to the three dots.
  // Take-1 review: the tap landed 0.19 s after "dots"; the frame watch is armed before the line, and the ring moves to the
  // three dots on "name", so it's up over a second before the words end and the kit adds no wait.
  await frameWatch(mate(p, 'Jo Marsh').locator('.oot-pop-kebab'));   // take-22 pattern: no one-frame jump through the tap
  if (RECORD) await R.spot(pat, mate(p, 'Jo Marsh'));
  await RR.untilWord(pat, 'removedots', ' three dots');
  R.earlyNextTap(0.08);   // take-2 review: the tap landed at +0.15 s after "dots"; armed ~2–3 frames earlier
  await P.quick(pat, mate(p, 'Jo Marsh').locator('.oot-pop-kebab'));
  await frameStop(p, 'TUT-REMOVE', 'the three dots');
  const rm = p.locator('.cal-ev-menu .mbr-remove');
  await rm.waitFor({ state: 'visible' });
  assert.match(flat(await rm.innerText()), /Remove from band… Removes them from this band only\. Any other bands they're in stay as they are\.$/);
  // MENU-RULE (the bandleader's hard rule): the menu stays open while this line is said; nothing is ringed or listed.
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  R.say(pat, 'remove2');
  // Timing review (72.4 s, a dark near-blank moment as the menu went): the film cuts from the tap to the open dialog.
  trimNextTap(R, pat, h3, async () => { await p.waitForSelector('#app-confirm', { state: 'visible' }); await p.waitForFunction(() => +getComputedStyle(document.getElementById('app-confirm')).opacity > 0.99 && !document.querySelector('.cal-ev-menu'), null, { timeout: 10000 }); await p.waitForTimeout(300); });
  await P.tap(pat, rm, 'Remove from band', rm.locator('.songs-sheet-btn-label'));   // language review: the label is checked
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  const box = flat(await p.innerText('#app-confirm'));
  assert.match(box, /Remove Jo Marsh from Harbor Street Band\?/);
  assert.match(box, /Jo Marsh loses access to Harbor Street Band and stops getting its notices/);
  assert.match(box, /Past messages and setlists stay, marked "\(left the band\)"\. Their votes on rehearsal and gig dates no longer count\./);
  // Dec 24 wording pass: each line rings what it reads out, through the whole line (the card's ring used to drop after
  // 1.8 s, mid-line): the question, then what Jo loses and what stays. The ring stays up from line to line until
  // Remove is ringed, so the dim doesn't pulse between them (take-21 pattern).
  assert.equal(flat(await p.innerText('#app-confirm-title')), 'Remove Jo Marsh from Harbor Street Band?');
  // Timing review (80–95 s): the whole message stayed ringed; now the sentence being said is (its words' own box).
  const sentence = async (a, b) => {
    const r = await p.locator('#app-confirm-message').evaluate((el, [a, b]) => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), ns = []; let all = '';
      for (let n = w.nextNode(); n; n = w.nextNode()) { ns.push([n, all.length]); all += n.data; }
      const i = all.indexOf(a), j = all.indexOf(b, i) + b.length; if (i < 0 || j < b.length) return null;
      const at = (k) => { const x = ns.filter((q) => q[1] <= k).pop(); return [x[0], k - x[1]]; };
      const g = document.createRange(); g.setStart(...at(i)); g.setEnd(...at(j - 1)); const q = g.getBoundingClientRect(), m = el.getBoundingClientRect();
      return { x: m.x, y: q.y - 4, width: m.width, height: q.height + 8 };   // the ring's edge runs in the gap between two lines
    }, [a, b]);
    assert.ok(r, `the message says "${a}…${b}"`);
    if (RECORD) { await p.evaluate((x) => window.__spot(x), r); R.commit(true); }
  };
  R.say(pat, 'remove3');
  if (RECORD) await R.spot(pat, p.locator('#app-confirm-title'));
  await P.settle(pat);
  R.say(pat, 'access');
  await sentence('Jo Marsh loses access', 'phone alerts.');
  await R.until(1, 0.2);
  // The bandleader (Dec 14): say what "stays" means: the band still sees what Jo sent.
  R.say(pat, 'keep');
  // Timing review (Dec 28): a box round one sentence took in the end of the one before it; the paragraph is ringed whole.
  await sentence('Their account', 'no longer count.');
  await R.until(1, 0.2);
  R.say(pat, 'votes');
  await sentence('Their account', 'no longer count.');
  await R.until(1, 0.2);
  R.say(pat, 'confirm');
  assert.match(flat(await p.innerText('#ml-count')), /5 members$/, 'Mates counts 5 before');
  const note = p.locator('#app-toast').filter({ hasText: /^Jo Marsh removed from Harbor Street Band$/ });
  // REMOVE-NO-STALE (take-2 review, app): one full-bright frame showed the old roster (Jo's row, "5 members") after the
  // dialog closed. Every frame from the click on is logged until a few frames after the new roster shows.
  await p.evaluate(() => {
    const log = window.__rmLog = { clicked: false, frames: [], after: 0 };
    document.getElementById('app-confirm-ok').addEventListener('click', () => { log.clicked = true; }, { capture: true, once: true });
    const f = () => {
      if (log.clicked) {
        const ov = document.getElementById('app-confirm'), dlg = !!ov && getComputedStyle(ov).display !== 'none';
        const jo = /Jo Marsh/.test(document.getElementById('ml').innerText), count = document.getElementById('ml-count').textContent;
        log.frames.push({ dlg, jo, count });
        if (!dlg && !jo && ++log.after >= 30) { log.done = true; return; }
      }
      if (log.frames.length < 2000) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  // TAKE-QA S: cut from the tap to Mates without Jo. The app's note may go before a line ends after that cut, so the
  // result is told over what stays: the roster and its count. The note itself is checked.
  saveCut(R, pat, h3, () => { const ov = document.getElementById('app-confirm'); if (ov && getComputedStyle(ov).display !== 'none' && +getComputedStyle(ov).opacity > 0.01) return false;
    return !/Jo Marsh/.test(document.getElementById('ml').innerText) && /4 members$/.test(document.getElementById('ml-count').textContent.trim()); });
  await P.tap(pat, '#app-confirm-ok', 'Remove');
  await note.waitFor({ state: 'attached', timeout: 10000 });
  await p.waitForFunction(() => !/Jo Marsh/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  assert.match(flat(await p.innerText('#ml-count')), /4 members$/, 'Mates now lists 4 members, as said');
  await p.waitForFunction(() => window.__rmLog && window.__rmLog.done, null, { timeout: 10000 });
  const rmLog = await p.evaluate(() => window.__rmLog.frames);
  const closedAt = rmLog.findIndex((f) => !f.dlg);
  console.log('[TUT-REMOVE REMOVE-NO-STALE frames]', JSON.stringify({ frames: rmLog.length, closedAt, firstClosed: rmLog[closedAt] }));
  assert.ok(closedAt >= 0, 'the dialog closed');
  assert.deepEqual(rmLog.slice(closedAt).filter((f) => f.dlg || f.jo || !/4 members$/.test(f.count)), [],
    'REMOVE-NO-STALE: once the dialog is gone, no frame shows it again, Jo\'s row or a count other than 4 members');
  R.say(pat, 'removed');
  // Timing review (Dec 28): the green note is ringed while it's up (just inside its edge), then the count.
  if (RECORD) await note.evaluate((el) => el.setAttribute('data-tut-ring-pad', '-6,-6,-6,-6')).catch(() => {});
  await RR.along(pat, 'removed', [[note, 'off the roster'], [p.locator('#ml-count'), '4 members']], 400, true);   // the dim stays up into the Chat tab's ring
  // What didn't happen: Jo's text is still in Band Chat, marked (left the band).
  R.say(pat, 'chat');
  trimNextTap(R, pat, h3, async () => { await p.locator('#chat-threads .chat-member-row').first().waitFor({ state: 'visible', timeout: 15000 }); await imagesReady(p); await p.waitForTimeout(200); });
  await P.tap(pat, '#tb-chat', 'Chat');
  const bandRow = p.locator('#chat-threads .chat-band-row');
  await bandRow.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await bandRow.innerText()), /Band Chat/);
  // Silence gate (Dec 14 take: 4.5 s after the Chat tap): no settle here; the DM row is ringed as soon as it's up.
  // Request 170: Pat's direct messages with Jo stay, marked; Jo's own phone reads none of it (chat-former, rules R8.5).
  const joDm = p.locator('#chat-threads .chat-member-row', { hasText: 'Jo Marsh (left the band)' });
  await joDm.waitFor({ state: 'visible', timeout: 15000 });
  R.say(pat, 'dms');
  await P.show(pat, joDm);
  await P.settle(pat);
  R.say(pat, 'open');
  trimNextTap(R, pat, h3, async () => { await p.waitForSelector('#chat-thread-screen', { state: 'visible' }); await p.locator('[id^="msg-"]', { hasText: JO_TEXT }).last().waitFor({ state: 'visible', timeout: 15000 }); await imagesReady(p); await p.waitForTimeout(400); });
  await P.quick(pat, bandRow);   // the whole row is ringed, its band logo too
  await p.waitForSelector('#chat-thread-screen', { state: 'visible' });
  const msg = p.locator('[id^="msg-"]', { hasText: JO_TEXT }).last();
  await msg.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(await p.innerText('#chat-thread-screen'), /Jo \(left the band\)/);
  R.say(pat, 'left');
  await P.show(pat, msg);
  await P.settle(pat);
  R.say(pat, 'next');
  await R.until(1, 0);
  await P.hold(pat, 2000);   // TAKE-QA E: 1.5–3 s after the last word (0.93 s was cut off; 3.6 s too long)
  R.seg.end(h3.g, pat);
  R.allQuotedChecked();
  console.log('[TUT-REMOVE taps]', JSON.stringify(P.taps()));

  // TRUTH (off film): Pat's own chat with Jo opens to read, with no way to send ("can't send new messages").
  await p.locator('#chat-thread-screen .chat-back-btn').first().click();
  await joDm.waitFor({ state: 'visible', timeout: 15000 });
  await joDm.click();
  await p.waitForSelector('#chat-thread-screen', { state: 'visible' });
  await p.waitForFunction(() => /Jo Marsh left the band\. Your messages stay here, but new ones can't be sent\./.test(document.getElementById('chat-thread-screen').innerText), null, { timeout: 15000 });

  const ms = Object.values(await listDocs(testEnv, `bands/${B}/memberships`));
  assert.deepEqual(ms.filter((m) => m.displayName === 'Jo Marsh').map((m) => m.status || m.role), ['removed']);
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null;
  const vj = RECORD ? await jp.video().path() : null;
  await pat.ctx.close(); await jo.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, jo: vj }, R);
  if (RECORD) console.log('[TUT-REMOVE cut]', JSON.stringify(cut2(L, { pat: vp, jo: vj }, R.cues, R.segs)));
});
