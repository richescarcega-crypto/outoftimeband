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
//     the dim held from the Remove from band tap through the dialog's opening until its question is ringed (tutorial-holddim.mjs; the plain run proves it
//     with the kit's ring put up by the test);
//   - REMOVE-NO-STALE (take-2 review): a page.evaluate arms a requestAnimationFrame log before the Remove tap (it reads
//     the dialog, Mates' rows and count each frame from the click on, and changes nothing on screen), to prove no frame
//     shows Jo's row or "5 members" once the dialog has gone; in the plain run and on film;
//   - footage only: on "other two bands" the ring is put round Jo's two other bands' rows together (page.evaluate of
//     the kit's ring, one box round both rows).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, FOOTAGE2, trimNextTap, imagesReady } from './tutorial-kit.mjs';
import { frameWatch, frameStop, holdDim, holdDimPrep, holdDimProof } from './tutorial-holddim.mjs';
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
const JO_TEXT = `I'll bring the spare keyboard stand on the ${PIER.day}th.`;   // as lesson-band.mjs CHAT has it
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
  await P.settle(pat);
  R.say(pat, 'say1');
  // Timing review (request 480, 17.6 s): Mates opened with initials, then the photos popped in one by one. The footage
  // is cut from the tap to the roster with every photo drawn (TAKE-QA C).
  rosterPage = p; trimNextTap(R, pat, h1, rosterReady);
  await P.tap(pat, '#tb-band', 'Mates');
  await mate(p, 'Jo Marsh').waitFor({ timeout: 20000 });
  R.say(pat, 'jo1');
  await P.show(pat, mate(p, 'Jo Marsh'));
  await P.settle(pat);
  // The bandleader (Dec 14): before "Jo's other bands", say that one app holds several bands, and show Jo's.
  R.say(pat, 'home');
  await P.tap(pat, '#tb-home', 'Home');
  await p.waitForSelector('#sc-home.on');
  R.say(pat, 'multi');
  await P.settle(pat);
  const patBands = p.locator('#oot-band-bar .bb-switch');
  assert.equal((await patBands.innerText()).trim(), 'Bands', 'TRUTH: the band bar button reads Bands');
  R.say(pat, 'bands');
  await P.show(pat, patBands);
  await P.settle(pat);
  R.seg.end(h1.g, pat);
  // Jo's phone: Switch lists Jo's three bands.
  if (RECORD) await jp.waitForTimeout(600);
  let gj = R.seg.start(jo, 'jo');
  await P.hold(jo, 1200);
  R.say(jo, 'jophone');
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
  // Take-2 review (optional): ring Jo's two other bands while "other two bands" is said (one ring round both rows when
  // they sit together, else each in turn).
  if (RECORD) {
    const others = await Promise.all(JO_BANDS.map((n) => joBands.filter({ hasText: n }).first().boundingBox()));
    const harbor = await joBands.filter({ hasText: 'Harbor Street Band' }).first().boundingBox();
    const top = Math.min(...others.map((b) => b.y)), bottom = Math.max(...others.map((b) => b.y + b.height));
    const together = !(harbor.y > top && harbor.y < bottom);
    await RR.untilWord(jo, 'jostay', ' other two');
    if (together) {
      const x = Math.min(...others.map((b) => b.x)), right = Math.max(...others.map((b) => b.x + b.width));
      await jp.evaluate((r) => window.__spot(r), { x, y: top, width: right - x, height: bottom - top });
      await R.until(1, 0); await jp.waitForTimeout(400);
    } else {
      for (const n of JO_BANDS) { await R.spot(jo, joBands.filter({ hasText: n }).first()); await jp.waitForTimeout(900); }
      await R.until(1, 0); await jp.waitForTimeout(400);
    }
    await R.unspot(jo);
  }
  // Request 480 (take of Dec 27): 3.7 s without words at this phone switch (audio check); the settle and the extra
  // 0.6 s before Pat's phone are gone (the ring's own 0.4 s hold stays).
  R.seg.end(gj, jo);
  const h3 = { g: R.seg.start(pat, 'pat') };
  await P.hold(pat, 300);
  R.say(pat, 'back');
  trimNextTap(R, pat, h3, rosterReady);   // the same, back on Mates
  await P.tap(pat, '#tb-band', 'Mates');
  await mate(p, 'Jo Marsh').waitFor({ timeout: 20000 });
  R.say(pat, 'removedots');
  // Dec 24 wording pass: "find Jo's name" rings Jo's row as it's said, then the ring moves to the three dots.
  // Take-1 review: the tap landed 0.19 s after "dots"; the frame watch is armed before the line, and the ring moves to the
  // three dots on "name", so it's up over a second before the words end and the kit adds no wait.
  await frameWatch(mate(p, 'Jo Marsh').locator('.oot-pop-kebab'));   // take-22 pattern: no one-frame jump through the tap
  if (RECORD) await R.spot(pat, mate(p, 'Jo Marsh'));
  await RR.untilWord(pat, 'removedots', ' name');
  R.earlyNextTap(0.08);   // take-2 review: the tap landed at +0.15 s after "dots"; armed ~2–3 frames earlier
  await P.quick(pat, mate(p, 'Jo Marsh').locator('.oot-pop-kebab'));
  await frameStop(p, 'TUT-REMOVE', 'the three dots');
  const rm = p.locator('.cal-ev-menu .mbr-remove');
  await rm.waitFor({ state: 'visible' });
  assert.match(flat(await rm.innerText()), /Remove from band… Removes them from this band only\. Any other bands they're in stay as they are\.$/);
  // MENU-RULE (the bandleader's hard rule): the menu stays open while this line is said; nothing is ringed or listed.
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  R.say(pat, 'remove2');
  // Frame review pattern (stage-setlist, take 21): the dim is held from the tap, through the dialog's opening, until
  // the next line rings its question as it starts (no bright frame of Mates, and no ring before its line).
  if (!RECORD) { await p.addScriptTag({ content: FOOTAGE2 }); await holdDimPrep(p, rm); }
  await holdDim(p, '#app-confirm-title', '#app-confirm');
  await P.tap(pat, rm, 'Remove from band', rm.locator('.songs-sheet-btn-label'));   // language review: the label is checked
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  if (!RECORD) await holdDimProof(p, '#app-confirm-title', 'Remove from band', 'TUT-REMOVE');
  const box = flat(await p.innerText('#app-confirm'));
  assert.match(box, /Remove Jo Marsh from Harbor Street Band\?/);
  assert.match(box, /Jo Marsh loses access to Harbor Street Band and stops getting its notices/);
  assert.match(box, /Past messages and setlists stay, marked "\(left the band\)"\. Their votes on rehearsal and gig dates no longer count\./);
  // Dec 24 wording pass: each line rings what it reads out, through the whole line (the card's ring used to drop after
  // 1.8 s, mid-line): the question, then what Jo loses and what stays. The ring stays up from line to line until
  // Remove is ringed, so the dim doesn't pulse between them (take-21 pattern).
  assert.equal(flat(await p.innerText('#app-confirm-title')), 'Remove Jo Marsh from Harbor Street Band?');
  R.say(pat, 'remove3');
  if (RECORD) await R.spot(pat, p.locator('#app-confirm-title'));
  await P.settle(pat);
  R.say(pat, 'access');
  if (RECORD) await R.spot(pat, p.locator('#app-confirm-message'));
  await P.settle(pat);
  // The bandleader (Dec 14): say what "stays" means: the band still sees what Jo sent.
  R.say(pat, 'keep');
  if (RECORD) await R.spot(pat, p.locator('#app-confirm-message'));
  await P.settle(pat);
  R.say(pat, 'confirm');
  // Take-1 review: "Votes and setlists stay too." is still about the message, so its ring stays until " To confirm",
  // then moves to Remove.
  if (RECORD) await R.spot(pat, p.locator('#app-confirm-message'));
  await RR.untilWord(pat, 'confirm', ' To confirm');
  assert.match(flat(await p.innerText('#ml-count')), /5 members$/, 'Mates counts 5 before');
  const note = p.locator('#app-toast').filter({ hasText: /^Jo Marsh removed from Harbor Street Band$/ });
  R.afterNextTap(() => note.waitFor({ state: 'visible', timeout: 10000 }));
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
  await P.tap(pat, '#app-confirm-ok', 'Remove');
  // Take-1 review (wording, the coordinator's): Jo's row leaving Mates and the count going 5 → 4 is the visible proof,
  // so the line says it: the note ringed while it's quoted (and still up when its words end), then the count.
  await note.waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'removed');
  if (RECORD) await R.spot(pat, note);
  await p.waitForFunction(() => !/Jo Marsh/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  await RR.untilWord(pat, 'removed', ', and Mates');
  if (RECORD) assert.ok(await note.isVisible(), 'TOAST-HELD: the note is still up as its words end');
  assert.match(flat(await p.innerText('#ml-count')), /4 members$/, 'Mates now lists 4 members, as said');
  await p.waitForFunction(() => window.__rmLog && window.__rmLog.done, null, { timeout: 10000 });
  const rmLog = await p.evaluate(() => window.__rmLog.frames);
  const closedAt = rmLog.findIndex((f) => !f.dlg);
  console.log('[TUT-REMOVE REMOVE-NO-STALE frames]', JSON.stringify({ frames: rmLog.length, closedAt, firstClosed: rmLog[closedAt] }));
  assert.ok(closedAt >= 0, 'the dialog closed');
  assert.deepEqual(rmLog.slice(closedAt).filter((f) => f.dlg || f.jo || !/4 members$/.test(f.count)), [],
    'REMOVE-NO-STALE: once the dialog is gone, no frame shows it again, Jo\'s row or a count other than 4 members');
  // Take-2 review: the dim dropped for 3 frames between this line's last ring (the count) and the Chat line. The ring
  // stays on the count until the Chat tap moves it straight to Chat (the 72.67 hand-off pattern: no unspot between).
  if (RECORD) { await R.spot(pat, p.locator('#ml-count')); await R.until(1, 0); await p.waitForTimeout(400); }
  // What didn't happen: Jo's text is still in Band Chat, marked (left the band).
  R.say(pat, 'chat');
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
  await P.quick(pat, bandRow.locator('.chat-thread-open'));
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
